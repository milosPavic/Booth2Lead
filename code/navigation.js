'use strict';
// Each page gets a scoped DOM node, navigation parameters and an AbortSignal.
// Prepare and show the incoming page before retiring the previous page.
const pageScroller = (node) => node.querySelector('[data-page-scroll], .scrollBox');
class PageNavigator {
  constructor(host) {
    this.host = host;
    this.pages = new Map();
    this.routes = new Map();
    this.states = new Map();
    this.tabPages = new Map();
    this.trackUrl = false;
    this.current = null;
    this.previous = null;
    this.next = null;
  }
  register(name, page) {
    if (this.pages.has(name)) throw Error('Duplicate page ' + name);
    if (page.route !== false) {
      const key = page.route?.name || name;
      if (this.routes.has(key)) throw Error('Duplicate page route ' + key);
      this.routes.set(key, name);
    }
    this.pages.set(name, page);
    return this;
  }
  // Default route: ?page=<registered name>. Only explicit public fields
  // may leave a page. Never serialize ctx.params or form state wholesale.
  query() {
    const ctx = this.current;
    if (!ctx || ctx.page.route === false) return '';
    const route = ctx.page.route;
    const query = new URLSearchParams({ page: route?.name || ctx.name });
    const fields = route?.write?.(ctx);
    if (fields === null) return '';
    for (const [key, value] of Object.entries(fields || {})) {
      if (key !== 'page' && value != null && value !== '') query.set(key, value);
    }
    return '?' + query;
  }
  resolve(search, available) {
    const query = new URLSearchParams(search);
    const name = this.routes.get(query.get('page'));
    if (!name) return null;
    const read = this.pages.get(name).route?.read;
    const route = read ? read(query, available) : {};
    return route && { name, ...route };
  }
  // Each page has private in-memory data and a separate public address.
  // Only the active address and its offsets can cross a developer reload.
  stateFor(name) {
    if (!this.states.has(name)) this.states.set(name, { data: {} });
    return this.states.get(name);
  }
  saveState() {
    const ctx = this.current;
    const query = this.query();
    if (!query) return;
    const position = {
      query, top: pageScroller(ctx.node)?.scrollTop,
      left: ctx.node.querySelector('[data-page-filters]')?.scrollLeft,
    };
    this.stateFor(ctx.name).position = position;
    this.tabPages.set(ctx.page.tab || ctx.name, ctx.name);
    return position;
  }
  restoreState(position) {
    if (!position || this.query() !== position.query) return;
    const node = this.current.node;
    const scroller = pageScroller(node);
    const filters = node.querySelector('[data-page-filters]');
    if (scroller && position.top) scroller.scrollTop = position.top;
    if (filters && position.left) filters.scrollLeft = position.left;
  }
  clearState(name) {
    if (name === undefined) {
      this.states.clear();
      this.tabPages.clear();
      return;
    }
    this.states.delete(name);
    const tab = this.pages.get(name)?.tab || name;
    if (this.tabPages.get(tab) === name) this.tabPages.delete(tab);
  }
  openTab(name, available) {
    const current = this.current;
    const samePage = current?.name === name;
    if (samePage && !current.page.restartOnSelect) return;
    // Returning from another tab opens its last detail. Selecting the
    // current tab from a detail goes back to the list at its old position.
    const sameTab = (current?.page.tab || current?.name) === name;
    const target = sameTab ? name : this.tabPages.get(name) || name;
    const position = !samePage && this.states.get(target)?.position;
    const saved = position && this.resolve(position.query, available);
    if (saved) {
      this.navigate(saved.name, saved.params);
      this.restoreState(position);
    } else {
      const initial = this.pages.get(name)?.route?.initial;
      this.navigate(name, initial?.(current, available));
    }
  }
  syncUrl() {
    if (!this.trackUrl) return;
    const url = new URL(location.href);
    url.search = this.query();
    if (url.href === location.href) return;
    try { history.replaceState(null, '', url.href); } catch {}
  }
  fire(ctx, event) {
    ctx.page[event]?.(ctx);
    ctx.node.dispatchEvent(new CustomEvent(event, { detail: { page: ctx.name, params: ctx.params } }));
  }
  // A failed cleanup hook must not strand the old page or prevent the
  // rest of the modules from clearing their visit data.
  cleanup(fn) {
    try { fn(); } catch (error) { console.error('Page cleanup failed', error); }
  }
  hide(ctx) {
    if (!ctx) return;
    this.cleanup(() => this.fire(ctx, 'beforeHide'));
    ctx.node.remove();
    ctx.controller.abort();
    this.cleanup(() => this.fire(ctx, 'onHide'));
    ctx.node.replaceChildren();
  }
  // Listeners survive a redraw of this page, never a transition away from it.
  createContext(name, page, params) {
    const node = (this.host.ownerDocument || document).createElement('div');
    node.dataset.page = name;
    const controller = new AbortController();
    const { signal } = controller;
    const state = this.stateFor(name).data;
    const on = (target, event, handler, options) =>
      target.addEventListener(event, handler, { ...options, signal });
    const onClick = (selector, handler) => on(node, 'click', (event) => {
      const button = event.target.closest(selector);
      if (button && node.contains(button)) handler(button, event);
    });
    const onAction = (action, handler) => onClick(
      `[data-act="${action}"],[data-act^="${action}:"]`,
      (button, event) => handler(button.dataset.act.slice(action.length + 1), button, event),
    );
    const setParams = (changes, redraw = true) => {
      if (signal.aborted || this.current?.node !== node) return;
      Object.assign(params, changes);
      if (redraw) this.refresh();
      else this.syncUrl();
    };
    return {
      node, page, name, params, state, controller, signal, on, onClick, onAction, setParams,
      resetState: () => this.clearState(name),
    };
  }
  navigate(name, params = {}) {
    const page = this.pages.get(name);
    if (!page) throw Error('Unknown page ' + name);
    this.saveState();
    const old = this.current;
    const ctx = this.createContext(name, page, params);
    this.next = name;
    this.fire(ctx, 'beforeShow');
    if (!old) this.host.replaceChildren();
    this.host.append(ctx.node);
    this.previous = old?.name || null;
    this.current = ctx;
    this.next = null;
    this.syncUrl();
    this.fire(ctx, 'onShow');
    this.hide(old);
    (this.host.ownerDocument?.defaultView || window).scrollTo(0, 0);
    this.onNavigate?.(ctx);
  }
  refresh() {
    const ctx = this.current;
    if (ctx) ctx.page.update?.(ctx);
    this.syncUrl();
  }
  clear() {
    this.hide(this.current);
    this.current = this.previous = this.next = null;
    this.clearState();
    this.syncUrl();
  }
  reset() {
    this.clear();
    for (const page of this.pages.values()) this.cleanup(() => page.onReset?.());
  }
}
const visitorNav = new PageNavigator(document.getElementById('root'));
