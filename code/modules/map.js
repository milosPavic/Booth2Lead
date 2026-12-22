// Mounted by visitor-modules.php in both the editor preview and the display.
// Return to the full image after switching tabs. Reloads keep their explicit URL.
hooks.restartOnSelect = true;
hooks.onHide = ctx => { ctx.observer?.disconnect(); ctx.resetState(); };
hooks.available = a => !!a.map?.products.length;
hooks.displayName = a => a.map?.title;
hooks.cover = a => a.map?.image?.src;
const atLevel = (map, id) => map.levels.get(id) || map;
hooks.route = {
  write: ({params}) => ({ section:params.section, id:params.id, item:modal.querySelector('.viewer')?.dataset.mediaId }),
  read(query, a) {
    const level = atLevel(a.map,query.get('section'));
    const product = level.products.find(p=>p.id===query.get('id'));
    const params = {section:level.id || undefined};
    if (product) Object.assign(params,{id:product.id,item:query.get('item')});
    return { params };
  },
};
function changeLevel(ctx, id) {
  ctx.setParams({section:id || undefined,id:undefined,item:undefined});
}
hooks.page = ({ctx, available, show, values}) => {
  const a = ctx.level = atLevel(available.map,ctx.params.section);
  if (!a.id) ctx.params.section = undefined;
  if (ctx.params.id && a.products.some(p=>p.id===ctx.params.id)) {
    return productPage(show,a,{name:'product',params:{id:ctx.params.id,fromMap:true}});
  }
  return `<section class="content mapPage">
    <div class="mapTools">
      ${a.id ? `<button type="button" class="btn outline" data-map-back aria-label="Back">${icon('chevron-left',21)}<span>Back</span></button>` : ''}
      <button type="button" class="btn outline" data-map-list aria-haspopup="dialog">
        ${icon('list',20)}<span>Locations</span><b>${a.entries.length}</b>
      </button>
      <button type="button" class="btn outline" data-zoom="in" aria-label="Zoom in">${icon('plus',22)}</button>
      <button type="button" class="btn outline" data-zoom="out" aria-label="Zoom out" disabled>
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path stroke="currentColor" stroke-width="2" d="M5 12h14"/></svg>
      </button>
      <button type="button" class="btn outline" data-zoom="fit" aria-label="Fit map" disabled>${icon('maximize',19)}</button>
    </div>
    <div class="mapSurface"><div class="mapCanvas" data-pulse="${!!values.pulse}" data-effect="${!!values.clickEffect}">
      <img draggable="false" src="${esc(a.image.src)}" alt="${esc(a.image.title)}">
      <div class="mapMarkers"></div>
    </div></div>
  </section>`;
};
function openLocation(ctx, product, section = ctx.params.section) {
  if (!product) return;
  ctx.setParams({section:section || undefined,id:product.id,item:undefined});
  if (session && show.modules.analytics) {
    session.productViews.push({productId:product.id,productName:product.title,at:Date.now()});
    record();
  }
}
function selectLocation(ctx, button) {
  const canvas = button.closest('.mapCanvas');
  if (ctx.pendingPin || !canvas) return;
  const product = ctx.level.locations[Number(button.dataset.location)];
  if (canvas.dataset.effect !== 'true') return openLocation(ctx, product);
  button.classList.add('mapHit');
  const hit = button.querySelector('b').getAnimations().find(a=>a.animationName==='mapHit');
  if (!hit) return openLocation(ctx,product);
  ctx.pendingPin = hit;
  hit.finished.then(() => {
    if (!ctx.signal.aborted && button.isConnected) openLocation(ctx,product);
  }, () => {}).finally(() => { ctx.pendingPin = null; });
}
// Highlight the matching passage without putting catalog text into HTML.
function excerpt(value, query, limit=95) {
  const index = query ? value.toLowerCase().indexOf(query) : -1;
  const start = index > limit/2 ? index-32 : 0;
  const end = Math.max(start+limit,index+query.length+25);
  const text = index<0 ? esc(value.slice(start,end)) :
    esc(value.slice(start,index))+'<mark>'+esc(value.slice(index,index+query.length))+'</mark>'+
    esc(value.slice(index+query.length,end));
  return (start ? '…' : '')+text+(end<value.length ? '…' : '');
}
function locationsDialog(ctx) {
  const a = ctx.level;
  const entries = a.entries.map(({pin,product,section,area},i)=>{
    const name = pin.label || product.title;
    const fields = [pin.tags,section && area,product.subtitle,product.description,product.specs,product.title]
      .filter(v=>v && v!==name).map(v=>v.replace(/\s+/g,' ').trim());
    return {name, fields, search:[i+1,name,...fields].map(v=>String(v).toLowerCase())};
  });
  dialog('Locations', `<div class="mapSearch">
    <label class="field"><input aria-label="Search location, tag or description" placeholder="Search location, tag or description"
      type="search" inputmode="none" data-touch-keys autocomplete="off" maxlength="96"></label>
    <booth-scroll label="locations"><div class="mapChoices">
      ${entries.map((_,i)=>`<button class="mapChoice" type="button" data-location="${i}"><b>${i+1}</b><span></span></button>`).join('')}
      <p role="status" hidden>No matching locations</p>
    </div></booth-scroll></div>`, 'locationDialog');
  const holder = modal.querySelector('.mapSearch');
  holder.style.setProperty('--locations-height', (entries.length * 86 + 16) + 'px');
  const buttons = [...holder.querySelectorAll('[data-location]')];
  const input = holder.querySelector('input');
  input.oninput = () => {
    const q = input.value.toLowerCase().trim();
    buttons.forEach((b,i)=>{
      const {name,fields,search} = entries[i];
      b.hidden = !search.some(v=>v.includes(q));
      if (b.hidden) return;
      const line = fields.find(v=>v.toLowerCase().includes(q)) || fields[0];
      b.querySelector('span').innerHTML = excerpt(name,q) + (line ? `<small>${excerpt(line,q)}</small>` : '');
    });
    holder.querySelector('p').hidden = buttons.some(b=>!b.hidden);
    holder.querySelector('.scrollBox').scrollTop = 0;
    holder.querySelector('booth-scroll').update();
  };
  input.oninput();
  // Keep the keyboard in place until the selected row receives its click.
  holder.onmousedown = e => {
    if (e.target.closest('[data-location]')) e.preventDefault();
  };
  holder.onclick = e => {
    const row = e.target.closest('[data-location]');
    if (!row || ctx.signal.aborted) return;
    closeDialog();
    const {product,section} = a.entries[Number(row.dataset.location)];
    openLocation(ctx,product,section);
  };
}
function zoomMap(ctx, action, point) {
  const surface = ctx.node.querySelector('.mapSurface');
  const canvas = surface.querySelector('.mapCanvas');
  const before = canvas.getBoundingClientRect();
  const factor = Number(canvas.dataset.zoom || 1);
  const zoom = typeof action === 'number' ? action : action === 'fit' ? 1 : Math.max(1,Math.min(8, factor * (action === 'in' ? 2 : .5)));
  canvas.dataset.zoom = zoom;
  canvas.style.setProperty('--zoom',zoom);
  const after = canvas.getBoundingClientRect();
  // Follow the same point when zooming. Flex auto margins center a fitted image.
  const rect = surface.getBoundingClientRect();
  const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2;
  if (point) surface.scrollBy(after.left+after.width*point.x/100-cx,after.top+after.height*point.y/100-cy);
  else surface.scrollBy((cx - before.left) * zoom/factor - (cx - after.left),
                   (cy - before.top) * zoom/factor - (cy - after.top));
  ctx.node.querySelectorAll('[data-zoom].btn').forEach(b=>{
    b.disabled = b.dataset.zoom === 'in' ? zoom === 8 : zoom === 1;
  });
}
function markers(a) {
  const pins = a.pins.map((pin,i)=>({x:pin.x,y:pin.y,label:pin.label || a.locations[i].title,index:i,count:1}));
  return pins.concat(a.sections.map(s=>({x:s.x,y:s.y,label:s.title,section:s.id,count:s.entries.length})));
}
// Cluster by actual hit area on this display. Identical positions stay selectable
// in the list even when zoomed all the way in.
function drawMarkers(ctx,canvas) {
  const {width,height} = canvas.getBoundingClientRect();
  if (!width || !height) return;
  ctx.node.querySelector('.mapPopover')?.remove();
  const groups = [];
  for (const p of markers(ctx.level)) {
    const group = groups.find(g=>Math.abs(g.x-p.x)*width<4600 && Math.abs(g.y-p.y)*height<4600);
    if (group) { group.points.push(p); group.count += p.count; }
    else groups.push({ x:p.x,y:p.y,count:p.count,points:[p] });
  }
  ctx.clusters = groups;
  canvas.querySelector('.mapMarkers').innerHTML = groups.map((g,i)=>{
    const p = g.points[0], cluster = g.points.length>1;
    const attr = cluster ? `data-cluster="${i}" aria-expanded="false"` :
      p.section ? `data-section="${esc(p.section)}"` : `data-location="${p.index}"`;
    const label = cluster ? g.count+' locations' : p.label;
    const badge = cluster ? g.count : p.section ? g.count+icon('chevron-right',15) : p.index+1;
    return `<button type="button" class="locationPin ${cluster?'mapCluster':p.section?'mapSectionPin':''}"
      ${attr} style="left:${g.x}%;top:${g.y}%" aria-label="${esc(label)}"><b>${badge}</b>
      ${p.section && !cluster ? `<span>${esc(label)}</span>` : ''}</button>`;
  }).join('');
  for (const label of canvas.querySelectorAll('.mapSectionPin span')) {
    const r = label.getBoundingClientRect(), box = canvas.closest('.mapSurface').getBoundingClientRect();
    label.style.marginLeft = (Math.max(0,box.left-r.left+4)-Math.max(0,r.right-box.right+4))+'px';
  }
}
function showCluster(ctx, button) {
  ctx.lastCluster = button;
  const page = button.closest('.mapPage');
  const g = ctx.clusters[Number(button.dataset.cluster)];
  const pop = document.createElement('div');
  pop.className = 'mapPopover';
  const canZoom = Number(page.querySelector('.mapCanvas').dataset.zoom || 1)<8;
  pop.innerHTML = `<div><strong>${g.count} locations</strong>
      <button type="button" aria-label="Close" data-dismiss-cluster>${icon('x',20)}</button></div>
    <div class="clusterRows">${g.points.map((p,i)=>`<button type="button" data-point="${i}">${esc(p.label)}
      ${p.section ? ` (${p.count})` : ''}${icon('chevron-right',17)}</button>`).join('')}</div>
    ${canZoom ? `<button type="button" class="btn outline" data-enlarge>${icon('plus',17)}Zoom in</button>` : ''}`;
  page.append(pop);
  button.setAttribute('aria-expanded','true');
  const frame = page.getBoundingClientRect(), pin = button.getBoundingClientRect();
  const left = pin.right-frame.left+8;
  const top = pin.top-frame.top+pin.height/2-pop.offsetHeight/2;
  const edge = frame.width-pop.offsetWidth-6;
  pop.style.left = Math.max(6,left<=edge ? left : pin.left-frame.left>frame.width/2 ? pin.left-frame.left-pop.offsetWidth-8 : edge)+'px';
  pop.style.top = Math.max(6,Math.min(frame.height-pop.offsetHeight-6,top))+'px';
  pop.onclick = event=>{
    const target = event.target.closest('button');
    if (!target) return;
    pop.remove();
    button.setAttribute('aria-expanded','false');
    if (target.hasAttribute('data-enlarge')) return zoomMap(ctx,'in',g);
    const p = g.points[target.dataset.point];
    if (!p) return;
    if (p.section) changeLevel(ctx,p.section);
    else openLocation(ctx,ctx.level.locations[p.index]);
  };
}
function layout(ctx) {
  ctx.observer?.disconnect();
  ctx.pendingPin = null;

  const image = ctx.node.querySelector('.mapCanvas img');
  if (image) {
    const fit = () => {
      if (!image.naturalHeight || !image.isConnected) return;
      const canvas = image.parentElement;
      canvas.style.setProperty('--ratio', image.naturalWidth/image.naturalHeight);
      if (ctx.level.inherited) {
        const positions = markers(ctx.level);
        const bounds = k=>[Math.min(...positions.map(p=>p[k])),Math.max(...positions.map(p=>p[k]))];
        const [l,r]=bounds('x'), [t,b]=bounds('y');
        const scale = Math.min(8,Math.max(1,72/Math.max(r-l,b-t,1)));
        zoomMap(ctx,scale,{x:(l+r)/2,y:(t+b)/2});
      }
      ctx.observer = new ResizeObserver(()=>{ if (canvas.isConnected) drawMarkers(ctx,canvas); });
      ctx.observer.observe(canvas);
      drawMarkers(ctx,canvas);
    };
    if (image.complete) fit();
    else image.addEventListener('load',fit,{once:true,signal:ctx.signal});
    return;
  }
  const detail = ctx.node.querySelector('.productDetail');
  if (detail) attachPager(detail,detail.querySelector('.productPager'),ctx.level.products,
    ctx.params.id,'product',p=>openLocation(ctx,p));
}
hooks.onShow = ctx => {
  layout(ctx);
  // Touch panning is native. Mouse users can drag the zoomed image.
  ctx.on(ctx.node,'click', e=>{
    const pop = ctx.node.querySelector('.mapPopover');
    if (pop && !pop.contains(e.target)) {
      pop.remove();
      ctx.node.querySelector('[data-cluster][aria-expanded=true]')?.setAttribute('aria-expanded','false');
      if (e.target.closest('[data-cluster]') === ctx.lastCluster) return;
    }
    const cluster = e.target.closest('[data-cluster]');
    if (cluster) showCluster(ctx,cluster);
  });
  ctx.onClick('[data-section]', button=>changeLevel(ctx,button.dataset.section));
  ctx.onClick('[data-map-back]', ()=>changeLevel(ctx,ctx.level.parentId));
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
    const a = ctx.level;
    const product = a.products.find(p=>p.id===ctx.params.id);
    const item = product && relatedMedia(product,a.items).find(m=>m.id===ctx.params.item);
    if (item) view(item);
  }
};
hooks.update = layout;
