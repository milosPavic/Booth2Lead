'use strict';
function mapEditor(state, path = []) {
  state ??= { root: structuredClone(show.moduleContent?.map || {imageId:'',collectionId:'',pins:[]}), enabled:!!show.modules.map };
  const root = state.root;
  const draft = path.at(-1) || root;
  const parents = path.length ? [root,...path.slice(0,-1)] : [];
  const inherited = parents.findLast(p=>p.imageId)?.imageId || '';
  const count = m=>m.pins.length+(m.sections || []).reduce((n,c)=>n+count(c),0);
  const capacity = () => 250-count(root)+draft.pins.length;
  draft.sections ??= [];
  const tree = collectionTree(show.collections);
  const groups = visibleCollections(show.collections,true);
  const all = showCatalog({...show, modules:{...show.modules,map:true}, moduleContent:{map:draft}});
  const images = all.allItems.filter(m=>m.type==='image');
  const options = (items,id,label) => items.map(item=>
    `<option value="${esc(item.id)}" ${item.id===id?'selected':''}>${esc(label(item))}</option>`).join('');
  $('#panel').innerHTML = `<form id="mapForm" class="panel">
    ${moduleSwitch('enabled','Enable map',state.enabled)}
    <div class="mapPath">
      ${path.length ? `<button type="button" class="btn outline" data-section-back>${icon('chevron-left',18)}Back</button>` : ''}
      <strong>${[...parents,draft].map(m=>esc(m.title || 'Map')).join(' / ')}</strong>
      ${path.length<2 ? `<button type="button" class="btn outline" data-section-new>${icon('plus',18)}New section</button>` : ''}
    </div>
    <div id="mapBranches"></div>
    <div class="mapEditor">
      <div>
        <label class="field">${path.length?'Section':'Map'} name<input name="mapTitle" maxlength="32" placeholder="Map" value="${esc(draft.title || '')}"></label>
        <label class="field">Map image<select class="stationSelect" name="picture">
          <option value="">${path.length?'Zoom in on parent map':'Choose from Media'}</option>${options(images,draft.imageId,m=>m.title)}</select></label>
        <label class="field">Product collection<select class="stationSelect" name="collection">
          <option value="">All published products</option>
          ${options(groups.filter(g=>g.products.length),draft.collectionId,g=>tree.label(g.id)+(tree.path(g.id).some(p=>p.moduleOnly)?' · Modules only':''))}
        </select></label>
        <label class="field">Product or location<select class="stationSelect" name="location"></select></label>
        <label class="field">Pin name (optional)<input name="pinLabel" maxlength="64" placeholder="Use product name"></label>
        <label class="field">Search tags (optional)<input name="pinTags" maxlength="160" placeholder="Showroom, seating, west coast"></label>
        <div class="pinCoordinates">
          <label class="field">X (%)<input type="number" name="pinX" min="0" max="100" step="0.0001" required></label>
          <label class="field">Y (%)<input type="number" name="pinY" min="0" max="100" step="0.0001" required></label>
        </div>
        <p class="hint">Choose a product, then click the image to place or move a pin. X runs from left to right and Y from top to bottom. Both go from 0 to 100%. The center is 50, 50.</p>
        <button type="button" class="btn outline" data-add-pin>${icon('plus')}New pin</button>
        <div id="mapPins"></div>
      </div>
      <div class="mapWork">
        <div class="pinEffects">
          ${moduleSwitch('pulse','Pulsating dots',root.pulse)}
          ${moduleSwitch('clickEffect','Click effect',root.clickEffect)}
        </div>
        <div class="mapPreview"></div>
        <div class="mapCsv">
          <div class="mapCsvActions">
            <button type="button" class="btn primary" data-import-pins>${icon('upload',16)}Import CSV</button>
            <button type="button" class="btn outline" data-pin-template>Download template</button>
            <button type="button" class="btn outline" data-export-pins>Export pins</button>
            <input hidden name="pinCsv" type="file" accept=".csv,.tsv,text/csv">
          </div>
          <p class="hint">Use Product, Label, X, Y as headers. Product accepts a name, SKU or product ID. Label and Tags are optional. Up to 250 pins across all sections.<br><code>Linea Armchair, Chicago, 67.3, 35.9</code></p>
          <p role="alert" class="mapCsvError error"></p>
          <div class="mapReview" hidden>
            <p role="status"></p>
            <div class="mapCsvActions">
              <button type="button" class="btn primary" data-append></button>
              <button type="button" class="btn outline" data-replace>Replace all pins</button>
              <button type="button" class="btn outline" data-cancel-import>Cancel</button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="foot"><button class="btn primary" type="submit">Save changes</button></div>
  </form>`;
  const form = $('#mapForm');
  const { picture,collection,location,pinLabel,pinTags,mapTitle } = form.elements;
  const { pinX,pinY,pulse,clickEffect } = form.elements;
  const imageId = ()=>picture.value || inherited;
  const allowed = (p,m)=>!m.collectionId || groups.some(g=>g.id===m.collectionId && g.products.includes(p.id));
  const finishLevel = () => {
    if (!form.querySelector('.mapReview').hidden) return false;
    state.enabled = form.elements.enabled.checked;
    Object.assign(root,{pulse:pulse.checked,clickEffect:clickEffect.checked});
    Object.assign(draft,{title:mapTitle.value.trim(),imageId:picture.value,collectionId:collection.value});
    return true;
  };
  let selected = -1, moving = null;
  const selectPin = (index) => {
    selected = index; moving = null;
    const pin = draft.pins[index];
    location.value = pin?.productId || '';
    pinLabel.value = pin?.label || '';
    pinTags.value = pin?.tags || '';
    pinX.disabled = pinY.disabled = !pin;
    pinX.value = pin?.x ?? '';
    pinY.value = pin?.y ?? '';
  };
  const preview = form.querySelector('.mapPreview');
  const brand = brandFor(show);
  preview.style.setProperty('--button',brand.button);
  preview.style.setProperty('--buttonInk',onColor(brand.button));
  const list = form.querySelector('#mapPins');
  const products = () => {
    const group=groups.find(g=>g.id===collection.value);
    return all.allProducts.filter(p=>parents.every(m=>allowed(p,m)) && (!group || group.products.includes(p.id)));
  };
  const choices = () => {
    location.innerHTML = '<option value="">Choose a product</option>'+options(products(),location.value,p=>p.title);
  };
  const resetCsv = mapCsvControls(form,products,draft,pins=>{
    draft.pins = pins;
    selectPin(-1);
    redraw();
  },imageId,capacity);
  function redraw(hit = false) {
    resetCsv();
    const names = new Map(products().map(p=>[p.id,p.title]));
    const image = images.find(m=>m.id===imageId());
    form.querySelector('#mapBranches').innerHTML = draft.sections.map((s,i)=>`<div>
      <button type="button" class="btn outline" data-edit-section="${i}">${icon('layers',17)}${esc(s.title)} (${count(s)})</button>
      <button type="button" class="btn outline" data-move-section="${i}" aria-pressed="${moving===s}">${moving===s?'Click map':'Move'}</button>
      <button type="button" class="btn outline" data-remove-section="${i}" aria-label="Remove ${esc(s.title)}">${icon('x',16)}</button>
    </div>`).join('');
    preview.innerHTML = image ? `<div class="mapCanvas" data-pulse="${pulse.checked}"><img draggable="false" alt="${esc(image.title)}" src="${esc(image.src)}">
      ${draft.pins.map((pin,i)=>`<button type="button" class="locationPin${hit && selected===i && clickEffect.checked ? ' mapHit' : ''}" aria-label="Select pin ${i+1}" aria-pressed="${selected===i}" data-select-pin="${i}" style="left:${pin.x}%;top:${pin.y}%"><b>${i+1}</b></button>`).join('')}
      ${draft.sections.map((s,i)=>`<button type="button" class="locationPin mapSectionPin" data-edit-section="${i}" aria-label="${esc(s.title)}" style="left:${s.x}%;top:${s.y}%"><b>${count(s)}${icon('chevron-right',15)}</b><span>${esc(s.title)}</span></button>`).join('')}</div>` :
      '<p class="hint">Choose a published image or add a map to your media library.</p>';
    list.innerHTML = draft.pins.map((pin,i)=>`<div><button type="button" data-select-pin="${i}" class="btn outline" aria-pressed="${selected===i}">${i+1}. ${esc((pin.label ? pin.label+' · ' : '') + (names.get(pin.productId) || 'Unavailable · remove pin'))}</button>
      <button type="button" class="btn outline" data-clear-pin="${i}" aria-label="Remove pin ${i+1}">${icon('x')}</button></div>`).join('');
  }
  choices();
  selectPin(-1);
  redraw();
  pulse.onchange = () => redraw();
  clickEffect.onchange = () => redraw(true);
  for (const input of [pinX,pinY]) input.oninput = () => {
    if (selected < 0 || !pinX.validity.valid || !pinY.validity.valid) return;
    Object.assign(draft.pins[selected],{x:pinX.valueAsNumber,y:pinY.valueAsNumber});
    redraw();
  };
  location.onchange = () => {
    // Picking a different product starts another pin. Re-select a pin to move it.
    if (selected !== -1) {
      const productId = location.value;
      selectPin(-1);
      location.value = productId;
    }
    redraw();
  };
  pinLabel.oninput = () => {
    if (selected < 0) return;
    draft.pins[selected].label = pinLabel.value.trim();
    redraw();
  };
  pinTags.oninput = () => {
    if (selected >= 0) draft.pins[selected].tags = pinTags.value.trim();
  };
  function newSection() {
    if (!imageId()) return notify('Choose a map image first.');
    const matching = groups.filter(g=>products().some(p=>g.products.includes(p.id)));
    dialog('New section', `<form id="newSectionForm" class="pad">
      <label class="field">Section name<input name="sectionTitle" maxlength="32" placeholder="California" required></label>
      <label class="field">Product collection<select name="group" class="stationSelect">
        <option value="">Choose locations manually</option>${options(matching,'',g=>tree.label(g.id))}</select></label>
      <label class="tick" hidden><input name="transfer" type="checkbox" checked><span></span></label>
      <p class="hint">A section can zoom in on this map or use its own image. Use Move to position it on the parent map.</p>
      ${footer('Create section')}</form>`);
    const f = $('#newSectionForm');
    const matchingPins = ()=>draft.pins.filter(pin=>matching.find(g=>g.id===f.elements.group.value)?.products.includes(pin.productId));
    f.elements.group.onchange = ()=>{
      const n = matchingPins().length;
      const label = f.elements.transfer.closest('label');
      label.hidden = !n;
      label.querySelector('span').textContent = `Move ${n} matching pins into this section`;
    };
    f.onsubmit = submit(async ()=>{
      const title = f.elements.sectionTitle.value.trim();
      if (!title) throw Error('Enter a section name.');
      const pins = f.elements.transfer.checked ? matchingPins() : [];
      const average = k=>pins.length ? Number((pins.reduce((a,p)=>a+p[k],0)/pins.length).toFixed(4)) : 50;
      const section = {id:crypto.randomUUID(),title,imageId:'',collectionId:f.elements.group.value,pins,x:average('x'),y:average('y')};
      draft.pins = draft.pins.filter(p=>!pins.includes(p));
      draft.sections.push(section);
      closeDialog();
      mapEditor(state,[...path,section]);
    });
  }
  picture.onchange = () => redraw();
  collection.onchange = () => { selectPin(-1); choices(); redraw(); };
  form.onclick = e => {
    const action = e.target.closest('[data-section-new],[data-section-back],[data-edit-section],[data-move-section],[data-remove-section]');
    if (action) {
      if (!finishLevel()) return notify('Apply or cancel the CSV import first.');
      const d = action.dataset;
      if ('sectionBack' in d) return mapEditor(state,path.slice(0,-1));
      if ('sectionNew' in d) return newSection();
      if ('editSection' in d) return mapEditor(state,[...path,draft.sections[d.editSection]]);
      if ('moveSection' in d) {
        const target = draft.sections[d.moveSection], cancel = moving===target;
        selectPin(-1);
        if (!cancel) moving=target;
        return redraw();
      }
      const section = draft.sections[d.removeSection];
      dialog('Remove section?',`<form id="removeSectionForm" class="pad"><p>Remove ${esc(section.title)} and ${count(section)} pins from this map? The products will stay in your library.</p>${footer('Remove section')}</form>`);
      $('#removeSectionForm').onsubmit = submit(async ()=>{
        draft.sections.splice(Number(d.removeSection),1);
        moving=null; closeDialog(); redraw();
      });
      return;
    }
    const pick = e.target.closest('[data-select-pin]');
    const remove = e.target.closest('[data-clear-pin]');
    if (pick) selectPin(Number(pick.dataset.selectPin));
    else if (e.target.closest('[data-add-pin]')) { selectPin(-1); location.focus(); }
    else if (remove) { draft.pins.splice(Number(remove.dataset.clearPin),1); selectPin(-1); }
    else if (e.target.matches('.mapCanvas img')) {
      if (!location.value && !moving) return notify('Choose a product first.');
      const rect = e.target.getBoundingClientRect();
      const percent = n=>Math.max(0,Math.min(100,Number((100*n).toFixed(4))));
      const productId = location.value;
      const pin = {productId, x:percent((e.clientX-rect.left)/rect.width),y:percent((e.clientY-rect.top)/rect.height)};
      if (moving) {
        Object.assign(moving,{x:pin.x,y:pin.y});
        moving=null; return redraw();
      }
      pin.label = pinLabel.value.trim();
      pin.tags = pinTags.value.trim();
      if (selected >= 0) draft.pins[selected] = pin;
      else {
        if (count(root) >= 250) return notify('This map has reached 250 pins.');
        selected = draft.pins.push(pin) - 1;
      }
      selectPin(selected);
    } else return;
    redraw(!remove);
  };
  form.onsubmit = submit(async () => {
    if (!finishLevel()) throw Error('Apply or cancel the CSV import first.');
    const {enabled} = state;
    const check = (m,available) => {
      if (m!==root && (!m.title || !count(m))) throw Error('Name each section and add at least one location.');
      if (m.imageId && !images.some(i=>i.id===m.imageId)) throw Error('Choose an available image for '+m.title+'.');
      const valid = available.filter(p=>allowed(p,m));
      if (m.pins.some(pin=>!valid.some(p=>p.id===pin.productId)))
        throw Error('Check the collection and unavailable locations in '+(m.title || 'Map')+'.');
      for (const child of m.sections || []) check(child,valid);
    };
    if (enabled && (!root.imageId || !count(root))) throw Error('Choose an image and add a pin.');
    const moduleContent={...show.moduleContent};
    if (root.imageId && count(root)) {
      if (enabled) check(root,all.allProducts);
      moduleContent.map=root;
    } else delete moduleContent.map;
    await save({...show,modules:{...show.modules,map:enabled},moduleContent},'Map saved');
  });
}

// Coordinates are percentages of the image, independent of the editor viewport.
function mapCsvPins(text, products) {
  const { headings, rows } = Imports.parse(text);
  if (rows.length > 250) throw Error('A map supports up to 250 pins.');
  const normalize = s => (s || '').trim().normalize('NFC').toLowerCase();
  const cols = headings.map(h => normalize(h).replace(/[\s_%\-]/g,''));
  const column = (...names) => {
    const found = cols.flatMap((c,i) => names.includes(c) ? [i] : []);
    if (found.length > 1) throw Error('Duplicate column for ' + names[0] + '.');
    return found[0] ?? -1;
  };
  const tags = column('tags','tag','keywords');
  const x = column('x'), y = column('y'), label = column('label','pinname','location','name');
  const id = column('productid','id'), sku = column('sku'), product = column('product','productname','title');
  if (x < 0 || y < 0 || Math.max(id,sku,product) < 0)
    throw Error('Include Product, X and Y. You can also use SKU or Product ID.');
  const lookup = new Map();
  for (const p of products) {
    for (const key of [p.id,p.importKey,p.title].map(normalize).filter(Boolean)) {
      if (!lookup.has(key)) lookup.set(key,new Set());
      lookup.get(key).add(p);
    }
  }
  const pins = rows.map((row,i) => {
    const bad = message => { throw Error(`Row ${i+2} · ${message}`); };
    const coord = k => {
      const raw = (row[k] || '').replace(/%$/,'').trim().replace(',','.');
      if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw) || Number(raw) > 100)
        bad(`${headings[k]} must be between 0 and 100%.`);
      return Number(Number(raw).toFixed(4));
    };
    const ref = row[id] || row[sku] || row[product];
    if (!ref) bad('Choose a product.');
    const matches = row[id] ? products.filter(p=>p.id === ref)
      : row[sku] ? products.filter(p=>normalize(p.importKey) === normalize(ref))
      : [...(lookup.get(normalize(ref)) || [])];
    if (!matches.length) bad(`“${ref}” is not in the selected products.`);
    if (matches.length > 1) bad(`“${ref}” matches more than one product. Use Product ID.`);
    const name = (row[label] || '').replace(/^'(?=[=+@-])/,'');
    if (name.length > 64 || /[\x00-\x1f]/.test(name)) bad('Use a single line of up to 64 characters for Label.');
    const keywords = (row[tags] || '').replace(/^'(?=[=+@-])/,'');
    if (keywords.length>160 || /[\x00-\x1f]/.test(keywords)) bad('Use a single line of up to 160 characters for Tags.');
    return { productId:matches[0].id, label:name, ...(keywords && {tags:keywords}), x:coord(x), y:coord(y) };
  });
  return pins;
}

function mapCsvControls(form, products, draft, apply, imageId, limit) {
  const file = form.elements.pinCsv;
  const error = form.querySelector('.mapCsvError');
  const review = form.querySelector('.mapReview');
  const add = review.querySelector('[data-append]');
  const replace = review.querySelector('[data-replace]');
  const template = form.querySelector('[data-pin-template]');
  const output = form.querySelector('[data-export-pins]');
  let revision = 0;
  const cancel = () => {
    revision++;
    review.hidden = true;
    file.value = '';
    error.textContent = '';
  };
  template.onclick = () => {
    const available = products();
    const sample = available.slice(0,3);
    downloadRows([['Product','Label','X','Y','Tags'], ...sample.map((p,i) => {
      const duplicate = available.some(q=>q.id!==p.id && q.title.trim().toLowerCase()===p.title.trim().toLowerCase());
      return [duplicate || /^[=+@-]/.test(p.title.trim()) ? p.id : p.title,'Location '+(i+1),20+i*30,30+i*15,''];
    })], 'Booth2Lead-map-template.csv');
  };
  output.onclick = () => {
    const names = new Map(products().map(p=>[p.id,p.title]));
    downloadRows([['Product ID','Product','Label','X','Y','Tags'],...draft.pins.map(p =>
      [p.productId,names.get(p.productId),p.label,p.x,p.y,p.tags || ''])],show.slug+'-pins.csv');
  };
  form.querySelector('[data-import-pins]').onclick = () => file.click();
  review.querySelector('[data-cancel-import]').onclick = cancel;
  file.onchange = async () => {
    const source = file.files[0];
    cancel();
    if (!source) return;
    const current = revision;
    try {
      if (source.size > 1024 * 1024) throw Error('Choose a CSV file under 1 MB.');
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await source.arrayBuffer());
      if (current !== revision) return;
      const rows = mapCsvPins(text,products());
      if (!form.isConnected) return;
      const key = p => JSON.stringify([p.productId,p.label || '',p.x,p.y,p.tags || '']);
      const unique = [...new Map(rows.map(p=>[key(p),p])).values()];
      if (unique.length>limit()) throw Error('This would exceed 250 pins across all sections.');
      const existing = new Set(draft.pins.map(key));
      const extras = unique.filter(p=>!existing.has(key(p)));
      const capacity = limit() - draft.pins.length;
      review.querySelector('p').textContent = `${unique.length} unique pins in CSV · ${draft.pins.length} on map. ${extras.length > capacity ? 'Adding these would exceed 250 pins.' : 'Review the map before saving.'}`;
      add.textContent = `Add ${extras.length} new`;
      add.disabled = !extras.length || extras.length > capacity;
      replace.hidden = !draft.pins.length;
      add.onclick = () => apply([...draft.pins,...extras]);
      replace.onclick = () => apply(unique);
      review.hidden = false;
    } catch (e) {
      if (current !== revision) return;
      error.textContent = e instanceof TypeError ? 'Choose a UTF-8 CSV file.' : e.message;
    }
  };
  return () => {
    cancel();
    output.disabled = !draft.pins.length;
    template.disabled = !products().length;
    form.querySelector('[data-import-pins]').disabled = !imageId() || template.disabled;
  };
}
