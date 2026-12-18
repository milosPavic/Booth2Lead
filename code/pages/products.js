'use strict';
function productCart(p) {
  if (!show.modules.basket) return '';
  const id = '@' + p.id,
    active = basket.includes(id);
  return btn(
    'pick:' + id,
    active ? 'Added to basket' : 'Add to basket',
    active ? 'check' : 'shopping-cart',
    active ? 'dark productCart' : 'outline productCart',
    'aria-pressed="' + active + '"',
  );
}
function productImage(p, items) {
  const item = p.items
    .map((id) => items.find((m) => m.id === id))
    .find((m) => m?.visible && (m.cover || m.type === 'image'));
  const src = p.cover || item?.cover || item?.src;
  return src ? `<img src="${esc(src)}" alt="">` : `<div class="symbol">${icon('package-open', 48)}</div>`;
}
const firstPage = (s, avail) =>
  avail.products.length && (s.firstTab !== 'media' || !avail.items.length)
    ? 'products'
    : avail.items.length
      ? 'gallery'
      : avail.games.cards.length
        ? 'games'
        : 'survey';
const hasContent = (avail) =>
  !!(avail.items.length || avail.products.length || avail.games.cards.length || avail.survey);
function visitorMenu(s, avail, ctx) {
  const { products, items } = avail;
  const screen = ctx?.name || firstPage(s, avail);
  return `<nav class="visitorTabs">${products.length ? btn('browse:products', 'Products', 'package-open', ['products', 'product'].includes(screen) ? 'dark' : 'outline') : ''}
  ${items.length ? btn('browse:gallery', 'Media', 'images', screen === 'gallery' ? 'dark' : 'outline') : ''}${avail.games.cards.length ? btn('browse:games', 'Games', 'sparkles', screen === 'games' ? 'dark' : 'outline') : ''}${avail.survey ? btn('browse:survey', 'Survey', 'square-pen', screen === 'survey' ? 'dark' : 'outline') : ''}</nav>`;
}
function browsePage(s, avail, ctx) {
  const { products, groups, items } = avail;
  const screen = ctx?.name || firstPage(s, avail);
  if (screen === 'survey') return surveyBody(activeSurvey(s));
  if (!hasContent(avail)) return '<div class="empty">No content available.</div>';
  if (screen === 'games') return gamesMenu(avail.games);
  if (screen === 'gallery') return kioskLibrary(s, avail);
  if (screen === 'product') {
    const p = products.find((x) => x.id === ctx.params.id);
    if (p) {
      const media = relatedMedia(p, items);
      return `<section class="content productDetail"><div class="productNav">${btn('browse:products', category ? 'Back to collection' : 'All products', 'arrow-left', 'outline')}<div class="productPager"></div></div>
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
  const list = collectionEntries(avail, 'products');
  return `<section class="content catalogPane">${catalogBar(filters, 'Products', 'All products', avail)}${chosen?.description ? `<p class="intro">${esc(chosen.description)}</p>` : ''}<booth-scroll label="products"><div class="grid browse">${list.map((p) => `<article><button type="button" class="openGroup" data-act="openProduct:${p.id}"><span class="thumb">${productImage(p, items)}</span><span class="groupInfo"><strong class="groupName">${esc(p.title)}</strong><small>${esc(p.subtitle || 'View product')}${icon('arrow-right', 17)}</small></span></button>${productCart(p)}</article>`).join('')}</div></booth-scroll></section>`;
}
function openProductContext() {
  const ctx = visitorNav.current;
  if (ctx?.name !== 'product') return;
  const p = availableItems().products.find((p) => p.id === ctx.params.id);
  if (p) return { productId: p.id, productName: p.title };
}
function renderProducts(ctx) {
  renderVisitor(ctx, true);
  const detail = ctx.node.querySelector('.productDetail');
  if (detail)
    attachPager(detail, detail.querySelector('.productPager'), collectionEntries(availableItems(), 'products'),
      ctx.params.id, 'product', (p) => visitorNav.navigate('product', { id: p.id }));
}
for (const name of ['products', 'product']) {
  visitorNav.register(name, {
    beforeShow: renderProducts,
    update: renderProducts,
    onShow() {
      idle();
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
