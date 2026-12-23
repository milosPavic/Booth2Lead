'use strict';
function productEditor() {
  const list = show.products || [];
  const first = show.firstTab !== 'media';
  $('#panel').innerHTML =
    `<div class="startmode"><div><strong>Primary tab</strong><small>Highlighted on the welcome screen. Empty tabs stay hidden.</small></div>
  <div class="seg">${btn('firstTab:products', 'Products', 'package-open', first ? 'chosen' : '') + btn('firstTab:media', 'Media', 'images', !first ? 'chosen' : '')}</div></div>
  <div class="grid collectionGrid">${
    list
      .map(
        (p, i) => `<article class="collectionCard">
    <button class="thumb" data-act="productEdit:${p.id}" aria-label="Edit ${esc(p.title)}">${productImage(p, show.media)}
    <span class="count">${icon('images', 14)}${groupCount(p.items.length)}</span>${!p.visible ? '<span class="hiddenflag">Hidden</span>' : ''}</button>
    <div class="groupInfo"><button class="groupName" data-act="productEdit:${p.id}">${esc(p.title)}</button>
    ${p.subtitle ? `<p>${esc(p.subtitle)}</p>` : ''}</div>
    <div class="groupActions">${btn('productEdit:' + p.id, 'Edit', 'pencil', 'compact')}
    ${btn('productUp:' + p.id, '', 'arrow-up', 'ib', `aria-label="Move ${esc(p.title)} earlier" ${i ? '' : 'disabled'}`)}
    ${btn('productDown:' + p.id, '', 'arrow-down', 'ib', `aria-label="Move ${esc(p.title)} later" ${i === list.length - 1 ? 'disabled' : ''}`)}
    ${ib('productToggle:' + p.id, p.visible ? 'eye' : 'eye-off', (p.visible ? 'Hide ' : 'Show ') + esc(p.title))}
    ${ib('productRemove:' + p.id, 'trash-2', 'Delete ' + esc(p.title))}</div></article>`,
      )
      .join('') ||
    empty(
      'package-open',
      'Create your first product page',
      'Add a photo, product details and related content from your library.',
      '',
    )
  }</div>`;
}
function productForm(existing) {
  const p = existing || {
    id: crypto.randomUUID(),
    title: '',
    subtitle: '',
    description: '',
    specs: '',
    cover: '',
    visible: true,
    items: [],
  };
  dialog(
    existing ? 'Edit product' : 'New product',
    `<form id="productForm">
  <div class="groupEditor"><div>${fields('productPage', p)}${show.collections.length ? collectionMembership(p.id, 'products') : ''}
  </div>
  <div class="mediaPick"><strong>Product image</strong><p class="hint">Use the first available linked image or upload a cover.</p>
  <div id="coverFile">${p.cover ? `<img src="${esc(p.cover)}" alt="Current cover">` : ''}<input type="file" name="photo" aria-label="Product image" accept="image/jpeg,image/png,image/webp"></div>
  ${p.cover ? '<label class="tick"><input name="clear" type="checkbox">Remove cover</label>' : ''}
  <div class="pickhead"><strong>Related content</strong><small id="productCount"></small></div>
  ${
    show.media.length
      ? `<label class="search">${icon('search', 17)}<input type="search" name="find" placeholder="Search library" aria-label="Search library"></label>
  <div class="picklist">${show.media
    .map(
      (
        m,
      ) => `<label class="pickrow"><input type="checkbox" name="item" value="${m.id}" ${p.items.includes(m.id) ? 'checked' : ''}>
  <span class="tiny">${m.cover || m.type === 'image' ? `<img src="${esc(m.cover || m.src)}" alt="">` : icon(glyph[m.type])}</span>
  <span><strong>${esc(m.title)}</strong><small>${kind[m.type]}${m.visible ? '' : ' · Hidden'}</small></span></label>`,
    )
    .join('')}</div>`
      : '<p>You can link media later.</p>'
  }
  <p class="hint">Visitors see only materials available in their gallery.</p>
  </div></div><p class="error" role="alert"></p>${footer(existing ? 'Save product' : 'Create product')}</form>`,
    'groupDialog',
  );
  const f = $('#productForm'),
    a = f.elements;
  function refresh() {
    $('#productCount').textContent = checkedValues(f, 'item').length + ' selected';
    f.querySelectorAll('.pickrow').forEach(
      (r) => (r.hidden = !r.textContent.toLowerCase().includes(a.find.value.toLowerCase().trim())),
    );
  }
  f.oninput = refresh;
  refresh();
  f.onsubmit = submit(async (form) => {
    const checked = checkedValues(form, 'item');
    const entry = {
      ...p,
      ...readFields('productPage', form),
      items: [...new Set([...p.items.filter((id) => checked.includes(id)), ...checked])],
    };
    if (!entry.title) throw Error('Enter a product name.');
    if (a.clear?.checked) entry.cover = '';
    const photo = a.photo.files[0];
    if (photo) {
      if (!['image/png', 'image/webp', 'image/jpeg'].includes(photo.type) || photo.size > 10485760)
        throw Error('Use a PNG, JPG or WebP up to 10 MB.');
      const data = new FormData();
      data.append('media', photo);
      const result = await post('upload', data);
      if (result.type !== 'image') throw Error('Use an image.');
      entry.cover = result.src;
    }
    const list = show.products || [];
    const members = checkedValues(form, 'member');
    const collections = show.collections.map((g) => ({
      ...g,
      products: members.includes(g.id)
        ? [...new Set([...(g.products || []), p.id])]
        : (g.products || []).filter((id) => id !== p.id),
    }));
    await save(
      {
        ...show,
        collections,
        products: existing ? list.map((item) => (item.id === p.id ? entry : item)) : [...list, entry],
      },
      existing ? 'Product updated' : 'Product created',
    );
  });
}
async function changeProduct(action, id) {
  const products = [...(show.products || [])];
  const i = products.findIndex((p) => p.id === id),
    p = products[i];
  if (action === 'productAdd') return productForm();
  if (!p) return;
  if (action === 'productEdit') return productForm(p);
  if (action === 'productRemove')
    return dialog(
      'Delete product?',
      `<div class="pad"><p>Remove “${esc(p.title)}”? Related content will stay in your library.</p><div class="foot">${btn('close', 'Cancel', '', 'outline') + btn('productDelete:' + p.id, 'Delete product', 'trash-2', 'dark')}</div></div>`,
    );
  if (action === 'productDelete') products.splice(i, 1);
  if (action === 'productToggle') products[i] = { ...p, visible: !p.visible };
  if (action === 'productUp' || action === 'productDown') {
    const j = i + (action === 'productUp' ? -1 : 1);
    if (!products[j]) return;
    [products[i], products[j]] = [products[j], products[i]];
  }
  const collections =
    action === 'productDelete'
      ? show.collections.map((g) => ({ ...g, products: (g.products || []).filter((x) => x !== id) }))
      : show.collections;
  await save({ ...show, products, collections }, 'Product pages updated');
}
function productReport(views) {
  const counts = new Map(
    (show.products || []).map((p) => [p.id, { title: p.title, opens: 0, views: 0, requests: 0 }]),
  );
  function count(x, field) {
    if (!x.productId) return;
    if (!counts.has(x.productId))
      counts.set(x.productId, { title: x.productName, opens: 0, views: 0, requests: 0 });
    counts.get(x.productId)[field]++;
  }
  for (const v of statsRows()) {
    for (const x of v.productViews || []) count(x, 'opens');
    for (const x of v.requestSources || []) count(x, 'requests');
  }
  for (const x of views) count(x, 'views');
  if (!counts.size) return '';
  return `<h3 class="subhead">Product performance</h3><div class="table"><table><thead><tr><th>Product</th><th>Page views</th><th>Media views</th><th>Items requested</th></tr></thead><tbody>${[...counts.values()].map((p) => `<tr><td>${esc(p.title)}</td><td>${p.opens}</td><td>${p.views}</td><td>${p.requests}</td></tr>`).join('')}</tbody></table></div>`;
}
