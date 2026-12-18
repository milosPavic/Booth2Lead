'use strict';
function backgroundFor(b, items) {
  if (b.backgroundMediaId)
    return items.find((m) => m.id === b.backgroundMediaId && m.type === 'image')?.src || '';
  return b.backgroundImage || '';
}
function welcomePage(s, avail, mini, brand) {
  const { items, products } = avail;
  const background = backgroundFor(brand, items);
  const choices = ['products', 'gallery'].filter((name) =>
    name === 'products' ? products.length : items.length,
  );
  if (avail.games.cards.length) choices.push('games');
  if (avail.survey) choices.push('survey');
  const primary = firstPage(s, avail);
  if (brand.layout === 'showcase') return showcaseEntrance(s, avail, choices, primary, mini, background);
  const buttons = choices
    .map((name) =>
      btn(
        'begin:' + name,
        (name === 'survey'
          ? 'Survey'
          : name === 'games'
            ? 'Games'
            : name === 'products'
              ? 'Products'
              : 'Media') + icon('arrow-right', 20),
        '',
        name === primary ? 'primary large' : 'outline large',
      ),
    )
    .join('');
  const hero = background
    ? `<img class="brandPhoto" draggable="false" alt="" src="${esc(background)}">`
    : primary === 'products'
      ? productImage(products[0], items)
      : items[0]
        ? thumbnail(items[0])
        : icon('images', 60);
  return `<div class="welcome"><div><h4>${esc(s.title)}${s.booth ? ' · Booth ' + esc(s.booth) : ''}</h4>
  <h1>${esc(s.headline || 'Explore our collection')}</h1><div class="entryChoices">${buttons}</div>
  ${hasContent(avail) ? '' : '<p>No materials are available yet.</p>'}
  ${preview && !mini ? '<small>Preview · No visits are recorded</small>' : ''}</div>
  <div class="cover">${hero}</div></div>`;
}
visitorNav.register('welcome', {
  beforeShow(ctx) {
    renderVisitor(ctx, false);
  },
  onShow({ node, signal }) {
    idle();
    // Keep direct choices, preview controls and the staff long press independent.
    node.addEventListener(
      'click',
      (event) => {
        if (modal.open || event.defaultPrevented || event.target.closest('button, a, [data-act]')) return;
        if (hasContent(availableItems())) checkIn();
      },
      { signal },
    );
  },
  update(ctx) {
    renderVisitor(ctx, false);
  },
  beforeHide({ node }) {
    node.querySelector('video')?.pause();
  },
});

// The entrance uses the same filtered catalog as the tabs. Never use a hidden item for a cover.
function showcaseEntrance(s, avail, choices, primary, mini, background) {
  const photos = avail.items.filter((m) => m.type === 'image');
  const first = avail.products[0];
  const productSrc = first?.cover || photos.find((m) => first?.items.includes(m.id))?.src;
  const gallerySrc =
    photos.find((m) => m.src !== productSrc)?.src ||
    photos[0]?.src ||
    avail.items.find((m) => m.cover)?.cover;
  const options = avail.games.cards.flatMap((c) => c.images);
  const gameSrc = options.find((m) => ![productSrc, gallerySrc].includes(m.src))?.src || options[0]?.src;
  const back =
    background ||
    photos.find((m) => ![productSrc, gallerySrc, gameSrc].includes(m.src))?.src ||
    gallerySrc ||
    productSrc ||
    gameSrc;
  const tiles = {
    products: ['Products', 'package-open', productSrc],
    gallery: ['Media', 'images', gallerySrc],
    games: ['Games', 'sparkles', gameSrc],
    survey: [
      'Survey',
      'square-pen',
      photos.find((m) => ![productSrc, gallerySrc, gameSrc].includes(m.src))?.src,
    ],
  };
  const cards = choices
    .map((id) => {
      const [title, ico, src] = tiles[id];
      return `<button type="button" class="showTile ${id === primary ? 'featuredTile' : ''}" data-act="begin:${id}">
      <span class="tilePhoto">${src ? `<img src="${esc(src)}" draggable="false" alt="">` : icon(ico, 70)}</span>
      <span class="tileCaption">${title}${icon('arrow-right', 26)}</span>
    </button>`;
    })
    .join('');
  return `<div class="showEntrance ${background ? 'customBackdrop' : ''}">
     ${back ? `<img class="showBackdrop ${background ? 'brandPhoto' : ''}" src="${esc(back)}" alt="">` : ''}
     <div class="exhibitIntro"><h4>${esc(s.title)}${s.booth ? ' · Booth ' + esc(s.booth) : ''}</h4>
     <h1>${esc(s.headline || 'Explore our collection')}</h1></div>
     <div class="showChoices">${cards || '<p>No materials are available yet.</p>'}</div>
     ${preview && !mini ? '<small>Preview · No visits are recorded</small>' : ''}
   </div>`;
}
