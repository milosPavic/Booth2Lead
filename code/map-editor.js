'use strict';
function mapEditor() {
  const original = show.moduleContent?.map;
  const draft = original ? structuredClone(original) : {imageId:'',collectionId:'',pins:[]};
  const tree = collectionTree(show.collections);
  const groups = visibleCollections(show.collections,true);
  const all = showCatalog({...show, modules:{...show.modules,map:true}, moduleContent:{map:draft}});
  const images = all.allItems.filter(m=>m.type==='image');
  const options = (items,id,label) => items.map(item=>
    `<option value="${esc(item.id)}" ${item.id===id?'selected':''}>${esc(label(item))}</option>`).join('');
  $('#panel').innerHTML = `<form id="mapForm" class="panel">
    ${moduleSwitch('enabled','Enable map',!!show.modules.map)}
    <div class="mapEditor">
      <div>
        <label class="field">Map name<input name="mapTitle" maxlength="32" placeholder="Map" value="${esc(draft.title || '')}"></label>
        <label class="field">Map image<select class="stationSelect" name="picture">
          <option value="">Choose from Media</option>${options(images,draft.imageId,m=>m.title)}</select></label>
        <label class="field">Product collection<select class="stationSelect" name="collection">
          <option value="">All published products</option>
          ${options(groups.filter(g=>g.products.length),draft.collectionId,g=>tree.label(g.id)+(tree.path(g.id).some(p=>p.moduleOnly)?' · Modules only':''))}
        </select></label>
        <label class="field">Product or location<select class="stationSelect" name="location"></select></label>
        <label class="field">Pin name (optional)<input name="pinLabel" maxlength="64" placeholder="Use product name"></label>
        <p class="hint">Choose a product, then click the image to place or move its pin. Any photo, city map or floor plan works.</p>
        <button type="button" class="btn outline" data-add-pin>${icon('plus')}New pin</button>
        <div id="mapPins"></div>
      </div>
      <div class="mapPreview"></div>
    </div>
    <div class="foot"><button class="btn primary" type="submit">Save changes</button></div>
  </form>`;
  const form = $('#mapForm');
  const { picture,collection,location,pinLabel,mapTitle } = form.elements;
  let selected = -1;
  const selectPin = (index) => {
    selected = index;
    const pin = draft.pins[index];
    location.value = pin?.productId || '';
    pinLabel.value = pin?.label || '';
  };
  const preview = form.querySelector('.mapPreview');
  const list = form.querySelector('#mapPins');
  const products = () => {
    const group=groups.find(g=>g.id===collection.value);
    return all.allProducts.filter(p=>!group || group.products.includes(p.id));
  };
  const choices = () => {
    location.innerHTML = '<option value="">Choose a product</option>'+options(products(),location.value,p=>p.title);
  };
  function redraw() {
    const names = new Map(products().map(p=>[p.id,p.title]));
    const image = images.find(m=>m.id===picture.value);
    preview.innerHTML = image ? `<div class="mapCanvas"><img draggable="false" alt="${esc(image.title)}" src="${esc(image.src)}">
      ${draft.pins.map((pin,i)=>`<button type="button" class="locationPin" aria-label="Select pin ${i+1}" aria-pressed="${selected===i}" data-select-pin="${i}" style="left:${pin.x}%;top:${pin.y}%"><b>${i+1}</b></button>`).join('')}</div>` :
      '<p class="hint">Choose a published image or add a map to your media library.</p>';
    list.innerHTML = draft.pins.map((pin,i)=>`<div><button type="button" data-select-pin="${i}" class="btn outline" aria-pressed="${selected===i}">${i+1}. ${esc((pin.label ? pin.label+' · ' : '') + (names.get(pin.productId) || 'Unavailable · remove pin'))}</button>
      <button type="button" class="btn outline" data-clear-pin="${i}" aria-label="Remove pin ${i+1}">${icon('x')}</button></div>`).join('');
  }
  choices();
  redraw();
  location.onchange = () => {
    // Picking a different product starts another pin. Re-select a pin to move it.
    if (selected !== -1) {
      selected = -1;
      pinLabel.value = '';
    }
    redraw();
  };
  pinLabel.oninput = () => {
    if (selected < 0) return;
    draft.pins[selected].label = pinLabel.value.trim();
    redraw();
  };
  picture.onchange = redraw;
  collection.onchange = () => { selectPin(-1); choices(); redraw(); };
  form.onclick = e => {
    const pick = e.target.closest('[data-select-pin]');
    const remove = e.target.closest('[data-clear-pin]');
    if (pick) selectPin(Number(pick.dataset.selectPin));
    else if (e.target.closest('[data-add-pin]')) { selectPin(-1); location.focus(); }
    else if (remove) { draft.pins.splice(Number(remove.dataset.clearPin),1); selectPin(-1); }
    else if (e.target.matches('.mapCanvas img')) {
      if (!location.value) return notify('Choose a product first.');
      const rect = e.target.getBoundingClientRect();
      const percent = n=>Math.max(0,Math.min(100,Number((100*n).toFixed(4))));
      const productId = location.value;
      const pin = {productId, x:percent((e.clientX-rect.left)/rect.width),y:percent((e.clientY-rect.top)/rect.height)};
      pin.label = pinLabel.value.trim();
      if (selected >= 0) draft.pins[selected] = pin;
      else {
        if (draft.pins.length >= 250) return notify('This map has reached 250 pins.');
        selected = draft.pins.push(pin) - 1;
      }
    } else return;
    redraw();
  };
  form.onsubmit = submit(async () => {
    const enabled=form.elements.enabled.checked;
    draft.title=mapTitle.value.trim();
    draft.imageId=picture.value;
    draft.collectionId=collection.value;
    if (enabled && (!draft.imageId || !draft.pins.length)) throw Error('Choose an image and add a pin.');
    if (enabled && draft.pins.some(pin=>!products().some(p=>p.id===pin.productId)))
      throw Error('Remove unavailable pins or select their collection.');
    const moduleContent={...show.moduleContent};
    if (draft.imageId && draft.pins.length) moduleContent.map=draft;
    else delete moduleContent.map;
    await save({...show,modules:{...show.modules,map:enabled},moduleContent},'Map saved');
  });
}
