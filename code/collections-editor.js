'use strict';
function collectionMembership(id, field = 'items') {
  const tree = collectionTree(show.collections);
  return `<fieldset class="member"><legend>Collections</legend><div class="chips">${tree.ordered
    .map((c) => `<label><input type="checkbox" name="member" value="${c.id}" ${c[field]?.includes(id) ? 'checked' : ''}><span>${esc(tree.label(c.id))}</span></label>`).join('')}</div></fieldset>`;
}
function membership(m) {
  if (!show.collections.length)
    return `<p class="hint">Create a collection in Collections to group your media.</p>`;
  return collectionMembership(m?.id);
}
function collectionForm(existing, parentId = '') {
  const tree = collectionTree(show.collections);
  const g = existing || {
    parentId,
    title: '',
    description: '',
    id: crypto.randomUUID(),
    visible: true,
    items: [],
    icon: '',
    cover: '',
  };
  const coverType = g.cover ? 'image' : g.icon ? 'icon' : 'auto';
  dialog(
    existing ? 'Edit collection' : parentId ? 'New subcollection' : 'New collection',
    `<form id="collectionForm">
 <div class="groupEditor"><div>
 <label class="field">Parent collection<select name="parentId"><option value="">Top level</option>
 ${tree.parents(g.id).map((c) => `<option value="${c.id}" ${g.parentId === c.id ? 'selected' : ''}>${esc(tree.label(c.id))}</option>`).join('')}</select></label>
 ${fields('collection', g)}
 <div class="field">Cover<select name="coverMode" aria-label="Cover">
 <option value="auto">First available image</option><option value="image">Upload a cover image</option><option value="icon">Choose an icon</option></select></div>
<div id="iconOptions"></div>
 <div id="coverFile">${g.cover ? `<img src="${esc(g.cover)}" alt="Current cover">` : ''}<input type="file" name="photo" aria-label="Cover image" accept="image/jpeg,image/png,image/webp"></div>
 </div></div><p class="error" role="alert"></p>${footer(existing ? 'Save collection' : 'Create collection')}</form>`,
    'groupDialog',
  );
  const f = $('#collectionForm'),
    a = f.elements;
  const openIcons = iconPicker(f, g.icon || 'layers');
  a.coverMode.value = coverType;
  function sync() {
    $('#iconOptions').hidden = a.coverMode.value !== 'icon';
    if (!$('#iconOptions').hidden) openIcons();
    $('#coverFile').hidden = a.coverMode.value !== 'image';
  }
  f.oninput = sync;
  f.onchange = sync;
  sync();
  f.onsubmit = submit(async (form) => {
    const data = { ...readFields('collection', form), parentId: a.parentId.value };
    if (!data.title) throw Error('Enter a name for this collection.');
    if (
      show.collections.some((c) => c.id !== g.id && (c.parentId || '') === data.parentId && c.title.trim().toLowerCase() === data.title.toLowerCase())
    )
      throw Error('That name is already used at this level.');
    let cover = '';
    if (a.coverMode.value === 'image') {
      cover = g.cover;
      const photo = a.photo.files[0];
      if (photo) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 10485760)
          throw Error('Choose a JPG, PNG or WebP under 10 MB.');
        const data = new FormData();
        data.append('media', photo);
        const upload = await post('upload', data);
        if (upload.type !== 'image') throw Error('Select an image.');
        cover = upload.src;
      }
      if (!cover) throw Error('Choose an image for the cover.');
    }
    const updated = {
      ...g,
      ...data,
      products: g.products || [],
      cover,
      icon: a.coverMode.value === 'icon' ? a.symbol.value : '',
    };
    const collections = existing
      ? show.collections.map((c) => (c.id === g.id ? updated : c))
      : [...show.collections, updated];
    const saved = await post('save', { ...show, collections });
    selectedCollection = updated.id;
    if (!existing) resetCollectionFilter();
    applySavedShow(saved, existing ? 'Collection updated' : 'Collection created');
  });
}
async function changeGroup(act, id) {
  const groups = show.collections.slice(),
    i = groups.findIndex((g) => g.id === id),
    g = groups[i];
  if (!g) return;
  if (['groupRemove', 'groupDelete'].includes(act) && groups.some((c) => c.parentId === id)) {
    dialog('This collection has subcollections', `<div class="pad"><p>Move the subcollections to another parent before deleting “${esc(g.title)}”.</p><div class="foot">${btn('close', 'Cancel', '', 'outline') + btn('groupOpen:' + id, 'View collection', 'layers', 'primary')}</div></div>`);
    return;
  }
  if (act === 'groupRemove') {
    dialog(
      'Delete collection?',
      `<div class="pad"><p>Delete “${esc(g.title)}”? The files will stay in your library. Products stay in the catalog. In All media mode, unassigned items are available on every kiosk.</p><div class="foot">${btn('close', 'Cancel', '', 'outline') + btn('groupDelete:' + id, 'Delete collection', 'trash-2', 'dark')}</div></div>`,
    );
    return;
  }
  if (act === 'groupDelete') {
    groups.splice(i, 1);
    selectedCollection = g.parentId || groups.find((row) => !row.parentId)?.id || '';
  }
  if (act === 'groupVisibility') groups[i] = { ...g, visible: !g.visible };
  if (act === 'groupUp' || act === 'groupDown') {
    const siblings = groups.filter((c) => (c.parentId || '') === (g.parentId || ''));
    const j = groups.indexOf(siblings[siblings.indexOf(g) + (act === 'groupUp' ? -1 : 1)]);
    if (!groups[j]) return;
    [groups[i], groups[j]] = [groups[j], groups[i]];
  }
  await save(
    { ...show, collections: groups, home: groups.length ? show.home : 'media' },
    act === 'groupDelete' ? 'Collection deleted' : 'Collections updated',
  );
}


// The left pane selects a branch. The right pane edits its direct links only.
let collectionWrite = null, pendingCollections = null;
const collapsedCollections = new Set();
const libraryFilter = { field: 'items', term: '', type: '', selected: false };
function resetCollectionFilter() {
  Object.assign(libraryFilter, { term: '', type: '', selected: false });
}
function resetCollectionPanel() {
  collapsedCollections.clear();
  resetCollectionFilter();
  libraryFilter.field = 'items';
}
function openCollection(id) {
  if (!groupOf(id)) return;
  selectedCollection = id;
  libraryFilter.selected = false;
  syncEditorUrl();
  renderCollections();
}
function collectionRows(tree) {
  const selected = groupOf(selectedCollection);
  const siblings = tree.below(selected.parentId || '');
  const index = siblings.indexOf(selected);
  const list = $('#collectionList');
  const scroll = list.scrollTop;
  list.innerHTML = tree.ordered.map((g) => {
    const path = tree.path(g.id);
    if (path.slice(0, -1).some((c) => collapsedCollections.has(c.id))) return '';
    const count = tree.below(g.id).length;
    const expanded = !collapsedCollections.has(g.id);
    const cover = collectionCover({ ...g, ...collectionContents(tree.branch(g.id)) });
    const label = esc(tree.label(g.id));
    const active = selectedCollection === g.id;
    return `<div data-row="${g.id}" class="treeRow ${active ? 'currentRow' : ''}" style="--level:${path.length - 1}">
      ${count ? `<button type="button" class="treeArrow" data-fold="${g.id}" aria-label="${expanded ? 'Collapse' : 'Expand'} ${esc(g.title)}" aria-expanded="${expanded}">${icon(expanded ? 'chevron-down' : 'chevron-right',16)}</button>` : '<span class="treeIndent"></span>'}
      <button type="button" class="treePick" data-node="${g.id}" title="${label}" aria-current="${active}">
        <span class="treeImage">${cover}</span><span class="treeName">${esc(g.title)}</span>
        ${!tree.visible(g.id) ? icon('eye-off',15) : ''}
        <small>${g.items.length + (g.products?.length || 0)}</small>
        <span class="branchGrip" aria-hidden="true" title="Drag to move this collection"></span>
      </button></div>`;
  }).join('');
  list.scrollTop = scroll;
  $('#treeOrder').innerHTML = ['Up','Down'].map((dir, i) => {
    const label = i ? 'Move down' : 'Move up';
    return btn('group' + dir + ':' + selected.id, '', i ? 'arrow-down' : 'arrow-up', 'ib',
      `aria-label="${label}" title="${label}" ${index === (i ? siblings.length - 1 : 0) ? 'disabled' : ''}`);
  }).join('');
}
function renderCollections() {
  const g = groupOf(selectedCollection);
  const panel = $('#panel');
  if (!g) {
    panel.innerHTML = empty('layers', 'Create your first collection',
      'Choose a name, then select media and products from your library.',
      btn('groupAdd', 'New collection', 'plus', 'primary'));
    return;
  }
  const tree = collectionTree(pendingCollections || show.collections);
  const path = tree.path(g.id);
  for (const parent of path.slice(0, -1)) collapsedCollections.delete(parent.id);
  const oldScroll = $('#collectionList')?.scrollTop || 0;
  const parentNames = path.slice(0,-1).map((c) => esc(c.title)).join(' › ');
  const home = show.home === 'collections';
  const media = libraryFilter.field === 'items';
  panel.innerHTML = `<div class="collectionPanes">
    <section class="branchPane" aria-label="Collection tree">
      <div class="branchHeader"><strong>Collections</strong><div id="treeOrder"></div></div>
      <div id="collectionList"></div>
      <div class="branchTip">Drag onto a collection to nest it, or between rows to reorder.</div>
      <label class="branchHome">Media on kiosk
        <select class="stationSelect" id="collectionHome">
          <option value="collections" ${home ? 'selected' : ''}>In visible collections only</option>
          <option value="media" ${home ? '' : 'selected'}>Include unassigned media</option>
        </select>
      </label>
    </section>
    <section class="assignPane" aria-label="Collection contents">
      <div class="assignHeader">
        <div class="assignName">
          ${parentNames ? `<small>${parentNames}</small>` : ''}
          <h2>${esc(g.title)}</h2>
          ${tree.visible(g.id) && tree.path(g.id).some(row => row.moduleOnly) ? '<small>Modules only</small>' : ''}
          ${tree.visible(g.id) ? '' : `<small>${g.visible ? 'Parent hidden on kiosk' : 'Hidden on kiosk'}</small>`}
        </div>
        <div class="assignTools">
          ${path.length < collectionDepth ? btn('groupAdd:' + g.id, 'Subcollection', 'plus', 'outline', 'aria-label="Add subcollection"') : ''}
          ${ib('groupEdit:' + g.id,'pencil','Edit collection')}
          ${ib('groupVisibility:' + g.id,g.visible ? 'eye' : 'eye-off',g.visible ? 'Hide on kiosk' : 'Show on kiosk')}
          ${ib('groupRemove:' + g.id,'trash-2','Delete collection')}
        </div>
      </div>
      <div class="assignBar">
        <div class="seg" id="collectionTabs">
          <button type="button" class="btn" data-field="items" aria-pressed="${media}">Media <span></span></button>
          <button type="button" class="btn" data-field="products" aria-pressed="${!media}">Products <span></span></button>
        </div>
        <label class="search">${icon('search',17)}<input type="search" aria-label="Search library" placeholder="Search ${media ? 'media' : 'products'}" value="${esc(libraryFilter.term)}"></label>
        ${media ? `<select id="assignType" class="stationSelect" aria-label="Media type"><option value="">All types</option><option value="image">Images</option><option value="video">Videos</option><option value="pdf">PDFs</option></select>` : ''}
      </div>
      <div class="assignStatus"><label class="tick"><input type="checkbox" id="assignedOnly" ${libraryFilter.selected ? 'checked' : ''}>Selected only</label><small id="assignSave" role="status"></small></div>
      <div id="assignGrid"></div>
    </section>
  </div>`;
  collectionRows(tree);
  const list = $('#collectionList');
  list.scrollTop = oldScroll;
  const active = list.querySelector('.currentRow');
  if (active && (active.offsetTop < list.scrollTop || active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight))
    list.scrollTop = active.offsetTop - list.clientHeight / 2;
  bindCollectionDrag(list);
  list.onclick = (e) => {
    const button = e.target.closest('button');
    if (!button || list.hasAttribute('data-dragging')) return;
    const id = button.dataset.fold;
    if (!id) return openCollection(button.dataset.node);
    if (collapsedCollections.has(id)) collapsedCollections.delete(id);
    else {
      collapsedCollections.add(id);
      if (path.some((c) => c.id === id) && g.id !== id) return openCollection(id);
    }
    collectionRows(collectionTree(pendingCollections || show.collections));
  };
  $('#collectionHome').onchange = async (e) => {
    const mode = e.target.value;
    e.target.disabled = true;
    try {
      if (collectionWrite) await collectionWrite;
      await save({ ...show, home: mode }, 'Media availability updated');
    } catch (err) {
      e.target.disabled = false;
      e.target.value = show.home;
      notify(err.message);
    }
  };
  $('#collectionTabs').onclick = (e) => {
    const field = e.target.closest('button')?.dataset.field;
    if (!field || field === libraryFilter.field) return;
    resetCollectionFilter();
    libraryFilter.field = field;
    renderCollections();
  };
  $('.assignBar input').oninput = (e) => {
    libraryFilter.term = e.target.value;
    paintAssignments();
  };
  if (media) {
    $('#assignType').value = libraryFilter.type;
    $('#assignType').onchange = (e) => {
      libraryFilter.type = e.target.value;
      paintAssignments();
    };
  }
  $('#assignedOnly').onchange = (e) => {
    libraryFilter.selected = e.target.checked;
    paintAssignments();
  };
  $('#assignGrid').onclick = (e) => {
    const target = e.target.closest('[data-assign]');
    if (target) toggleAssignment(target);
  };
  paintAssignments();
}
function assignmentCounts(g) {
  $('#collectionTabs [data-field="items"] span').textContent = g.items.length;
  $('#collectionTabs [data-field="products"] span').textContent = g.products?.length || 0;
  $('#assignSave').textContent = pendingCollections ? 'Saving…' : 'Changes saved automatically';
}
function paintAssignments(preserve = false) {
  const grid = $('#assignGrid');
  const g = (pendingCollections || show.collections).find((row) => row.id === selectedCollection);
  if (!grid || !g) return;
  assignmentCounts(g);
  const { field, term, type, selected } = libraryFilter;
  const media = field === 'items';
  const members = new Set(g[field]);
  const query = term.trim().toLowerCase();
  const rows = (media ? show.media : show.products).filter((row) =>
    (!type || row.type === type) && (!selected || members.has(row.id)) &&
    (!query || [row.title, row.filename, row.subtitle].join(' ').toLowerCase().includes(query)));
  const top = preserve ? grid.scrollTop : 0;
  grid.innerHTML = rows.map((row) => {
    const src = media && (row.cover || (row.type === 'image' && row.src));
    const img = media ? src ? `<img loading="lazy" src="${esc(src)}" alt="">` : icon(glyph[row.type], 30) : productImage(row, show.media);
    const tag = !row.visible ? 'Hidden' : media && row.type !== 'image' ? kind[row.type] : '';
    return `<button type="button" class="assignCard" data-assign="${esc(row.id)}" aria-label="${esc(row.title)}" aria-pressed="${members.has(row.id)}">
      <span class="assignArt">${img}${tag ? `<small>${tag}</small>` : ''}<span class="assignCheck">${icon('check',16)}</span></span>
      <span class="assignTitle" title="${esc(row.title)}">${esc(row.title)}</span></button>`;
  }).join('') || `<div class="assignEmpty">${selected ? 'No selected items match. Uncheck Selected only to see the library.' : query || type ? 'No matching items.' : 'Add ' + (media ? 'files in Media library' : 'products in Product pages') + ' first.'}</div>`;
  grid.scrollTop = top;
}
function toggleAssignment(button) {
  const field = libraryFilter.field;
  const id = button.dataset.assign;
  const rows = pendingCollections || show.collections;
  const g = rows.find((c) => c.id === selectedCollection);
  const ids = new Set(g[field]);
  if (ids.has(id)) ids.delete(id);
  else ids.add(id);
  const next = { ...g, [field]: [...ids] };
  pendingCollections = rows.map((c) => c === g ? next : c);
  button.setAttribute('aria-pressed', String(ids.has(id)));
  if (libraryFilter.selected) button.remove();
  if (!$('#assignGrid').childElementCount) paintAssignments(true);
  collectionRows(collectionTree(pendingCollections));
  assignmentCounts(next);
  if (!collectionWrite) collectionWrite = persistCollections();
}
// Coalesce fast taps while the previous version is in flight.
async function persistCollections() {
  try {
    while (pendingCollections) {
      const collections = pendingCollections;
      const saved = await post('save', { ...show, collections });
      show = saved;
      shows = shows.map((s) => s.slug === saved.slug ? saved : s);
      if (pendingCollections === collections) pendingCollections = null;
    }
    if ($('#assignSave')) $('#assignSave').textContent = 'Saved';
  } catch (err) {
    pendingCollections = null;
    renderCollections();
    $('#assignSave').textContent = 'Not saved';
    notify(err.message);
  } finally {
    collectionWrite = null;
  }
}
window.addEventListener('beforeunload', (event) => {
  if (pendingCollections) event.preventDefault();
});

// Only the moved row changes parent. Descendants keep their stable parent and content IDs.
function planCollectionMove(groups, sourceId, targetId, position) {
  const tree = collectionTree(groups);
  const source = tree.path(sourceId).at(-1), target = tree.path(targetId).at(-1);
  if (!source || !target || source === target) return { error: 'Choose another collection' };
  if (tree.branch(sourceId).includes(target)) return { error: 'Cannot move into a subcollection of itself' };
  const parentId = position === 'inside' ? targetId : target.parentId || '';
  if (parentId && !tree.parents(sourceId).some((p) => p.id === parentId))
    return { error: 'Maximum ' + collectionDepth + ' levels' };
  if (tree.below(parentId).some((g) => g !== source && g.title.trim().toLowerCase() === source.title.trim().toLowerCase()))
    return { error: 'This name already exists here' };
  const next = groups.filter((g) => g !== source);
  const index = position === 'inside' ? next.length : next.indexOf(target) + (position === 'after' ? 1 : 0);
  next.splice(index, 0, { ...source, parentId });
  const ordered = collectionTree(next).ordered;
  const same = (source.parentId || '') === parentId && ordered.every((g, i) => g.id === tree.ordered[i].id);
  const prefix = {inside:'Inside', before:'Before', after:'After'}[position];
  return { collections: same ? null : ordered, label: prefix + ' “' + target.title + '”' };
}
function bindCollectionDrag(list) {
  let drag = null, hint, marked, frame;
  list.ondragstart = (e) => e.preventDefault();
  list.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0 || collectionWrite) return;
    const handle = e.target.closest('[data-node]');
    if (!handle || (e.pointerType === 'touch' && !e.target.closest('.branchGrip'))) return;
    drag = { handle, id: handle.dataset.node, key:e.pointerId, x:e.clientX, y:e.clientY,
      startX:e.clientX, startY:e.clientY };
  };
  function resetMarker() {
    if (marked) delete marked.dataset.drop;
    marked = null;
  }
  function pointAtRow() {
    const { x, y } = drag;
    const row = document.elementFromPoint(x, y)?.closest('[data-row]');
    hint.style.left = Math.max(8, Math.min(x + 14, innerWidth - hint.offsetWidth - 14)) + 'px';
    hint.style.top = (y > 55 ? y - 45 : y + 18) + 'px';
    if (!row || !list.contains(row) || row.dataset.row === drag.id) {
      resetMarker();
      drag.move = null;
      hint.textContent = 'Move ' + groupOf(drag.id).title;
      hint.classList.remove('invalid');
      return;
    }
    const rect = row.getBoundingClientRect();
    const ratio = (y - rect.top) / rect.height;
    const zone = ratio < .25 ? 'before' : ratio > .75 ? 'after' : 'inside';
    if (marked === row && drag.zone === zone) return;
    resetMarker();
    marked = row;
    drag.zone = zone;
    drag.move = planCollectionMove(show.collections, drag.id, row.dataset.row, zone);
    row.dataset.drop = drag.move.error ? 'invalid' : zone;
    hint.textContent = drag.move.error || drag.move.label;
    hint.classList.toggle('invalid', !!drag.move.error);
  }
  function autoScroll() {
    if (!drag || !hint || !list.isConnected) return;
    const rect = list.getBoundingClientRect();
    if (drag.x >= rect.left && drag.x <= rect.right && drag.y >= rect.top && drag.y <= rect.bottom) {
      const delta = drag.y < rect.top + 28 ? -6 : drag.y > rect.bottom - 28 ? 6 : 0;
      if (delta) {
        list.scrollTop += delta;
        pointAtRow();
      }
    }
    frame = requestAnimationFrame(autoScroll);
  }
  function clearDrag() {
    if (!drag) return;
    cancelAnimationFrame(frame);
    resetMarker();
    drag.handle.closest('.treeRow').classList.remove('movingBranch');
    hint?.remove();
    hint = null;
    drag = null;
    window.removeEventListener('blur', clearDrag);
    document.removeEventListener('keydown', cancelKey);
    // The synthetic click from this pointerup must not select the original row.
    setTimeout(() => { if (!hint) list.removeAttribute('data-dragging'); }, 0);
  }
  function cancelKey(e) {
    if (e.key === 'Escape') clearDrag();
  }
  list.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.key) return;
    if (!e.buttons) return clearDrag();
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!hint) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
      list.setPointerCapture(e.pointerId);
      list.setAttribute('data-dragging', '');
      drag.handle.closest('.treeRow').classList.add('movingBranch');
      hint = document.createElement('div');
      hint.className = 'branchDragHint';
      document.body.append(hint);
      window.addEventListener('blur', clearDrag);
      document.addEventListener('keydown', cancelKey);
      frame = requestAnimationFrame(autoScroll);
    }
    pointAtRow();
  };
  list.onpointercancel = clearDrag;
  list.onlostpointercapture = (e) => { if (e.target === list) clearDrag(); };
  list.onpointerleave = () => { if (!hint) clearDrag(); };
  list.onpointerup = async (e) => {
    if (!drag || e.pointerId !== drag.key) return;
    if (hint) {
      drag.x = e.clientX;
      drag.y = e.clientY;
      pointAtRow();
    }
    const {move, id} = drag;
    clearDrag();
    if (move?.error) return notify(move.error);
    if (!move?.collections) return;
    const panel = $('#panel');
    const original = show;
    panel.inert = true;
    try {
      const saved = await post('save', { ...original, collections: move.collections });
      if (original !== show || page !== 'collections') {
        shows = shows.map((s) => s.slug === saved.slug ? saved : s);
        if (original === show) show = saved;
        return;
      }
      selectedCollection = id;
      applySavedShow(saved, 'Collection moved');
    } catch (err) {
      notify(err.message);
    } finally {
      panel.inert = false;
    }
  };
}
