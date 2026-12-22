'use strict';
const pairCounts = [8, 10, 12, 15, 18];
let gameDraft = null;
function validateGames(cfg) {
  for (const { id, title } of activities) {
    const levels = cfg.levels?.[id] || [];
    if (levels.some(({ score, name }) => !Number.isInteger(score) || score < 1 || score > 10000 || !name))
      throw Error(title + ' needs a prize name and a winning score from 1 to 10,000 for each level.');
    if (new Set(levels.map((item) => item.score)).size !== levels.length)
      throw Error('Choose different winning scores for ' + title + '.');
  }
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
       <img alt="" loading="lazy" src="${esc(m.src)}"><span>${esc(m.title)}${m.gamesOnly ? ' · Games only' : m.visible ? '' : ' · Hidden'}</span></label>`,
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
const scoringHelp = {
  scratch: 'Uncover 55% of the card to earn 10 to 100 points at random. Use low-value giveaways only.',
  quiz: 'One, two or three correct answers earn 33, 67 or 100 points.',
  reaction: 'Average 300 ms or less for 100 points. Each extra 10 ms costs a point. Misses add 500 ms to a tap. Minimum 10 points.',
  differences: 'Find all three changes. Each mistake costs 10 points, down to 10.',
  productMatch: 'Match all three pairs. Each mistake costs 10 points, down to 10.',
  puzzle: 'Finish in 2 minutes for 100 points. Twice the time earns 50 points. Minimum 10.',
  match: 'Earn up to 100 points for accuracy. Two cards count as one move. Points = 100 × pairs ÷ moves.',
  wheel: 'Ten equally likely results from 10 to 100 points. Points accumulate during this visit. Use low-value giveaways only.',
  twentyOne: 'Earn 100 points for a perfect round. Only wins count. Finish every hand to save the score.',
};
function prizeRow({ score, name }) {
  return `<div class="prizeRow">
    <label>Winning score<input type="number" min="1" max="10000" step="1" value="${esc(score)}" class="winningScore"></label>
    <label>Prize name<input maxlength="80" class="prizeName" placeholder="e.g. Tote bag" value="${esc(name)}"></label>
    <button type="button" class="btn ib outline" data-remove-level aria-label="Remove level">${icon('x', 16)}</button></div>`;
}
function prizeControls(id, levels = []) {
  return `<div class="prizeOptions">
    <p>${scoringHelp[id]}</p>
    <div class="prizeRows">${levels.map(prizeRow).join('')}</div>
    <button type="button" data-add-level class="btn outline">${icon('plus', 16)}Add prize level</button>
  </div>`;
}
function prizeRegistry(slug) {
  dialog('Prize claims', `<div class="registry">
    <div class="registryTools"><input aria-label="Search prize codes" placeholder="Search prize codes" maxlength="16" autocomplete="off">
      <button class="btn outline" data-refresh>${icon('refresh-cw', 16)}Refresh</button></div>
    <small>Latest 100 matches. Verify the visitor’s code before handing over a prize.</small>
    <p class="error" role="alert"></p><div class="prizeList"></div></div>`, 'wide');
  const list = modal.querySelector('.prizeList');
  const input = modal.querySelector('input');
  const error = modal.querySelector('.error');
  let request = 0;
  async function refresh() {
    const token = ++request;
    const filter = input.value.replace(/[\s-]/g, '').toUpperCase();
    list.innerHTML = '';
    error.textContent = '';
    if (!/^[A-F0-9]{0,12}$/.test(filter)) {
      error.textContent = 'Enter a prize code using 0–9 and A–F.';
      return;
    }
    try {
      const rows = await api('./api.php?op=prizes&show=' + encodeURIComponent(slug) + '&code=' + filter);
      if (!list.isConnected || token !== request) return;
      list.innerHTML = rows.map((r) => `<div class="prizeEntry">
        <div><b>${r.code.match(/.{4}/g).join(' ')}</b><small>Device ${r.station} · ${new Date(r.submitted * 1000).toLocaleString()}</small></div>
        <div><strong>${esc(r.prize)}</strong><small>${activities.find((g) => g.id === r.game).title} · ${r.score} pts</small></div>
        ${r.collected ? '<strong>Collected</strong>' : `<button class="btn outline" data-collect="${r.code}">Mark collected</button>`}</div>`).join('') ||
        '<p>No matching claims. Offline displays must sync first.</p>';
    } catch (e) {
      if (token === request) error.textContent = e.message;
    }
  }
  list.onclick = async (e) => {
    const b = e.target.closest('[data-collect]');
    if (!b) return;
    if (!b.dataset.confirm) {
      b.dataset.confirm = 'yes';
      b.textContent = 'Confirm pickup';
      return;
    }
    b.disabled = true;
    try {
      await post('collect-prize', { slug, code: b.dataset.collect });
      await refresh();
    } catch (err) {
      await refresh();
      error.textContent = err.message;
    }
  };
  input.oninput = refresh;
  modal.querySelector('[data-refresh]').onclick = refresh;
  refresh();
}
function gamesEditor() {
  const cfg = gameDraft || show.games || {};
  const uploads = cfg.uploads || [];
  const catalog = showCatalog(show);
  const gallery = catalog.items.filter((m) => m.type === 'image');
  const photos = [...uploads, ...show.media.filter((m) => m.gamesOnly), ...gallery];
  const lookup = new Map(photos.map((m) => [m.id, m]));
  const selected = {};
  const options = activities
    .map(({ id, title, help, icon: ico }) => {
      const source = sourceForGame(cfg, id);
      selected[id] = new Set(source.items.filter((k) => lookup.has(k)));
      const deck =
        id === 'match'
          ? `<select aria-label="Deck size" name="pairs" class="stationSelect">${pairCounts.map((n) => `<option value="${n}" ${n === (cfg.pairs || 12) ? 'selected' : ''}>${2 * n} cards · ${n} pairs</option>`).join('')}</select>`
          : id === 'twentyOne'
            ? `<select aria-label="Hands per round" name="hands" class="stationSelect">${[3, 5, 10, 20].map((n) => `<option value="${n}" ${n === (cfg.hands || 5) ? 'selected' : ''}>${n} hands per round</option>`).join('')}</select>`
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
         <button type="button" class="btn outline uploadPhotos">${icon('cloud-upload', 16)}Upload for game</button>
         <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple class="gameFiles" aria-label="Upload photos for ${title}">
         <small class="gameNote" aria-live="polite"></small>
        </div>
        <div class="pickedPhotos"></div>
        ${prizeControls(id, cfg.levels?.[id])}
       </div>
      </section>`;
    })
    .join('');
  $('#panel').innerHTML =
    `<form class="panel" id="gamesForm">${moduleSwitch('enabled', 'Enable games', gamesEnabled(cfg))}
    <div class="scoringNote"><small>Points add up per game until the visit ends. Visitors can claim one prize per game or keep playing for a higher level.</small>
    <button type="button" class="btn outline" data-claims>Prize claims</button></div>
    <div class="gameChoices">${options}</div>
    <p class="error" role="alert"></p><div class="foot"><small>Game uploads stay out of the gallery. Reuse them with Add images.</small><button class="btn primary">Save games</button></div></form>`;
  const form = $('#gamesForm');
  function update() {
    form.querySelector('.error').textContent = '';
    const hands = Number(form.elements.hands.value);
    const perWin = hands === 3 ? 'Wins earn 33, 67 or 100 points' : `${100 / hands} points per win`;
    form.querySelector('[data-setting=twentyOne] .prizeOptions p').textContent =
      `${perWin}. Finish all ${hands} hands to save the score. Ties earn no points.`;
    gameDraft = {
      uploads, enabled: form.elements.enabled.checked,
      pairs: Number(form.elements.pairs.value),
      hands,
      levels: {},
      sources: {},
    };
    form.querySelector('.gameChoices').hidden = !gameDraft.enabled;
    for (const { id, min, title } of activities) {
      const enabled = (gameDraft[id] = form.elements[id].checked);
      const section = form.querySelector(`[data-setting="${id}"]`);
      const rows = [...section.querySelectorAll('.prizeRow')];
      const active = gameDraft.enabled && enabled;
      for (const row of rows) {
        for (const input of row.querySelectorAll('input')) input.disabled = !active;
      }
      gameDraft.levels[id] = !active ? (cfg.levels?.[id] || []) : rows.map((row) => ({
        name: row.querySelector('.prizeName').value.trim(),
        score: Number(row.querySelector('.winningScore').value),
      })).sort((a,b) => a.score - b.score);
      section.querySelector('[data-add-level]').hidden = rows.length >= 10;
      const mode = form.elements[id + 'Mode'].value;
      const items = [...selected[id]];
      gameDraft.sources[id] = { mode, items };
      const custom = mode === 'choose';
      const activePhotos = custom ? items.map((key) => lookup.get(key)) : gallery;
      const count = gamePhotos(id, activePhotos, catalog.products, catalog.items).length;
      section.querySelector('.gameSetup').hidden = !enabled;
      const add = section.querySelector('.addPhotos');
      add.hidden = section.querySelector('.uploadPhotos').hidden = !custom;
      add.onclick = () =>
        pickMediaImages(title, photos, selected[id], (chosen) => {
          selected[id] = chosen;
          update();
        });
      const note = section.querySelector('.gameNote');
      note.textContent = custom
        ? items.length + ' selected'
        : count + ' visible ' + (count === 1 ? 'image' : 'images');
      if (id === 'productMatch') {
        section.querySelector('.gameControls').classList.add('productSource');
        note.textContent = count + ' available products';
      } else if (id === 'quiz') note.textContent = count + ' distinct photo titles';
      if (count < min) note.textContent += ' · Needs ' + min + ' available';
      else if (id === 'match') {
        const pairs = gameDraft.pairs;
        const extras = Math.max(0, pairs - count);
        const variants = Math.min(count * 2, extras);
        note.textContent += variants ? ` · ${variants} photo variant${variants === 1 ? '' : 's'}` : ' · Originals only';
        if (extras > variants) note.textContent += ` · ${extras - variants} symbol pairs`;
      }
      if (!count && id === 'twentyOne') note.textContent += ' · Plain table';
      const strip = section.querySelector('.pickedPhotos');
      strip.hidden = !custom || !items.length;
      if (!strip.hidden) {
        strip.innerHTML =
          items
            .slice(0, 12)
            .map((key) => {
              const m = lookup.get(key);
              return `<button type="button" title="Remove ${esc(m.title)}" aria-label="Remove ${esc(m.title)}" data-thumb="${esc(key)}"><img src="${esc(m.src)}" alt="">${icon('x', 13)}</button>`;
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
  const saveButton = form.querySelector('.foot .primary');
  for (const section of form.querySelectorAll('[data-setting]')) {
    const id = section.dataset.setting;
    const input = section.querySelector('.gameFiles');
    const button = section.querySelector('.uploadPhotos');
    button.onclick = () => input.click();
    input.onchange = async (event) => {
      event.stopPropagation();
      const files = Array.from(input.files);
      if (!files.length) return;
      input.value = '';
      const label = button.innerHTML;
      saveButton.disabled = true;
      form.querySelector('.gameChoices').inert = true;
      let error = '';
      try {
        for (const [index, file] of files.entries()) {
          if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error('Choose JPG, PNG or WebP images.');
          button.textContent = `Uploading ${index + 1} of ${files.length}…`;
          const body = new FormData();
          body.append('media', file);
          const image = await post('upload', body);
          if (!form.isConnected) return;
          if (image.type !== 'image') throw Error('Choose images only.');
          Object.assign(image, { gamesOnly: true, visible: false, filename: file.name, description: '',
            title: file.name.replace(/\.[^.]+$/, '').trim().slice(0, 95) || 'Game image' });
          uploads.push(image);
          photos.unshift(image);
          lookup.set(image.id, image);
          selected[id].add(image.id);
        }
      } catch (err) { error = err.message; }
      finally {
        button.innerHTML = label;
        saveButton.disabled = false;
        form.querySelector('.gameChoices').inert = false;
        if (form.isConnected) {
          update();
          form.querySelector('.error').textContent = error;
        }
      }
    };
  }
  form.querySelector('[data-claims]').onclick = () => prizeRegistry(show.slug);
  form.addEventListener('click', (event) => {
    const add = event.target.closest('[data-add-level]');
    const remove = event.target.closest('[data-remove-level]');
    if (remove) {
      remove.closest('.prizeRow').remove();
      update();
    }
    if (add) {
      const rows = add.parentElement.querySelector('.prizeRows');
      const values = [...rows.querySelectorAll('.winningScore')].map((input) => Number(input.value));
      const score = values.length ? Math.max(...values) + 50 : 50;
      rows.insertAdjacentHTML('beforeend', prizeRow({ score: score > 10000 ? '' : score, name: '' }));
      rows.lastElementChild.querySelector('.prizeName').focus();
      update();
    }
  });
  form.onchange = update;
  update();
  form.onsubmit = submit(async () => {
    validateGames(gameDraft);
    const { uploads, ...games } = gameDraft;
    const chosen = new Set(Object.values(games.sources).flatMap((source) => source.items));
    const media = [...uploads.filter((m) => chosen.has(m.id)), ...show.media];
    await save({ ...show, games, media }, 'Games updated');
  });
}

function gamesReport() {
  const logs = statsRows().flatMap((row) => row.games || []);
  if (!logs.length) return '';
  return `<h3 class="subhead">Game activity</h3><div class="table"><table><thead><tr><th>Game</th><th>Started</th><th>Completed</th><th>Best round</th><th>Total points</th></tr></thead><tbody>${activities
    .map(({ id: key, title: name }) => {
      const plays = logs.filter((x) => x.game === key);
      const points = plays.filter((x) => x.complete && Number.isInteger(x.points)).map((x) => x.points);
      return `<tr><td>${name}</td><td>${plays.length}</td><td>${plays.filter((x) => x.complete).length}</td><td>${points.length ? points.reduce((best,n) => Math.max(best,n),0) : '—'}</td><td>${points.reduce((total,n) => total+n,0)}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}
