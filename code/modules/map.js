// Mounted by visitor-modules.php in both the editor preview and the display.
// Return to the full image after switching tabs. Reloads keep their explicit URL.
hooks.restartOnSelect = true;
hooks.onHide = ctx => ctx.resetState();
hooks.available = a => !!a.map?.pins.length;
hooks.displayName = a => a.map?.title;
hooks.cover = a => a.map?.image?.src;
hooks.route = {
  write: ({params}) => ({ id:params.id, item:modal.querySelector('.viewer')?.dataset.mediaId }),
  read(query, a) {
    const product = a.map.products.find(p=>p.id===query.get('id'));
    return { params:product ? { id:product.id, item:query.get('item') } : {} };
  },
};
function pinButton(pin, product, index, list = false) {
  const label = esc(pin.label || product.title);
  const style = list ? '' : ` style="left:${pin.x}%;top:${pin.y}%"`;
  return `<button type="button" class="${list?'mapChoice':'locationPin'}" data-location="${index}" aria-label="${label}"${style}>
    <b>${index+1}</b>${list?label:''}</button>`;
}
hooks.page = ({ctx, available, show, values}) => {
  const a = available.map;
  if (ctx.params.id && a.products.some(p=>p.id===ctx.params.id)) {
    return productPage(show,a,{name:'product',params:{id:ctx.params.id,fromMap:true}});
  }
  return `<section class="content mapPage">
    <div class="mapTools">
      <button type="button" class="btn outline" data-map-list aria-haspopup="dialog">
        ${icon('list',20)}<span>Locations</span><b>${a.pins.length}</b>
      </button>
      <button type="button" class="btn outline" data-zoom="in" aria-label="Zoom in">${icon('plus',22)}</button>
      <button type="button" class="btn outline" data-zoom="out" aria-label="Zoom out" disabled>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2" d="M5 12h14"/></svg>
      </button>
      <button type="button" class="btn outline" data-zoom="fit" aria-label="Fit map" disabled>${icon('maximize',19)}</button>
    </div>
    <div class="mapSurface"><div class="mapCanvas" data-pulse="${!!values.pulse}" data-effect="${!!values.clickEffect}">
      <img draggable="false" src="${esc(a.image.src)}" alt="${esc(a.image.title)}">
      ${a.pins.map((pin,i)=>pinButton(pin,a.locations[i],i)).join('')}
    </div></div>
  </section>`;
};
function openLocation(ctx, product) {
  if (!product) return;
  ctx.setParams({id:product.id,item:undefined});
  if (session && show.modules.analytics) {
    session.productViews.push({productId:product.id,productName:product.title,at:Date.now()});
    record();
  }
}
function selectLocation(ctx, button) {
  const canvas = button.closest('.mapCanvas');
  if (ctx.pendingPin || !canvas) return;
  const product = availableItems().map.locations[Number(button.dataset.location)];
  if (canvas.dataset.effect !== 'true') return openLocation(ctx, product);
  button.classList.add('mapHit');
  const hit = button.querySelector('b').getAnimations().find(a=>a.animationName==='mapHit');
  if (!hit) return openLocation(ctx,product);
  ctx.pendingPin = hit;
  hit.finished.then(() => {
    if (!ctx.signal.aborted && button.isConnected) openLocation(ctx,product);
  }, () => {}).finally(() => { ctx.pendingPin = null; });
}
function locationsDialog(ctx) {
  const a = availableItems().map;
  dialog('Locations', `<div class="mapSearch">
    <label class="field"><input aria-label="Search locations" placeholder="Search locations or products"
      type="search" inputmode="none" data-touch-keys autocomplete="off" maxlength="96"></label>
    <booth-scroll label="locations"><div class="mapChoices">
      ${a.pins.map((pin,i)=>pinButton(pin,a.locations[i],i,true)).join('')}
      <p role="status" hidden>No matching locations</p>
    </div></booth-scroll></div>`, 'locationDialog');
  const holder = modal.querySelector('.mapSearch');
  holder.style.setProperty('--locations-height', (a.pins.length * 64 + 16) + 'px');
  const buttons = [...holder.querySelectorAll('[data-location]')];
  const keys = a.pins.map((pin,i)=>`${i+1} ${pin.label || ''} ${a.locations[i].title}`.toLowerCase());
  holder.querySelector('input').oninput = e => {
    const q = e.target.value.toLowerCase().trim();
    buttons.forEach((b,i)=>{ b.hidden = !keys[i].includes(q); });
    holder.querySelector('p').hidden = buttons.some(b=>!b.hidden);
    holder.querySelector('.scrollBox').scrollTop = 0;
    holder.querySelector('booth-scroll').update();
  };
  // Keep the keyboard in place until the selected row receives its click.
  holder.onmousedown = e => {
    if (e.target.closest('[data-location]')) e.preventDefault();
  };
  holder.onclick = e => {
    const row = e.target.closest('[data-location]');
    if (!row || ctx.signal.aborted) return;
    closeDialog();
    openLocation(ctx,a.locations[Number(row.dataset.location)]);
  };
}
function zoomMap(ctx, action) {
  const surface = ctx.node.querySelector('.mapSurface');
  const canvas = surface.querySelector('.mapCanvas');
  const before = canvas.getBoundingClientRect();
  const factor = Number(canvas.dataset.zoom || 1);
  const zoom = action === 'fit' ? 1 : Math.max(1,Math.min(8, factor * (action === 'in' ? 2 : .5)));
  canvas.dataset.zoom = zoom;
  canvas.style.setProperty('--zoom',zoom);
  const after = canvas.getBoundingClientRect();
  // Follow the same point when zooming. Flex auto margins center a fitted image.
  const rect = surface.getBoundingClientRect();
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  surface.scrollBy((cx - before.left) * zoom/factor - (cx - after.left),
                   (cy - before.top) * zoom/factor - (cy - after.top));
  ctx.node.querySelectorAll('[data-zoom].btn').forEach(b=>{
    b.disabled = b.dataset.zoom === 'in' ? zoom === 8 : zoom === 1;
  });
}
function layout(ctx) {
  const image = ctx.node.querySelector('.mapCanvas img');
  if (image) {
    const fit = () => {
      if (image.naturalHeight) image.parentElement.style.setProperty('--ratio', image.naturalWidth/image.naturalHeight);
    };
    if (image.complete) fit();
    else image.addEventListener('load',fit,{once:true,signal:ctx.signal});
    return;
  }
  const detail = ctx.node.querySelector('.productDetail');
  if (detail) attachPager(detail,detail.querySelector('.productPager'),availableItems().map.products,
    ctx.params.id,'product',p=>openLocation(ctx,p));
}
hooks.onShow = ctx => {
  layout(ctx);
  // Touch panning is native. Mouse users can drag the zoomed image.
  let drag;
  ctx.on(ctx.node,'pointerdown', e=>{
    const surface = e.target.closest('.mapSurface');
    if (!surface || e.pointerType !== 'mouse' || e.button !== 0 || e.target.tagName !== 'IMG') return;
    drag = { surface, id:e.pointerId, x:e.clientX + surface.scrollLeft, y:e.clientY + surface.scrollTop };
    surface.setPointerCapture(e.pointerId);
  });
  ctx.on(ctx.node,'lostpointercapture', ()=>{ drag = null; });
  ctx.on(ctx.node,'pointermove', e=>{
    if (drag?.id===e.pointerId) drag.surface.scrollTo(drag.x-e.clientX,drag.y-e.clientY);
  });
  ctx.onClick('[data-location]', button=>selectLocation(ctx,button));
  ctx.onClick('[data-map-list]', ()=>locationsDialog(ctx));
  ctx.onClick('.btn[data-zoom]', button=>zoomMap(ctx,button.dataset.zoom));
  ctx.onAction('backToMap',()=>ctx.setParams({id:undefined,item:undefined}));
  if (ctx.params.item) {
    const a = availableItems().map;
    const product = a.products.find(p=>p.id===ctx.params.id);
    const item = product && relatedMedia(product,a.items).find(m=>m.id===ctx.params.item);
    if (item) view(item);
  }
};
hooks.update = layout;
