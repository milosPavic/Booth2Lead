'use strict';

// A tab is a registered navigator page with menu metadata and a content renderer.
// Details can share its tab without adding another entrance choice.
function visitorTabs(available) {
  const tabs = [];
  for (const [name, page] of visitorNav.pages) {
    if (page.menu && (!available || page.menu.available(available))) {
      const title = available && page.menu.displayName?.(available);
      tabs.push({ name, ...page.menu, title: title || page.menu.title });
    }
  }
  return tabs.sort((a, b) => a.order - b.order);
}
function hasContent(available) {
  return visitorTabs(available).length > 0;
}
function firstPage(s, available) {
  const tabs = visitorTabs(available);
  if (s.firstTab === 'media' && tabs.some((t) => t.name === 'gallery')) return 'gallery';
  return tabs[0]?.name;
}
function visitorMenu(s, available, ctx) {
  const active = ctx?.page?.tab || ctx?.name || firstPage(s, available);
  return `<nav class="visitorTabs">${visitorTabs(available).map(({ name, title, icon }) =>
    btn('browse:' + name, esc(title), icon, name === active ? 'dark' : 'outline')).join('')}</nav>`;
}
function browsePage(s, available, ctx) {
  const page = ctx?.page || visitorNav.pages.get(ctx?.name || firstPage(s, available));
  return page?.content?.(s, available, ctx) ?? '<div class="empty">No content available.</div>';
}
function recordTabOpen(ctx) {
  if (ctx.params.only || ctx.params.entering || ctx.params.ending) return;
  const tab = ctx.page.tab || ctx.name;
  const previous = visitorNav.previous;
  if ((visitorNav.pages.get(previous)?.tab || previous) === tab) return;
  if (!visitorNav.pages.get(tab)?.menu) return;
  session.moduleOpens[tab] = (session.moduleOpens[tab] || 0) + 1;
  record();
}

// Extra visitor tabs are declared once in schema.json. Only code installed
// alongside the app can supply hooks. Show data is never evaluated as JS.
function registerVisitorModule(definition, setup) {
  const { name, title, icon, fields = [] } = definition;
  const hooks = {};
  setup?.(hooks);
  const enabled = (a) => a.extensions?.[name] === true && (!hooks.available || hooks.available(a));
  const route = hooks.route || {};
  function render(ctx) {
    renderVisitor(ctx, true);
  }
  visitorNav.register(name, {
    menu: {
      title, icon, order: 50, available: enabled, displayName: hooks.displayName,
      cover(a) {
        if (hooks.cover) return hooks.cover(a);
        const id = hooks.coverId?.(a);
        return id && a.items.find((m) => m.type === 'image' && m.id === id)?.src;
      },
    },
    route: {
      ...route,
      read(query, available) {
        if (!enabled(available)) return null;
        return route.read ? route.read(query, available) : {};
      },
    },
    content(s, available, ctx) {
      if (!enabled(available)) return '';
      const values = s.moduleContent?.[name] || {};
      if (hooks.page) return hooks.page({ ctx, values, available, show:s });
      const body = hooks.render
        ? hooks.render({ ctx, values, available })
        : fields.map((f) => values[f.name] ? `<p>${esc(values[f.name])}</p>` : '').join('');
      return `<section class="content catalogPane">${catalogBar([], title)}
        <booth-scroll label="${name}"><div class="moduleBody">${body}</div></booth-scroll></section>`;
    },
    beforeShow(ctx) { render(ctx); hooks.beforeShow?.(ctx); },
    restartOnSelect: hooks.restartOnSelect,
    onShow: hooks.onShow,
    beforeHide: hooks.beforeHide,
    onHide: hooks.onHide,
    onReset: hooks.onReset,
    update(ctx) { render(ctx); hooks.update?.(ctx); },
  });
}
