'use strict';
function productCart(p, compact = false) {
  if (!show.modules.basket) return '';
  const id = '@' + p.id,
    active = basket.includes(id);
  if (compact) {
    const label = esc((active ? 'Remove ' : 'Add ') + p.title + (active ? ' from basket' : ' to basket'));
    return `<button type="button" class="productCart" data-act="pick:${esc(id)}" aria-label="${label}" title="${label}" aria-pressed="${active}">${icon(active ? 'check' : 'shopping-cart', 21)}</button>`;
  }
  return btn(
    'pick:' + id,
    active ? 'Added to basket' : 'Add to basket',
    active ? 'check' : 'shopping-cart',
    active ? 'dark productCart' : 'outline productCart',
    'aria-pressed="' + active + '"',
  );
}
function productImageSource(p, items) {
  const item = p.items
    .map((id) => items.find((m) => m.id === id))
    .find((m) => m?.visible && (m.cover || m.type === 'image'));
  return p.cover || item?.cover || item?.src;
}
function productImage(p, items) {
  const src = productImageSource(p, items);
  return src ? `<img src="${esc(src)}" alt="">` : `<div class="symbol">${icon('package-open', 48)}</div>`;
}
function productPage(s, avail, ctx) {
  const { products, items } = avail;
  const category = ctx?.params?.collection;
  if (ctx?.name === 'product') {
    const p = products.find((x) => x.id === ctx.params.id);
    if (p) {
      const media = relatedMedia(p, items);
      return `<section class="content productDetail" data-page-scroll><div class="productNav">${btn(ctx.params.fromMap ? 'backToMap' : 'browse:products', ctx.params.fromMap ? 'Back to ' + esc(s.moduleContent?.map?.title || 'map') : category ? 'Back to collection' : 'All products', 'arrow-left', 'outline')}<div class="productPager"></div></div>
      <div class="productIntro"><div class="thumb">${productImage(p, items)}</div><div><h1>${esc(p.title)}</h1>${productCart(p)}
      ${p.subtitle ? `<h2>${esc(p.subtitle)}</h2>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}
      ${
        p.specs
          ? `<h3>Specifications</h3><ul>${p.specs
              .split('\n')
              .filter((x) => x.trim())
              .map((x) => `<li>${esc(x)}</li>`)
              .join('')}</ul>`
          : ''
      }</div></div>
      ${media.length ? `<h2 class="related">Related materials</h2>${mediaTiles(s, media)}` : ''}</section>`;
    }
  }
  const filters = collectionFilters(avail, 'products'),
    chosen = filters.find((g) => g.id === category);
  const list = collectionEntries(avail, 'products', category);
  const cards = list.map(p => catalogCard({
    title: p.title, subtitle: p.subtitle || 'View product', image: productImage(p, items),
    action: 'openProduct:' + p.id, arrow: !s.modules.basket, control: productCart(p, true),
  }));
  return `<section class="content catalogPane">${catalogBar(filters, 'Products', 'All products', avail, category)}${chosen?.description ? `<p class="intro">${esc(chosen.description)}</p>` : ''}<booth-scroll label="products"><div class="grid browse">${cards.join('')}</div></booth-scroll></section>`;
}
function openProductContext() {
  const ctx = visitorNav.current;
  if (ctx?.name !== 'product' && !(ctx?.name === 'map' && ctx.params.id)) return;
  const a = availableItems();
  const p = (ctx.name === 'map' ? a.map : a).products.find((p) => p.id === ctx.params.id);
  if (p) return { productId: p.id, productName: p.title };
}
function renderProducts(ctx) {
  renderVisitor(ctx, true);
  const detail = ctx.node.querySelector('.productDetail');
  if (detail)
    attachPager(detail, detail.querySelector('.productPager'), collectionEntries(availableItems(), 'products', ctx.params.collection),
      ctx.params.id, 'product', (p) => visitorNav.navigate('product', { id: p.id, collection: ctx.params.collection }));
}
for (const name of ['products', 'product']) {
  visitorNav.register(name, {
    tab: 'products',
    menu: name === 'products' && {
      title: 'Products', icon: 'package-open', order: 10,
      available: (a) => a.products.length > 0,
    },
    content: productPage,
    route: catalogRoute(name),
    beforeShow: renderProducts,
    update: renderProducts,
    onShow(ctx) {
      showCatalogPage(ctx);
      ctx.onAction('openProduct', (id) => visitorNav.navigate('product', { id, collection: ctx.params.collection }));
      const p = openProductContext();
      if (session && show.modules.analytics && p) {
        session.productViews.push({ ...p, at: Date.now() });
        record();
      }
    },
    beforeHide({ node }) {
      node.querySelectorAll('video').forEach((v) => v.pause());
    },
  });
}
