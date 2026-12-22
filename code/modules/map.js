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
hooks.page = ({ctx, available, show}) => {
  const a = available.map;
  if (ctx.params.id && a.products.some(p=>p.id===ctx.params.id)) {
    return productPage(show,a,{name:'product',params:{id:ctx.params.id,fromMap:true}});
  }
  return `<section class="content mapPage">
    <div class="mapSurface"><div class="mapCanvas">
      <img draggable="false" src="${esc(a.image.src)}" alt="${esc(a.image.title)}">
      ${a.pins.map((pin,i)=>pinButton(pin,a.locations[i],i)).join('')}
    </div></div>
    <div class="mapChoices" data-page-filters>${a.pins.map((pin,i)=>pinButton(pin,a.locations[i],i,true)).join('')}</div>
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
  ctx.onClick('[data-location]', button=>openLocation(ctx,availableItems().map.locations[Number(button.dataset.location)]));
  ctx.onAction('backToMap',()=>ctx.setParams({id:undefined,item:undefined}));
  if (ctx.params.item) {
    const a = availableItems().map;
    const product = a.products.find(p=>p.id===ctx.params.id);
    const item = product && relatedMedia(product,a.items).find(m=>m.id===ctx.params.item);
    if (item) view(item);
  }
};
hooks.update = layout;
