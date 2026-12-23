'use strict';
function collectionFilters(avail, tab) {
  const products = tab === 'products',
    ids = new Set((products ? avail.products : avail.items).map((i) => i.id));
  return avail.groups.filter((g) => (products ? g.products || [] : g.items).some((id) => ids.has(id)));
}
// A single control for both ALL buttons and the compact file types.
function catalogFilter(action, name, pressed, label = 'ALL', disabled = false) {
  return btn(action, label, '', 'catalogFilter ' + (pressed ? 'dark' : 'outline'),
    `aria-label="${name}" aria-pressed="${pressed}"${disabled ? ' disabled' : ''}`);
}
function catalogBar(groups, title, allTitle, available, category = '', formats = '') {
  const tree = collectionTree(groups);
  const path = tree.path(category);
  const current = path.at(-1);
  const nested = current && groups.some((g) => g.parentId);
  const children = tree.below(current?.id || '');
  const choices = children.length ? children : tree.below(current?.parentId || '');
  const heading = `<h1>${esc(nested ? current.title : title)}</h1>`;
  if (!groups.length) return `<div class="catalogBar${formats ? ' mediaBar' : ''}">${heading}${formats}</div>`;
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
  const all = catalogFilter('category:', 'All collections', !current);
  const collections = `<div class="categories" role="group" aria-label="Filter by collection">
    ${all}<div class="collectionOptions" data-page-filters>${chips.join('')}</div>
  </div>`;
  return formats
    ? `<div class="catalogBar mediaBar">${trail}${collections}${formats}</div>`
    : `<div class="catalogBar">${trail}${collections}</div>`;
}
function collectionEntries(available, tab, category) {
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
const mediaFormats = [
  ['all', 'All formats'],
  ['image', 'Images', 'IMG'],
  ['video', 'Videos', 'VID'],
  ['pdf', 'PDFs', 'PDF'],
];
// Only visible items in this collection determine what can be selected.
function gallerySelection(available, ctx) {
  const items = collectionEntries(available, 'gallery', ctx?.params?.collection);
  const types = new Set(items.map((m) => m.type));
  const requested = ctx?.params?.mediaType;
  const active = types.has(requested) ? requested : 'all';
  return { types, active, items: active === 'all' ? items : items.filter((m) => m.type === active) };
}
function formatPicker({ types, active }) {
  return `<div class="mediaFormats" role="group" aria-label="Filter by media type">${mediaFormats.map(([type, name, label]) => {
    const disabled = type !== 'all' && !types.has(type);
    return catalogFilter('mediaType:' + type, name, type === active, label, disabled);
  }).join('')}</div>`;
}
function lightboxItems(available, ctx) {
  if (ctx.name === 'map') available = available.map;
  const product = (ctx.name === 'product' || ctx.name === 'map') && available.products.find((p) => p.id === ctx.params.id);
  const list = product ? relatedMedia(product, available.items) : gallerySelection(available, ctx).items;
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
function kioskLibrary(s, available, ctx) {
  const category = ctx?.params?.collection;
  const groups = collectionFilters(available, 'gallery');
  const chosen = groups.find((g) => g.id === category);
  const selection = gallerySelection(available, ctx);
  if (ctx?.params) ctx.params.mediaType = selection.active;
  const bar = catalogBar(groups, 'Media', 'Collections', available, category, formatPicker(selection));
  return `<section class="content catalogPane galleryPane">${bar}${chosen?.description ? `<p class="intro">${esc(chosen.description)}</p>` : ''}<booth-scroll label="media">${mediaTiles(s, selection.items)}</booth-scroll></section>`;
}
// A single image and caption layout for products, media and games. Keep
// basket and prize actions outside the main touch target.
function catalogCard({ title, subtitle, image, action, game, arrow = false, control = '', footer = '', picked = false }) {
  const target = game ? `data-game="${esc(game)}"` : `data-act="${esc(action)}" aria-label="Open ${esc(title)}"`;
  return `<article class="catalogCard${picked ? ' picked' : ''}">
    <button type="button" class="openGroup" ${target}>
      <span class="thumb">${image}</span>
      <span class="groupInfo"><strong class="groupName">${esc(title)}</strong>
        ${subtitle || arrow ? `<small>${esc(subtitle || '')}${arrow ? icon('arrow-right', 20) : ''}</small>` : ''}
      </span>
    </button>${control}${footer}
  </article>`;
}
function mediaTiles(s, list) {
  return `<div class="grid browse mediaCards">${list
    .map((m) => {
      const selected = basket.includes(m.id);
      const choose = s.modules.basket
        ? `<button type="button" role="checkbox" aria-checked="${selected}" aria-label="${esc(m.title)} in basket" data-act="pick:${m.id}" class="pickToggle">
 <span>${selected ? icon('check', 22) : ''}</span><strong>${selected ? 'Added' : 'Add'}</strong></button>`
        : '';
      return catalogCard({
        title: m.title, subtitle: kind[m.type], image: thumbnail(m), action: 'view:' + m.id,
        control: choose, picked: selected,
      });
    })
    .join('')}</div>`;
}
// Products and Media share the same collection and viewer controls.
function catalogRoute(name) {
  const gallery = name === 'gallery';
  return {
    name: gallery ? 'media' : name,
    // On a first visit only, share the nearest matching parent collection.
    initial(current, available) {
      const id = current?.params.collection;
      if (!id) return {};
      const matches = new Set(collectionFilters(available, name).map((g) => g.id));
      const path = collectionTree(available.groups).path(id);
      return { collection: path.reverse().find((g) => matches.has(g.id))?.id };
    },
    write({ params }) {
      return {
        collection: params.collection,
        id: params.id,
        type: params.mediaType === 'all' ? '' : params.mediaType,
        item: modal.querySelector('.viewer')?.dataset.mediaId,
      };
    },
    read(query, available) {
      if (!(gallery ? available.items : available.products).length) return null;
      const product = name === 'product' && available.products.find((p) => p.id === query.get('id'));
      const groups = collectionFilters(available, gallery ? 'gallery' : 'products');
      const group = groups.find((g) => g.id === query.get('collection') && (!product || g.products?.includes(product.id)));
      const params = { collection: group?.id };
      if (product) params.id = product.id;
      if (gallery) params.mediaType = query.get('type');
      if (gallery || product) params.item = query.get('item');
      return { name: name === 'product' && !product ? 'products' : name, params };
    },
  };
}
function showCatalogPage(ctx) {
  ctx.onAction('category', (collection) => ctx.setParams({ collection }));
  if (!ctx.params.item) return;
  const available = availableItems();
  const product = available.products.find((p) => p.id === ctx.params.id);
  const items = product ? relatedMedia(product, available.items) : gallerySelection(available, ctx).items;
  const item = items.find((m) => m.id === ctx.params.item);
  if (item) view(item);
}
visitorNav.register('gallery', {
  menu: { title: 'Media', icon: 'images', order: 20, available: (a) => a.items.length > 0 },
  content: kioskLibrary,
  route: catalogRoute('gallery'),
  beforeShow(ctx) {
    renderVisitor(ctx, true);
  },
  update(ctx) {
    renderVisitor(ctx, true);
  },
  onShow(ctx) {
    showCatalogPage(ctx);
    ctx.onAction('mediaType', (mediaType) => {
      if (ctx.params.mediaType === mediaType) return;
      ctx.setParams({ mediaType });
      ctx.node.querySelector('.mediaFormats [aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  },
  beforeHide({ node }) {
    node.querySelectorAll('video').forEach((v) => v.pause());
  },
});
