'use strict';
// Each page gets a scoped DOM node, navigation parameters and an AbortSignal.
// Prepare and show the incoming page before retiring the previous page.
class PageNavigator {
  constructor(host) {
    this.host = host;
    this.pages = new Map();
    this.current = null;
    this.previous = null;
    this.next = null;
  }
  register(name, page) {
    if (this.pages.has(name)) throw Error('Duplicate page ' + name);
    this.pages.set(name, page);
    return this;
  }
  fire(ctx, event) {
    ctx.page[event]?.(ctx);
    ctx.node.dispatchEvent(new CustomEvent(event, { detail: { page: ctx.name, params: ctx.params } }));
  }
  hide(ctx) {
    if (!ctx) return;
    this.fire(ctx, 'beforeHide');
    ctx.node.remove();
    ctx.controller.abort();
    this.fire(ctx, 'onHide');
    ctx.node.replaceChildren();
  }
  navigate(name, params = {}) {
    const page = this.pages.get(name);
    if (!page) throw Error('Unknown page ' + name);
    const old = this.current;
    const node = document.createElement('div');
    const controller = new AbortController();
    const ctx = { node, page, name, params, controller, signal: controller.signal };
    node.dataset.page = name;
    this.next = name;
    this.fire(ctx, 'beforeShow');
    if (!old) this.host.replaceChildren();
    this.host.append(node);
    this.previous = old?.name || null;
    this.current = ctx;
    this.next = null;
    this.fire(ctx, 'onShow');
    this.hide(old);
    window.scrollTo(0, 0);
  }
  refresh() {
    const ctx = this.current;
    if (ctx) ctx.page.update?.(ctx);
  }
  clear() {
    this.hide(this.current);
    this.current = this.previous = this.next = null;
  }
}
const visitorNav = new PageNavigator(document.getElementById('root'));
