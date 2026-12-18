'use strict';
function collectionFilters(avail, tab) {
  const products = tab === 'products',
    ids = new Set((products ? avail.products : avail.items).map((i) => i.id));
  return avail.groups.filter((g) => (products ? g.products || [] : g.items).some((id) => ids.has(id)));
}
function catalogBar(groups, title, allTitle, available) {
  const tree = collectionTree(groups);
  const path = tree.path(category);
  const current = path.at(-1);
  const nested = current && groups.some((g) => g.parentId);
  const children = tree.below(current?.id || '');
  const choices = children.length ? children : tree.below(current?.parentId || '');
  const heading = `<h1>${esc(current?.title || title)}</h1>`;
  if (!groups.length) return `<div class="catalogBar">${heading}</div>`;
  const crumb = (id, label) => btn('category:' + id, `<span>${esc(label)}</span>`, '', 'outline') + icon('chevron-right', 15);
  const trail = nested
    ? `<div class="catalogTrail" role="navigation" aria-label="Collection path">${crumb('', allTitle)}${path.slice(0, -1).map((g) => crumb(g.id, g.title)).join('')}${heading}</div>`
    : heading;
  const chips = choices.map((g) => {
    const src = collectionImage(g, available.items, available.products);
    const cover = src ? `<img src="${esc(src)}" alt="">` : collectionSymbol(g.icon || 'layers', 20);
    const more = tree.below(g.id).length ? icon('chevron-right', 16) : '';
    return btn('category:' + g.id, cover + `<span>${esc(g.title)}</span>` + more, '',
      'collectionChip ' + (category === g.id ? 'dark' : 'outline'), `aria-pressed="${category === g.id}"`);
  });
  if (!nested) chips.unshift(btn('category:', allTitle, '', current ? 'outline' : 'dark', `aria-pressed="${!current}"`));
  return `<div class="catalogBar">${trail}<div class="categories" role="group" aria-label="Filter by collection">${chips.join('')}</div></div>`;
}
function collectionEntries(available, tab) {
  const chosen = collectionFilters(available, tab).find((g) => g.id === category);
  const field = tab === 'products' ? 'products' : 'items';
  const list = available[field];
  if (!chosen) return list;
  const ids = new Set(chosen[field]);
  return list.filter((item) => ids.has(item.id));
}
function relatedMedia(product, items) {
  const ids = new Set(product.items);
  return items.filter((item) => ids.has(item.id));
}
function lightboxItems(available, ctx) {
  const product = ctx.name === 'product' && available.products.find((p) => p.id === ctx.params.id);
  const list = product ? relatedMedia(product, available.items) : collectionEntries(available, 'gallery');
  return list.filter((m) => m.type === 'image' || m.type === 'video');
}
function attachPager(surface, controls, list, id, label, select) {
  const i = list.findIndex((item) => item.id === id);
  if (i < 0 || list.length < 2) return;
  const step = (direction) => select(list[(i + direction + list.length) % list.length]);
  controls.innerHTML = '<button type="button" aria-label="Previous ' + label + '">' + icon('chevron-left', 26) +
    '</button><span>' + (i + 1) + ' / ' + list.length + '</span>' +
    '<button type="button" aria-label="Next ' + label + '">' + icon('chevron-right', 26) + '</button>';
  controls.firstElementChild.onclick = () => step(-1);
  controls.lastElementChild.onclick = () => step(1);
  let pointer;
  surface.classList.add('swipeSurface');
  surface.onpointerdown = (e) => {
    pointer = null;
    if (!e.isPrimary || e.button !== 0 || e.target.closest('input, a, .playbar, button:not(.surfacePlay)')) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.target.setPointerCapture(e.pointerId);
  };
  surface.onpointercancel = () => { pointer = null; };
  surface.onpointerup = (e) => {
    if (pointer?.id !== e.pointerId) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    pointer = null;
    if (Math.abs(dx) < 52 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    step(dx < 0 ? 1 : -1);
    idle();
  };
}
function kioskLibrary(s, available) {
  const groups = collectionFilters(available, 'gallery');
  const chosen = groups.find((g) => g.id === category);
  const list = collectionEntries(available, 'gallery');
  return `<section class="content catalogPane">${catalogBar(groups, s.headline || 'Media', 'All media', available)}${chosen?.description ? `<p class="intro">${esc(chosen.description)}</p>` : ''}<booth-scroll label="media">${mediaTiles(s, list)}</booth-scroll></section>`;
}
function mediaTiles(s, list) {
  return `<div class="grid browse mediaCards">${list
    .map((m) => {
      const selected = basket.includes(m.id);
      const choose = s.modules.basket
        ? `<button type="button" role="checkbox" aria-checked="${selected}" aria-label="${esc(m.title)} in basket" data-act="pick:${m.id}" class="pickToggle">
 <span>${selected ? icon('check', 22) : ''}</span><strong>${selected ? 'Added' : 'Add'}</strong></button>`
        : '';
      return `<article class="${selected ? 'picked' : ''}"><button class="thumb" data-act="view:${m.id}" aria-label="Open ${esc(m.title)}">${thumbnail(m)}</button><div class="meta"><button class="title" data-act="view:${m.id}"><strong>${esc(m.title)}</strong><small>${kind[m.type]}</small></button>${choose}</div></article>`;
    })
    .join('')}</div>`;
}
visitorNav.register('gallery', {
  beforeShow(ctx) {
    renderVisitor(ctx, true);
  },
  update(ctx) {
    renderVisitor(ctx, true);
  },
  onShow() {
    idle();
  },
  beforeHide({ node }) {
    node.querySelectorAll('video').forEach((v) => v.pause());
  },
});
