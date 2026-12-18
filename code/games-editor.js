'use strict';
const pairCounts = [8, 10, 12, 15, 18];
let gameDraft = null;
function validateGames(cfg) {
  if (cfg.enabled === false) return;
  if (!activities.some((g) => cfg[g.id])) throw Error('Choose at least one game or turn off Games.');
  for (const { id, min, title } of activities) {
    const source = cfg.sources[id];
    if (cfg[id] && source.mode === 'choose' && source.items.length < Math.max(1, min)) {
      throw Error(
        min === 2 ? 'Choose at least two images for Match cards.' : 'Choose an image for ' + title + '.',
      );
    }
  }
}
function pickMediaImages(title, photos, initial, apply, single = false) {
  // A local selection survives searches and pagination. Cancel never edits the show.
  const chosen = new Set(initial);
  const tree = collectionTree(show.collections);
  dialog(
    'Media library · ' + title,
    `<div class="pickerContent">
   <div class="pickerFilters"><label class="search">${icon('search', 18)}<input type="search" autofocus aria-label="Search images" placeholder="Search images"></label>
   <select class="stationSelect" aria-label="Filter by collection"><option value="">All collections</option>${tree.ordered.map((g) => `<option value="${esc(g.id)}">${esc(tree.label(g.id))}</option>`).join('')}</select></div>
   <div class="pickerActions" ${single ? 'hidden' : ''}><label><input type="checkbox" class="onlyChosen"> Selected only</label><button class="textbtn pickPage" type="button">Select page</button><button class="textbtn clearPage" type="button">Deselect page</button></div>
   <div class="gameAssets"></div>
   <div class="pickerBar"><div class="pickerPages"><button class="btn outline" type="button" aria-label="Previous images">${icon('chevron-left')}</button><small role="status"></small><button class="btn outline" type="button" aria-label="Next images">${icon('chevron-right')}</button></div>
   <div class="pickerPages">${btn('close', 'Cancel', '', 'outline')}<button type="button" class="btn primary applyPhotos"></button></div></div></div>`,
    'photoPicker',
  );
  const grid = modal.querySelector('.gameAssets'),
    search = modal.querySelector('input[type=search]'),
    filter = modal.querySelector('select'),
    selectedOnly = modal.querySelector('.onlyChosen'),
    done = modal.querySelector('.applyPhotos');
  const [prev, next] = modal.querySelectorAll('.pickerPages:first-child button');
  let index = 0,
    visible = [],
    rows = [];
  const pageSize = 24;
  function update() {
    done.textContent = single ? 'Use image' : 'Use selected (' + chosen.size + ')';
    done.disabled = single && chosen.size !== 1;
  }
  function render() {
    index = Math.min(Math.max(0, index), Math.max(0, Math.ceil(rows.length / pageSize) - 1));
    const start = index * pageSize;
    visible = rows.slice(start, start + pageSize);
    grid.innerHTML =
      visible
        .map(
          (
            m,
          ) => `<label><input type="${single ? 'radio' : 'checkbox'}" name="pickedMedia" value="${esc(m.id)}" ${chosen.has(m.id) ? 'checked' : ''}>
       <img alt="" loading="lazy" src="${esc(m.src)}"><span>${esc(m.title)}${m.visible ? '' : ' · Hidden'}</span></label>`,
        )
        .join('') || `<p>${photos.length ? 'No matching images.' : 'Add photos in Media library first.'}</p>`;
    modal.querySelector('.pickerBar small').textContent = rows.length
      ? start + 1 + '–' + (start + visible.length) + ' of ' + rows.length
      : '0 images';
    prev.disabled = index === 0;
    next.disabled = start + pageSize >= rows.length;
    modal.querySelector('.pickPage').disabled = modal.querySelector('.clearPage').disabled = !visible.length;
    update();
  }
  function find(reset = true) {
    if (reset) index = 0;
    const term = search.value.trim().toLowerCase();
    const group = filter.value ? new Set(collectionContents(tree.branch(filter.value)).items) : null;
    rows = photos.filter(
      (m) =>
        (!group || group.has(m.id)) &&
        (!selectedOnly.checked || chosen.has(m.id)) &&
        (!term || m.title.toLowerCase().includes(term)),
    );
    render();
    grid.scrollTop = 0;
  }
  search.oninput = filter.onchange = selectedOnly.onchange = () => find();
  prev.onclick = () => {
    index--;
    render();
    grid.scrollTop = 0;
  };
  next.onclick = () => {
    index++;
    render();
    grid.scrollTop = 0;
  };
  grid.onchange = (e) => {
    const { checked, value } = e.target;
    if (single) chosen.clear();
    if (checked) chosen.add(value);
    else chosen.delete(value);
    if (selectedOnly.checked) find(false);
    else update();
  };
  modal.querySelector('.pickPage').onclick = () => {
    visible.forEach((m) => chosen.add(m.id));
    render();
  };
  modal.querySelector('.clearPage').onclick = () => {
    visible.forEach((m) => chosen.delete(m.id));
    find(false);
  };
  done.onclick = () => {
    closeDialog();
    apply(chosen);
  };
  find();
}
function gamesEditor() {
  const cfg = gameDraft || show.games || {};
  const photos = show.media.filter((m) => m.type === 'image');
  const lookup = new Map(photos.map((m) => [m.id, m]));
  const visible = photos.reduce((n, m) => n + Number(m.visible), 0);
  const selected = {};
  const options = activities
    .map(({ id, title, help, icon: ico }) => {
      const source = sourceForGame(cfg, id);
      selected[id] = new Set(source.items.filter((k) => lookup.has(k)));
      const deck =
        id === 'match'
          ? `<select aria-label="Deck size" name="pairs" class="stationSelect">${pairCounts.map((n) => `<option value="${n}" ${n === (cfg.pairs || 12) ? 'selected' : ''}>${2 * n} cards · ${n} pairs</option>`).join('')}</select>`
          : '';
      return `<section class="mod" role="group" aria-label="${title}" data-setting="${id}">
       <label><span class="file">${icon(ico, 21)}</span><span><strong>${title}</strong><p>${help}</p></span>
         <input type="checkbox" class="switch" name="${id}" aria-label="Enable ${title}" ${cfg[id] ? 'checked' : ''}></label>
       <div class="gameSetup">
        <div class="gameControls">
         <select class="stationSelect" aria-label="${title} ${id === 'twentyOne' ? 'table background' : 'images'}" name="${id}Mode">
          <option value="random">Random from Media</option>
          <option value="choose" ${source.mode === 'choose' ? 'selected' : ''}>Choose images</option>
         </select>${deck}
         <button type="button" class="btn outline addPhotos">${icon('plus', 16)}Add images</button>
         <small class="gameNote" aria-live="polite"></small>
        </div>
        <div class="pickedPhotos"></div>
       </div>
      </section>`;
    })
    .join('');
  $('#panel').innerHTML =
    `<form class="panel" id="gamesForm">${moduleSwitch('enabled', 'Enable games', gamesEnabled(cfg))}
    <div class="gameChoices">${options}</div>
    <p class="error" role="alert"></p><div class="foot"><small>Games use visible photos from this show.</small><button class="btn primary">Save games</button></div></form>`;
  const form = $('#gamesForm');
  function update() {
    form.querySelector('.error').textContent = '';
    gameDraft = {
      enabled: form.elements.enabled.checked,
      pairs: Number(form.elements.pairs.value),
      sources: {},
    };
    form.querySelector('.gameChoices').hidden = !gameDraft.enabled;
    for (const { id, min, title } of activities) {
      const enabled = (gameDraft[id] = form.elements[id].checked);
      const section = form.querySelector(`[data-setting="${id}"]`);
      const mode = form.elements[id + 'Mode'].value;
      const items = [...selected[id]];
      gameDraft.sources[id] = { mode, items };
      const custom = mode === 'choose';
      const count = custom ? items.reduce((n, key) => n + Number(lookup.get(key).visible), 0) : visible;
      section.querySelector('.gameSetup').hidden = !enabled;
      const add = section.querySelector('.addPhotos');
      add.hidden = !custom;
      add.onclick = () =>
        pickMediaImages(title, photos, selected[id], (chosen) => {
          selected[id] = chosen;
          update();
        });
      const note = section.querySelector('.gameNote');
      note.textContent = custom
        ? items.length + ' selected'
        : count + ' visible ' + (count === 1 ? 'image' : 'images');
      if (count < min) note.textContent += ' · Needs ' + min + ' visible';
      if (!count && id === 'twentyOne') note.textContent += ' · Plain table';
      const strip = section.querySelector('.pickedPhotos');
      strip.hidden = !custom || !items.length;
      if (!strip.hidden) {
        strip.innerHTML =
          items
            .slice(0, 12)
            .map((key) => {
              const m = lookup.get(key);
              return `<button type="button" title="Remove ${esc(m.title)}" aria-label="Remove ${esc(m.title)}" data-thumb="${esc(key)}" class="${m.visible ? '' : 'dimmed'}"><img src="${esc(m.src)}" alt="">${icon('x', 13)}</button>`;
            })
            .join('') +
          (items.length > 12
            ? `<button class="morePhotos" type="button" aria-label="Manage selected images">+${items.length - 12}</button>`
            : '');
        strip.onclick = (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (!b.dataset.thumb) {
            add.click();
            return;
          }
          selected[id].delete(b.dataset.thumb);
          update();
        };
      }
    }
  }
  form.onchange = update;
  update();
  form.onsubmit = submit(async () => {
    validateGames(gameDraft);
    await save({ ...show, games: gameDraft }, 'Games updated');
  });
}

function gamesReport() {
  const logs = statsRows().flatMap((row) => row.games || []);
  if (!logs.length) return '';
  return `<h3 class="subhead">Game activity</h3><div class="table"><table><thead><tr><th>Game</th><th>Started</th><th>Completed</th></tr></thead><tbody>${activities
    .map(({ id: key, title: name }) => {
      const plays = logs.filter((x) => x.game === key);
      return `<tr><td>${name}</td><td>${plays.length}</td><td>${plays.filter((x) => x.complete).length}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}
