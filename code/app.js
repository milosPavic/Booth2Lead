'use strict';
// Online editor. The preview uses only the visitor renderer and a no-op recorder.
let schema,
  shows = [],
  visits = [],
  devices = [],
  selectedCollection = '',
  stationFilter = '',
  page = 'library',
  layout = 'grid',
  filter = 'all',
  search = '';
async function record() {
  return true;
}
const logo = () =>
  `<div class="logo"><svg viewBox="0 0 44 40" width="37" height="36" fill="currentColor"><path d="M2 8L14 2V32L2 38Z M17 2L29 8V38L17 32Z M32 8L43 2V32L32 38Z"/></svg><strong>${esc(schema.product)}</strong></div>`;
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB');
const post = (action, body) =>
  api('./api.php?op=' + action + (body instanceof FormData && show?.slug ? '&show=' + encodeURIComponent(show.slug) : ''), {
    method: 'POST',
    headers: { 'X-Studio': '1' },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
function selectShow(s) {
  surveyDraft = null;
  gameDraft = null;
  releaseLoop();
  releaseBrand();
  show = s;
  localStorage.setItem('studio.show.' + studioUser.companyId, s.slug);
  document.title = (document.documentElement.hasAttribute('data-test') ? '[TEST] ' : '') + s.title + ' · ' + schema.product;
  filter = 'all';
  search = '';
  visits = [];
  devices = [];
  stationFilter = '';
  selectedCollection = '';
  resetCollectionPanel();
}
async function save(next, msg = 'Changes saved') {
  const s = await post('save', next);
  applySavedShow(s, msg);
}
function applySavedShow(s, msg) {
  surveyDraft = null;
  gameDraft = null;
  releaseLoop();
  releaseBrand();
  shows = [s, ...shows.filter((x) => x.slug !== s.slug)];
  show = s;
  localStorage.setItem('studio.show.' + studioUser.companyId, s.slug);
  document.title = (document.documentElement.hasAttribute('data-test') ? '[TEST] ' : '') + s.title + ' · ' + schema.product;
  closeDialog();
  draw();
  notify(msg);
}
async function visitList() {
  const slug = show.slug;
  let [data, list] = await Promise.all(
    ['visits', 'devices'].map((op) => api('./api.php?op=' + op + '&show=' + slug)),
  );
  if (show.slug === slug) {
    visits = data;
    devices = list;
  }
}
// Editor history stores the show, section and optional collection or report filter.
// Kiosk URLs and temporary visitor sessions never enter this routing path.
function syncEditorUrl(replace = false) {
  if (preview || !show) return;
  const url = new URL(location.href);
  url.searchParams.set('show', show.slug);
  url.searchParams.set('page', page);
  if (page === 'collections' && selectedCollection) url.searchParams.set('collection', selectedCollection);
  else url.searchParams.delete('collection');
  if (stationFilter && (page === 'leads' || page === 'analytics'))
    url.searchParams.set('station', stationFilter);
  else url.searchParams.delete('station');
  if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState'](null, '', url);
  document.title = (document.documentElement.hasAttribute('data-test') ? '[TEST] ' : '') + pages[page][0] + ' · ' + show.title + ' · ' + schema.product;
}
async function restoreEditor() {
  if (collectionWrite) await collectionWrite;
  if (preview) {
    finish(false, true);
    preview = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  closeDialog();
  const params = new URLSearchParams(location.search);
  if (!shows.length || !params.has('show')) {
    await workspaceHome();
    return;
  }
  const target =
    shows.find((s) => s.slug === params.get('show')) ||
    shows.find((s) => s.slug === localStorage.getItem('studio.show.' + studioUser.companyId)) ||
    shows[0];
  if (target !== show) selectShow(target);
  const name = params.get('page');
  const section = Object.hasOwn(pages, name) ? name : 'library';
  const stationParam = params.get('station') || '';
  const filterValue =
    ['leads', 'analytics'].includes(section) && /^\d{1,4}$/.test(stationParam) ? stationParam : '';
  selectedCollection = params.get('collection') || '';
  await go(section, { restore: true, filterValue });
}
let navigationId = 0;
async function go(p, { restore = false, filterValue = page === p ? stationFilter : '' } = {}) {
  if (!Object.hasOwn(pages, p)) return;
  const navId = ++navigationId;
  const target = show;
  if (['leads', 'analytics'].includes(p)) await visitList();
  if (navId !== navigationId || target !== show || preview) return;
  if (p !== page && page === 'survey') surveyDraft = null;
  if (p !== page && page === 'games') gameDraft = null;
  if (p !== page && page === 'attract') {
    releaseLoop();
    sampleObserver?.disconnect();
  }
  if (p !== page && page === 'branding') releaseBrand();
  stationFilter = filterValue;
  if (p !== 'collections' || !restore) selectedCollection = '';
  page = p;
  search = '';
  filter = 'all';
  draw(restore);
  window.scrollTo(0, 0);
}
function fields(group, val) {
  return (Array.isArray(group) ? group : schema[group])
    .map((f) => {
      const req = f.required ? 'required' : '',
        v = esc(val[f.name] ?? ''),
        attr = `name="${f.name}" placeholder="${esc(f.placeholder)}" ${req} maxlength="${f.type === 'url' ? 2048 : f.type === 'textarea' ? 500 : 95}"`;
      if (f.type === 'checkbox')
        return `<label class="tick"><input type="checkbox" name="${f.name}" ${val[f.name] ? 'checked' : ''}>${esc(f.title)}</label>`;
      return `<label class="field">${esc(f.title)}${f.type === 'textarea' ? `<textarea ${attr} rows="3">${v}</textarea>` : `<input type="${f.type}" ${attr} value="${v}">`}</label>`;
    })
    .join('');
}
function readFields(group, form) {
  return Object.fromEntries(
    (Array.isArray(group) ? group : schema[group]).map((f) => [
      f.name,
      f.type === 'checkbox' ? form.elements[f.name].checked : form.elements[f.name].value.trim(),
    ]),
  );
}
const footer = (label = 'Save changes') =>
  `<div class="foot">${btn('close', 'Cancel', '', 'outline')}<button class="btn primary">${label}</button></div>`;
function showForm(create, copy = null) {
  const s = create
    ? {
        company: studioUser.company,
        accent: '#ef5527',
        modules: { checkin: false, badge: false, analytics: true, basket: true },
        contactForms: {
          checkin: { requireConsent: true, offerTracking: false },
          basket: { askName: false, requireConsent: false, offerTracking: false },
        },
        prefix: '',
        media: [],
        collections: [],
        home: 'media',
        products: [],
        ...(copy && {title: copy.title.slice(0, 88) + ' copy', company: copy.company, headline: copy.headline, booth: ''}),
      }
    : show;
  dialog(
    copy ? 'Clone show' : create ? 'New trade show' : 'Show settings',
    `<form class="pad" id="showForm">${copy ? '<p class="copyInfo">Clone <strong>${esc(copy.title)}</strong> with its saved content, branding and modules. Get a new show code and start with no visitors, analytics, survey responses, scores or devices. Set up badge scanning, phone entry and email delivery separately.</p>' : ''}${fields('show', s)}${footer(copy ? 'Clone show' : create ? 'Create show' : 'Save changes')}</form>`,
  );
  $('#showForm').onsubmit = submit(async (f) => {
    const details = readFields('show', f);
    if (copy) {
      const created = await post('clone', {slug: copy.slug, version: copy.version, ...details});
      page = 'settings';
      selectShow(created);
      applySavedShow(created, 'Show cloned');
      return;
    }
    const next = { ...s, ...details };
    if (create) {
      next.slug =
        (next.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 44)
          .replace(/^-|-$/g, '') || 'show') +
        '-' +
        crypto.randomUUID().slice(0, 5);
      const created = await post('save', next);
      page = 'library';
      selectShow(created);
      applySavedShow(created, 'Show created');
      return;
    }
    await save(next, 'Show updated');
  });
}
function switcher() {
  dialog(
    'Your shows',
    `<div class="pad">${shows.map((s) => `<button class="showrow" data-act="show:${s.slug}"><b class="avatar" style="background:${s.accent}">${esc(titleFor(s))}</b><span><strong>${esc(s.title)}</strong><small>${esc(s.company)} · ${s.media.length} items</small></span>${s.slug === show.slug ? icon('check') : ''}</button>`).join('')}<div class="foot">${btn('workspace', 'All shows', 'layout-grid', 'outline') + btn('signout', 'Sign out', '', 'outline') + btn('create', 'New show', 'plus', 'primary')}</div></div>`,
  );
}
const pages = {
  library: ['Media library', 'images'],
  collections: ['Collections', 'layers'],
  products: ['Product pages', 'package-open'],
  branding: ['Branding', 'palette'],
  attract: ['Attract loop', 'circle-play'],
  modules: ['Modules', 'blocks'],
  settings: ['Show settings', 'sliders-horizontal'],
  leads: ['Leads', 'users'],
  analytics: ['Analytics', 'chart'],
  sync: ['Sync status', 'refresh-cw'],
};
const nav = (p) => btn('page:' + p, pages[p][0], pages[p][1], 'nav ' + (page === p ? 'active' : ''));
function draw(replaceUrl = false) {
  if (page === 'collections' && !groupOf(selectedCollection))
    selectedCollection = show.collections.find((g) => !g.parentId)?.id || '';
  syncEditorUrl(replaceUrl);
  const s = show;
  const module = schema.modules.find((m) => m.name === page);
  root.innerHTML = `<div class="shell"><div class="scrim" data-act="menu"></div><aside>${logo()}
 <button class="current" data-act="switch" aria-label="Switch show"><b class="mini">${icon('store', 18)}</b><span><strong title="${esc(s.title)}">${esc(s.title)}</strong><small>${esc(s.company)}${s.booth ? ' · ' + esc(s.booth) : ''}</small></span>${icon('chevrons-up-down', 16)}</button>
 <div class="sideCode"><div><small>Show code</small><strong data-show-code>${esc(s.showCode)}</strong></div>${ib('copyCode', 'copy', 'Copy show code')}
 <button type="button" class="deviceCount" data-act="page:sync">Devices <span data-slots>…</span></button></div>
 <nav><h4>Show setup</h4>${nav('collections')}${nav('library')}${nav('products')}${nav('branding')}${nav('attract')}${nav('settings')}${moduleNav()}<h4>Engagement</h4>${nav('leads')}${nav('analytics')}${nav('sync')}</nav>
 <div class="spacer"></div>${btn('help', 'Quick guide', 'circle-help', 'nav')}
 <div class="sidefoot"><span class="avatar">${esc(titleFor(s))}</span><div><strong>${esc(s.company)}</strong><small>${esc(studioUser.name)}</small></div>${ib('signout','arrow-right','Sign out')}</div>
 </aside><main><header><div class="crumb">${ib('menu', 'menu', 'Navigation', 'mobile')}${btn('workspace', 'Shows', '', 'textbtn')}<i>${icon('chevron-right', 15)}</i><button class="choose" data-act="switch"><span>${esc(s.title)}</span>${icon('chevron-down', 15)}</button></div>
 <div class="actions">${btn('preview', 'Preview', 'eye', 'primary')}</div></header>
 <section class="content"><div class="pagehead"><div><h1>${esc(pages[page][0])}</h1>
 <p>${module?.description || { library: 'Manage the content visitors can explore at your booth.', collections: 'Choose a collection, then select the media and products it should contain.', products: 'Build product pages with photos, descriptions and related content.', branding: 'Customize the visitor experience for this show.', attract: 'Choose what visitors see between visits.', modules: 'Choose the features available at this trade show.', settings: 'Customize your exhibitor details and kiosk welcome screen.', leads: 'See who visited and which materials they requested.', analytics: 'Explore how visitors interact with your kiosk.', sync: 'Track uploads and the content version on each display.' }[page]}</p></div>
 <div class="actions">${page === 'analytics' ? btn('trackingSettings', 'Tracking settings', 'sliders-horizontal', 'outline') : ''}${['library', 'products'].includes(page) ? btn('importCSV', 'Import CSV', 'file-text', 'outline') : ''}${page === 'survey' ? '<button form="surveyForm" type="submit" id="saveSurvey" class="btn primary">Save survey</button>' : page === 'library' ? btn('add', 'Add media', 'plus', 'primary') : page === 'collections' ? btn('groupAdd', 'New collection', 'plus', 'primary') : page === 'products' ? btn('productAdd', 'New product', 'plus', 'primary') : page === 'attract' ? '<button id="saveLoop" form="loopForm" type="submit" class="btn primary">Save changes</button>' : page === 'branding' ? '<button id="saveBrand" form="brandForm" type="submit" class="btn primary">Save changes</button>' : page === 'leads' ? btn('export', 'Export CSV', 'download', 'primary', leads().length ? '' : 'disabled') : ['sync', 'analytics'].includes(page) ? btn('refresh', 'Refresh', 'refresh-cw', 'outline') : ''}</div></div>
 ${surveyTakesOver() && page !== 'survey' && (module || page === 'modules') ? surveyModeNote() : ''}<div id="panel"></div></section></main></div>`;
  if (page === 'library') library();
  else if (page === 'collections') renderCollections();
  else if (page === 'products') productEditor();
  else if (page === 'map') mapEditor();
  else if (page === 'games') gamesEditor();
  else if (page === 'survey') surveyEditor();
  else if (page === 'branding') branding();
  else if (page === 'attract') attractEditor();
  else if (page === 'modules') modules();
  else if (page === 'badge') badgeEditor();
  else if (module) moduleSettings(page);
  else if (page === 'settings') settings();
  else if (page === 'sync') displayStatus();
  else report();
  if (page !== 'sync') displayStatus();
  if (page === 'products' || page === 'library') importBanner();
  const aside = root.querySelector('aside'),
    selected = aside.querySelector('.nav.active,[aria-current=page]');
  if (selected && selected.getBoundingClientRect().bottom > aside.clientHeight)
    aside.scrollTop = selected.offsetTop - aside.clientHeight + selected.offsetHeight + 10;
}
// Each collection holds stable media IDs, never a second copy of a file.
const groupsOf = (id) => show.collections.filter((g) => g.items.includes(id));
const checkedValues = (form, name) =>
  [...form.querySelectorAll('input[name="' + name + '"]:checked')].map((el) => el.value);
function library() {
  $('#panel').innerHTML =
    `<div class="tools"><div id="tabs"></div><div class="right"><label class="search">${icon('search', 17)}<input id="search" type="search" placeholder="Search media" aria-label="Search media" value="${esc(search)}"></label>
 <div class="toggle">${ib('layout:grid', 'layout-grid', 'Grid view')}${ib('layout:list', 'list', 'List view')}</div></div></div><booth-scroll label="media library"><div id="tiles"></div></booth-scroll>`;
  $('#search').oninput = (e) => {
    search = e.target.value;
    tiles();
  };
  tiles();
}
function tiles() {
  const tabList = [
    ['all', 'All'],
    ['image', 'Images'],
    ['video', 'Videos'],
    ['pdf', 'PDFs'],
  ];
  $('#tabs').innerHTML = tabList
    .map(([k, v]) =>
      btn(
        'filter:' + k,
        `${v} <em>${show.media.filter((m) => k === 'all' || m.type === k).length}</em>`,
        '',
        'tab ' + (filter === k ? 'selected' : ''),
      ),
    )
    .join('');
  document
    .querySelectorAll('.toggle button')
    .forEach((b) => b.classList.toggle('selected', b.dataset.act === 'layout:' + layout));
  const tree = collectionTree(show.collections);
  let arr = show.media.filter(
    (m) =>
      (filter === 'all' || m.type === filter) &&
      [m.title, m.filename, ...groupsOf(m.id).map((g) => tree.label(g.id)), m.description]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  let el = $('#tiles');
  el.parentElement.scrollTop = 0;
  el.className = layout;
  el.innerHTML =
    arr
      .map(
        (
          m,
        ) => `<article><button class="thumb" data-act="view:${m.id}" aria-label="Open ${esc(m.title)}">${thumbnail(m)}</button>
 <div class="meta"><div class="file ${m.type}">${icon(glyph[m.type], 18)}</div><button class="title" data-act="edit:${m.id}"><strong>${esc(m.title)}</strong><small>${kind[m.type]} <span>·</span> ${size(m.bytes)}</small></button>${ib('actions:' + m.id, 'ellipsis', 'Options for ' + esc(m.title))}</div></article>`,
      )
      .join('') ||
    empty(
      'images',
      show.media.length ? 'No matching media' : 'Add your first media item',
      show.media.length
        ? 'Try another filter or search term.'
        : 'Choose a photo, video or PDF to display on the kiosk.',
      show.media.length
        ? btn('reset', 'Clear filters', '', 'outline')
        : btn('add', 'Add media', 'plus', 'primary'),
    );
}
// Shared by the media library, CSV file matching and dedicated attract uploads.
function videoUploadTips() {
  return `<details class="videoUploadTips">
    <summary>Video tips</summary>
    <div>
      <strong>MP4 or WebM · 100 MB max per video</strong>
      <span>For the widest support, use MP4 with H.264 video and AAC audio.</span>
      <strong>Recommended size (width × height)</strong>
      <span>Landscape · 1920 × 1080 px</span>
      <span>Portrait · 1080 × 1920 px</span>
      <span>No fixed pixel limit. Test 4K playback on the display before the show.</span>
    </div>
  </details>`;
}
function mediaForm(m) {
  dialog(
    m ? 'Edit media' : 'Add media',
    `<form id="mediaForm" class="pad">${m ? '' : `<label class="drop">${icon('cloud-upload', 28)}<strong id="filename">Choose a file or drop it here</strong><small>JPG, PNG, WebP, MP4, WebM or PDF · up to 100 MB</small><input type="file" required accept="image/jpeg,image/webp,image/png,video/mp4,video/webm,application/pdf" name="media"></label>${videoUploadTips()}`}${fields('media', m || { visible: true })}${membership(m)}${footer(m ? 'Save changes' : 'Upload media')}</form>`,
  );
  let form = $('#mediaForm');
  const visibility = form.elements.visible;
  const display = document.createElement('label');
  display.className = 'field';
  display.innerHTML = `Image visibility<select name="imageUsage">
    <option value="gallery">Visible in gallery</option>
    <option value="games">Games only</option>
    <option value="hidden">Hidden everywhere</option>
  </select>`;
  visibility.parentElement.after(display);
  form.elements.imageUsage.value = m?.gamesOnly ? 'games' : m?.visible === false ? 'hidden' : 'gallery';
  function imageSettings(image) {
    visibility.parentElement.hidden = image;
    display.hidden = !image;
  }
  imageSettings(m?.type === 'image');
  if (!m)
    form.elements.media.onchange = (e) => {
      let file = e.target.files[0];
      if (file) {
        imageSettings(file.type.startsWith('image/'));
        $('#filename').textContent = file.name;
        form.elements.title.value = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[-_]/g, ' ')
          .slice(0, 95);
      }
    };
  form.onsubmit = submit(async (f) => {
    let props = readFields('media', f);
    if (!props.title) throw new Error('Enter a media title.');
    let item = m;
    if (!item) {
      if (f.elements.media.files[0].size > 104857600) throw new Error('File exceeds 100 MB.');
      let body = new FormData();
      body.append('media', f.elements.media.files[0]);
      item = await post('upload', body);
      item.filename = f.elements.media.files[0].name;
    }
    const row = { ...item, ...props };
    if (item.type === 'image') {
      row.visible = f.elements.imageUsage.value === 'gallery';
      row.gamesOnly = f.elements.imageUsage.value === 'games';
    }
    const selected = checkedValues(f, 'member');
    const collections = show.collections.map((g) => ({
      ...g,
      items: selected.includes(g.id)
        ? [...new Set([...g.items, row.id])]
        : g.items.filter((id) => id !== row.id),
    }));
    search = '';
    filter = 'all';
    await save(
      {
        ...show,
        collections,
        media: m ? show.media.map((x) => (x.id === m.id ? row : x)) : [row, ...show.media],
      },
      m ? 'Media updated' : 'Media added',
    );
  });
}
function settings() {
  $('#panel').innerHTML =
    `<form class="panel" id="settings">${fields('show', show)}<div class="deviceCode"><div><strong>Show code</strong><small>Use this code to connect a display and open staff controls. Keep it with your team.</small></div><b data-show-code>${esc(show.showCode)}</b>${btn('newCode', 'New code', 'refresh-cw', 'outline')}</div><div class="foot">${btn('duplicate:' + show.slug, 'Clone show', 'copy', 'outline')}<button class="btn primary">Save changes</button></div></form>`;
  $('#settings').onsubmit = submit((f) => save({ ...show, ...readFields('show', f) }));
}

const station = (n) => String(n || 0).padStart(2, '0');
const visibleVisits = () => visits.filter((v) => !stationFilter || station(v.station) === stationFilter);
const leads = () => visibleVisits().filter((v) => v.email || v.badge);
const statsRows = () => visibleVisits().filter((v) => v.kind === 'analytics' || (!v.kind && v.tracking));
function contactGroups(rows) {
  const groups = new Map();
  for (const v of rows) {
    const email = (v.email || '').trim().toLowerCase();
    const k = email ? 'email:' + email : v.badge ? 'badge:' + v.badge : 'id:' + v.id;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(v);
  }
  return [...groups.values()];
}
function agreementLabel(v) {
  return v.mmUser?.i_agree ? 'Yes' : v.consent ? 'Unknown' : 'No';
}
function leadTable(rows) {
  return `<div class="table"><table><thead><tr><th>Contact</th><th>I agree</th><th>Visits</th><th>Displays</th><th>Last activity</th><th>Requests</th><th></th></tr></thead><tbody>${contactGroups(
    rows,
  )
    .map((group) => {
      const v = group[0],
        name = group.find((x) => x.name)?.name,
        agreements = new Set(group.map(agreementLabel));
      return `<tr><td><b>${esc(name || v.email || v.badge)}</b><small>${esc(name ? v.email || v.badge : v.email ? v.badge : '')}</small>${badgeLabel(v)}</td><td>${agreements.size > 1 ? 'Mixed' : agreementLabel(v)}</td><td>${group.length}</td><td>${[...new Set(group.map((x) => station(x.station)))].join(', ')}</td><td>${when(v)}</td><td>${group.reduce((n, x) => n + x.requested.length, 0)}</td><td>${btn('detail:' + v.id, 'Details', '', 'outline')}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}
function stationTable() {
  return `<h3 class="subhead">Kiosk performance</h3><div class="table"><table><thead><tr><th>Kiosk</th><th>Visits</th><th>Views</th><th>Leads</th><th>Requests</th><th>Last activity</th></tr></thead><tbody>${devices
    .map((d) => {
      let n = station(d.number),
        group = visits.filter((v) => station(v.station) === n),
        stats = group.filter((v) => v.kind === 'analytics'),
        contacts = group.filter((v) => v.kind === 'contact');
      return `<tr><td>${btn('station:' + n, 'Kiosk ' + n, 'monitor', 'outline')}</td><td>${stats.length}</td><td>${stats.reduce((n, v) => n + v.views.length, 0)}</td><td>${contactGroups(contacts).length}</td><td>${contacts.filter((v) => v.requested.length).length}</td><td>${group.length ? when(group[0]) : '—'}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}
const when = (v) => new Date(v.ts).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
function moduleReport() {
  const visits = statsRows();
  const rows = visitorTabs().map(({ name, title }) => {
    const counts = visits.map((v) => v.moduleOpens?.[name] || 0).filter((n) => n > 0);
    if (!counts.length) return '';
    return `<tr><td>${esc(title)}</td><td>${counts.length}</td><td>${counts.reduce((sum,n) => sum + n, 0)}</td></tr>`;
  }).join('');
  return rows ? `<h3 class="subhead">Module activity</h3>
    <div class="table"><table><thead><tr><th>Module</th><th>Visits</th><th>Opens</th></tr></thead><tbody>${rows}</tbody></table></div>` : '';
}
function report() {
  const l = leads(),
    total = statsRows().length,
    views = statsRows().flatMap((v) => v.views);
  const stats =
    page === 'leads'
      ? [
          ['Unique contacts', contactGroups(l).length],
          ['Visits with contact details', l.length],
          ['Material requests', l.filter((v) => v.requested.length).length],
        ]
      : [
          ['Tracked visits', total],
          ['Media views', views.length],
          ['Viewing time', time(views.reduce((n, x) => n + x.seconds, 0))],
        ];
  const data = new Map();
  for (let x of views) {
    let r = data.get(x.id) || { title: x.title, n: 0, t: 0 };
    r.n++;
    r.t += x.seconds;
    data.set(x.id, r);
  }
  $('#panel').innerHTML =
    `<div class="stationFilters">${page === 'leads' && studioUser.role === 'owner' && visits.some(v=>v.badge) ? '<button id="scanExport" type="button" class="btn outline">Export scans</button>' : ''}${btn('chooseStation:', 'All kiosks', '', !stationFilter ? 'dark' : 'outline')}${devices.map((d) => btn('chooseStation:' + station(d.number), 'Kiosk ' + station(d.number), '', stationFilter === station(d.number) ? 'dark' : 'outline')).join('')}</div><div class="stats">${stats.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>${page === 'analytics' && devices.length && !stationFilter ? stationTable() : ''}${page === 'analytics' ? moduleReport() + gamesReport() + productReport(views) + collectionReport(views) + '<h3 class="subhead">Media performance</h3>' : ''}${
      page === 'leads'
        ? l.length
          ? leadTable(l)
          : empty(
              'users',
              'No leads yet',
              'Leads appear here when a visitor checks in or requests material.',
            )
        : views.length
          ? `<div class="table"><table><thead><tr><th>Media</th><th>Views</th><th>Total time</th></tr></thead><tbody>${[
              ...data.values(),
            ]
              .sort((a, b) => b.n - a.n)
              .map((r) => `<tr><td>${esc(r.title)}</td><td>${r.n}</td><td>${time(r.t)}</td></tr>`)
              .join('')}</tbody></table></div>`
          : empty(
              'chart',
              'No views recorded',
              show.modules.analytics
                ? 'Start Booth2Lead Kiosk on the desktop and open a media item to record a view.'
                : 'Enable engagement analytics in Tracking settings.',
            )
    }`;
  const exportScans = $('#scanExport');
  if (exportScans) exportScans.onclick = async () => {
    if (!confirm('Export original badge scans for this show? Keep the CSV private.')) return;
    const slug = show.slug;
    try {
      const rows = await post('scan-archive', { slug });
      if (!rows.length) return notify('No archived scans for this show.');
      downloadRows([['Visit ID','Device','Scanned (UTC)','Original scan'],
        ...rows.map(([id,number,ts,raw])=>[id,number,new Date(ts).toISOString(),raw])],slug+'-scans.csv');
    } catch (error) { notify(error.message); }
  };
}
function exportCSV() {
  const rows = [
    [
      'Show',
      'Booth ID',
      'Booth',
      'Kiosk',
      'Visit ID',
      'Arrival (UTC)',
      'Last activity (UTC)',
      'Name',
      'Email',
      'Badge ID',
      'Content viewed',
      'Viewing time (s)',
      'Requested materials',
      'Contact consent',
      'Linked analytics',
      'View collections',
      'Request collections',
      'Products viewed',
      'Media viewed from product',
      'Requests from product',
      'Badge provider',
      'Badge status',
      'Provider ID',
      'Company',
      'Job title',
      'Phone',
      'Address',
      'City',
      'State',
      'Postal code',
      'Country',
      'Registration email',
      'Business card signup',
      'Contact form',
      'Show version at submission',
      'Consent checkbox confirmed at',
      'First name', 'Last name', 'Address line 2', 'Contact source',
      'Is user', 'Redeemed', 'Gift', 'Date', 'Time', 'Zone', 'Unix',
      'I agree', 'I agree text', 'I agree at (UTC)',
    ],
    ...leads().map((v) => {
      const profile = leadProfile(v);
      return [
        show.title,
        show.slug,
        v.booth ?? show.booth,
        station(v.station),
        v.id,
        new Date(v.start || v.ts).toISOString(),
        new Date(v.ts).toISOString(),
        v.name,
        v.email,
        v.badge,
        v.views.map((x) => x.title).join(' | '),
        v.views.reduce((n, x) => n + x.seconds, 0),
        v.requested.map((x) => x.title).join(' | '),
        v.consent,
        v.tracking,
        v.views.map((x) => x.collectionName || '').join(' | '),
        v.requested.map((x) => x.collectionName || '').join(' | '),
        (v.productViews || []).map((x) => x.productName).join(' | '),
        v.views.map((x) => x.productName || '').join(' | '),
        v.requested.map((x) => x.productName || '').join(' | '),
        providerTitle(v.badgeInfo?.provider),
        v.badgeInfo?.state,
        ...[
          'leadId',
          'company',
          'title',
          'phone',
          'address',
          'city',
          'state',
          'postal',
          'country',
          'email',
        ].map((k) => profile[k]),
        v.cardSignup ? 'Yes' : '',
        v.formStage,
        v.formVersion,
        v.consentSource,
        v.mmUser.first, v.mmUser.last, v.mmUser.address_2, v.contactSource,
        ...['is_user','is_redeem','gift','date','time','zone','unix'].map(k => v.mmUser[k]),
        agreementLabel(v), v.agreement?.text,
        v.agreement?.at ? new Date(v.agreement.at).toISOString() : '',
      ];
    }),
  ];
  downloadRows(rows, show.slug + '-leads.csv');
}
function downloadRows(rows, filename) {
  const csv = rows
    .map((r) =>
      r
        .map(
          (x) =>
            '"' +
            String(x ?? '')
              .replace(/^[\s]*[=+@-]/, (m) => "'" + m)
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function details(v) {
  const group = contactGroups(leads()).find((g) => g.includes(v)) || [v];
  const history =
    group.length > 1
      ? `<h4>Visit history · ${group.length}</h4><div class="visitHistory">${group.map((x) => btn('detail:' + x.id, when({ ts: x.start || x.ts }) + ' · Display ' + station(x.station) + ' · I agree ' + agreementLabel(x), '', x === v ? 'dark' : 'outline')).join('')}</div>`
      : '';
  dialog(
    'Lead details',
    `<div class="pad detail"><h3>${esc(v.name || 'Visitor')}</h3><p>${esc(v.email)} ${v.badge ? ' · Badge ' + esc(v.badge) : ''}</p>${history}${badgePanel(v)}<p><strong>I agree</strong> ${agreementLabel(v)}${v.agreement?.at ? ' · ' + when({ts:v.agreement.at}) : ''}</p>${v.agreement?.text ? `<small>${esc(v.agreement.text)}</small>` : ''}<small>Display ${station(v.station)} · ${when({ ts: v.start || v.ts })}</small><h4>Materials requested</h4>${v.requested.map((x) => `<p>${esc(x.title)}${x.kind === 'product' ? ' · Product' : x.productName || x.collectionName ? ' · ' + esc(x.productName || x.collectionName) : ''}</p>`).join('') || 'None'}${deliveryPanel(v)}${v.productViews?.length ? `<h4>Products viewed</h4>${v.productViews.map((x) => `<p>${esc(x.productName)}</p>`).join('')}` : ''}<h4>Activity</h4>${!v.tracking ? 'No linked analytics consent for this visit.' : v.views.map((x) => `<p>${esc(x.title)}${x.kind === 'product' ? ' · Product' : x.productName || x.collectionName ? ' · ' + esc(x.productName || x.collectionName) : ''} · ${time(x.seconds)} · ${new Date(x.at || v.ts).toLocaleTimeString('en-GB')}</p>`).join('') || 'No linked views'}<div class="foot">${btn('close', 'Done', '', 'dark')}</div></div>`,
  );
  if (v.consentSource === 'basket') {
    modal.querySelector('.detail h3').insertAdjacentHTML('afterend', '<p>Confirmed delivery of selected items only</p>');
  }
  if (v.formStage && !v.consent) {
    const note = v.formStage === 'basket' ? 'Requested items only' : 'Checked in using the notice';
    modal.querySelector('.detail h3').insertAdjacentHTML('afterend', `<p>${note} · No consent checkbox selected</p>`);
  }
  if (v.cardSignup) modal.querySelector('.detail h3').insertAdjacentHTML('afterend', '<p>Digital business card signup</p>');
  wireDelivery(v);
  wireBadgeRetry(v);
}
function options(m) {
  const idx = show.media.indexOf(m);
  dialog(
    m.title,
    `<div class="choices">${btn('view:' + m.id, 'Open media', 'eye') + btn('edit:' + m.id, 'Edit details', 'pencil') + btn('visibility:' + m.id, m.visible ? 'Hide from kiosk' : m.gamesOnly ? 'Show in gallery' : 'Show on kiosk', m.visible ? 'eye-off' : 'eye') + btn('up:' + m.id, 'Move earlier', 'arrow-up', '', idx ? '' : 'disabled') + btn('down:' + m.id, 'Move later', 'arrow-down', '', idx === show.media.length - 1 ? 'disabled' : '') + btn('remove:' + m.id, 'Remove from library', 'trash-2', 'danger')}</div>`,
    'narrow',
  );
}
async function changeMedia(action, m) {
  const list = [...show.media],
    idx = list.indexOf(m);
  if (idx < 0) return;
  if (action === 'visibility') list[idx] = { ...m, visible: !m.visible, gamesOnly: false };
  if (action === 'delete') list.splice(idx, 1);
  if (action === 'up' || action === 'down') {
    let target = idx + (action === 'up' ? -1 : 1);
    if (target >= 0 && target < list.length) [list[idx], list[target]] = [list[target], list[idx]];
  }
  const collections =
    action === 'delete'
      ? show.collections.map((g) => ({ ...g, items: g.items.filter((id) => id !== m.id) }))
      : show.collections;
  const next = { ...show, media: list, collections };
  if (action === 'delete' && show.games) {
    next.games = structuredClone(show.games);
    const pools = [next.games, ...Object.values(next.games.sources || {})];
    for (const pool of pools) if (pool.items) pool.items = pool.items.filter((id) => id !== m.id);
  }
  if (action === 'delete')
    next.products = (show.products || []).map((p) => ({ ...p, items: p.items.filter((id) => id !== m.id) }));
  if (action === 'delete' && show.attract?.mediaId === m.id)
    next.attract = { ...show.attract, mediaId: '', mode: 'welcome' };
  if (action === 'delete' && show.branding?.backgroundMediaId === m.id)
    next.branding = { ...show.branding, backgroundMediaId: '', backgroundDim: 0 };
  await save(next, 'Library updated');
}
function help() {
  dialog(
    'Quick guide',
    `<div class="pad detail"><h3>1. Set up a show</h3><p>Open Shows to create or switch events. Add media and group items in Collections. One item can appear in multiple collections. All screens at the booth share the same content. Use collections to filter products and media. The media availability switch controls unassigned files. In Product pages, add product details, link materials and choose the first tab. Only tabs with content are shown. In Games, pick photos for each game or use Random from Media. Choose a deck size for Match cards. Play 21 against the dealer without betting. Set the layout, logo, welcome background, colors and fonts in Branding. Preview shows unsaved branding. Save changes to update the visitor screens. Use Attract loop to set the inactivity timeout, idle video and tap action. Open Modules for Survey, Games, Visitor check-in, Badge scanner and Basket &amp; Email. In Visitor check-in, choose whether to ask for details at entry, on Send, or both. Each step has its own options for name, consent and linking views. Turning a module off keeps its saved settings. Manage tracking in Analytics.</p><h3>2. Test your kiosk</h3><p>Preview opens a test session without recording visits. On each Windows display, start Booth2Lead Kiosk from its desktop shortcut. It opens Google Chrome in kiosk mode. Find the six-character code below the show name. Copy it for staff and use it to connect each display. The same code unlocks staff controls and confirms removal from a display. Open Sync status to see device slots, disconnect devices or create a new code. A new code keeps connected devices running. At startup, choose a saved show and tap Next or enter a new code. Live visits are recorded there. In Media, select a collection on the left and a file type on the right. Use ALL on either side to clear that filter. In the basket, Send opens the contact form. Use Edit basket to review the selection before submitting.</p><h3>3. Follow up</h3><p>Open Leads to review requested items and export CSV. Choose staff follow-up or automatic email in Basket &amp; Email. Automatic email requires a configured server. Open a visit in Leads to copy or revoke a private link.</p><h3>Kiosk sync</h3><p>Open the visitor app while connected. Use the same show code on all displays. The small number in the bottom corner identifies the device in Sync status. On the welcome screen or attract video, press F4 and enter the current show code to choose another show. For staff controls, hold the top left corner for four seconds or press Ctrl + Alt + S and enter the same code. Offline displays use the last synced code. Visits sync with the server automatically. Keep the browser data until sync finishes. Use a dedicated visitor screen. Full screen does not lock the operating system.</p><div class="foot">${btn('close', 'Got it', '', 'primary')}</div></div>`,
  );
}
function collectionReport(views) {
  const tree = collectionTree(show.collections);
  const rows = new Map(
    show.collections.map((g) => [g.id, { title: tree.label(g.id), views: 0, seconds: 0, requests: 0 }]),
  );
  function getRow(x) {
    const id = x.collectionId ?? 'legacy';
    if (!rows.has(id))
      rows.set(id, { title: x.collectionName || 'Earlier visits', views: 0, seconds: 0, requests: 0 });
    return rows.get(id);
  }
  for (const x of views) {
    if (x.productId && !x.collectionId) continue;
    const r = getRow(x);
    r.views++;
    r.seconds += x.seconds;
  }
  for (const v of statsRows())
    for (const x of v.requestSources || []) if (!x.productId || x.collectionId) getRow(x).requests++;
  if (!rows.size) return '';
  return `<h3 class="subhead">Collection performance</h3><div class="table"><table><thead><tr><th>Collection</th><th>Views</th><th>Time spent</th><th>Items requested</th></tr></thead><tbody>${[
    ...rows.values(),
  ]
    .sort((a, b) => b.views - a.views)
    .map(
      (r) =>
        `<tr><td>${esc(r.title)}</td><td>${r.views}</td><td>${time(r.seconds)}</td><td>${r.requests}</td></tr>`,
    )
    .join('')}</tbody></table></div>`;
}
function startPreview() {
  sampleObserver?.disconnect();
  closeDialog();
  previewData = { brand: brandDraft, games: gameDraft, loop: loopDraft };
  preview = true;
  brokenClip = '';
  returnToIdle();
}
function choosePreview() {
  if (page === 'survey') return previewSurvey();
  if (page === 'games') {
    try {
      validateGames(gameDraft);
    } catch (err) {
      return notify(err.message);
    }
  }
  if (
    page === 'attract' &&
    (!$('#loopForm').reportValidity() || (loopDraft.mode === 'video' && !loopSource(loopDraft, show.media)))
  )
    return notify('Set a valid timer and choose a video.');
  if (page === 'branding' && (!$('#brandForm').reportValidity() || $('#readability').textContent))
    return notify('Check your colors before previewing.');
  startPreview();
}
// Branding is scoped to one show. Keep drafts local until the exhibitor saves.
// Only machine-generated identifiers enter CSS. Font display names stay in the editor.
const fontUploads = new Map();
function fontChoices(b, role) {
  const options = (rows) =>
    rows
      .map(([id, name]) => `<option value="${id}" ${b[role] === id ? 'selected' : ''}>${esc(name)}</option>`)
      .join('');
  return (
    `<optgroup label="Standard fonts">${options(Object.entries(schema.branding.fonts))}</optgroup>` +
    (b.customFonts.length
      ? `<optgroup label="Custom fonts">${options(b.customFonts.map((f) => [f.id, f.name]))}</optgroup>`
      : '')
  );
}
function bindCustomFonts(form, b, paint) {
  const roles = Object.keys(schema.branding.typography);
  const files = $('#fontFiles'),
    list = $('#fontList'),
    error = $('#fontError');
  function refreshFonts() {
    for (const role of roles) form.elements[role].innerHTML = fontChoices(b, role);
    list.innerHTML = b.customFonts
      .map(
        (f) =>
          `<div><span>${esc(f.name)}</span><button type="button" class="btn ib" data-remove-font="${f.id}" aria-label="Remove ${esc(f.name)}" title="Remove font">${icon('trash-2', 16)}</button></div>`,
      )
      .join('');
  }
  list.onclick = (e) => {
    const id = e.target.closest('[data-remove-font]')?.dataset.removeFont;
    if (!id) return;
    if (fontUploads.has(id)) {
      URL.revokeObjectURL(b.customFonts.find((f) => f.id === id).src);
      fontUploads.delete(id);
    }
    b.customFonts = b.customFonts.filter((f) => f.id !== id);
    for (const role of roles) if (b[role] === id) b[role] = 'inter';
    error.textContent = '';
    refreshFonts();
    paint();
  };
  files.onchange = async () => {
    const chosen = Array.from(files.files);
    files.value = '';
    const failed = [];
    files.disabled = true;
    $('#saveBrand').disabled = true;
    for (const file of chosen) {
      const name = file.name.replace(/\.[^.]+$/, '').trim();
      try {
        if (!name || !/\.(woff2?|ttf|otf)$/i.test(file.name) || file.size > 5242880)
          throw Error('Invalid format or size.');
        if (b.customFonts.some((f) => f.name.toLowerCase() === name.toLowerCase()))
          throw Error('Already added.');
        const id = 'cf-' + crypto.randomUUID().replaceAll('-', '');
        const test = new FontFace(id, await file.arrayBuffer());
        await test.load();
        if (!form.isConnected) return;
        fontUploads.set(id, file);
        b.customFonts = [...b.customFonts, { id, name, src: URL.createObjectURL(file) }];
      } catch (err) {
        failed.push(file.name + ' — ' + (err.name === 'Error' ? err.message : 'Could not open this font.'));
      }
    }
    if (!form.isConnected) return;
    files.disabled = false;
    error.textContent = failed.join(' ');
    refreshFonts();
    paint();
  };
  refreshFonts();
}

let brandDraft, logoUpload, backgroundUpload, sampleObserver;
function releaseBrand() {
  sampleObserver?.disconnect();
  if (logoUpload) URL.revokeObjectURL(brandDraft.logo);
  if (backgroundUpload) URL.revokeObjectURL(brandDraft.backgroundImage);
  for (const f of brandDraft?.customFonts || []) if (fontUploads.has(f.id)) URL.revokeObjectURL(f.src);
  fontUploads.clear();
  brandDraft = logoUpload = backgroundUpload = sampleObserver = null;
}
function branding() {
  const { layouts, colors, palettes } = schema.branding;
  const b = (brandDraft ||= brandFor(show));
  const keys = Object.keys(colors);
  $('#panel').innerHTML = `<form id="brandForm"><div class="panel brandControls">
    <fieldset><legend>Layout</legend><div class="templates">${Object.entries(layouts)
      .map(
        ([id, label]) =>
          `<label><input type="radio" name="layout" value="${id}" ${b.layout === id ? 'checked' : ''}><span><i class="sample-${id}"><b></b></i>${esc(label)}</span></label>`,
      )
      .join('')}</div></fieldset>
    <fieldset><legend>Company logo</legend><div class="logoUpload"><div id="markSample"></div><div>
    <label class="btn outline">${icon('cloud-upload', 17)}<span id="logoAction"></span><input type="file" id="logoFile" accept="image/png,image/jpeg,image/webp" aria-label="Company logo"></label>
    <small>PNG, JPG or WebP · up to 5 MB</small></div>${ib('clearLogo', 'trash-2', 'Remove logo')}</div><p class="error" role="alert" id="logoError"></p></fieldset>
    <fieldset class="backgroundField"><legend>Background image</legend>
    <div class="logoUpload"><div id="backSample"></div><div class="backgroundActions">
      <label class="btn outline">${icon('cloud-upload', 16)}<span id="backAction">Upload</span><input type="file" id="backFile" accept="image/png,image/jpeg,image/webp" aria-label="Upload background image"></label>
      <button type="button" class="textbtn" id="mediaBackground">${icon('images', 16)}From Media</button>
    </div>${ib('clearBackground', 'trash-2', 'Remove background image')}</div>
    <small id="backNote"></small>
    <label class="backgroundDim" hidden>Dim image<input id="backDim" type="range" min="0" max="90" step="1" value="${b.backgroundDim}" aria-label="Dim image"><output for="backDim"></output></label>
    <p id="backError" class="error" role="alert"></p></fieldset>
    <fieldset><legend>Colors</legend><div class="presetRow">${Object.entries(palettes)
      .map(
        ([name, p]) =>
          `<button type="button" aria-label="${name} palette" title="${name}" data-palette="${name}">${p.map((hex) => `<i style="background:${hex}"></i>`).join('')}</button>`,
      )
      .join('')}</div>
    <div class="colorFields">${Object.entries(colors)
      .map(
        ([key, label]) =>
          `<div><label for="hex-${key}">${esc(label)}</label><div><input type="color" aria-label="${esc(label)} picker" name="${key}" value="${b[key]}"><input id="hex-${key}" type="text" spellcheck="false" value="${b[key].toUpperCase()}" maxlength="7" required pattern="#?[0-9a-fA-F]{6}" title="Use a six-digit hex color"></div></div>`,
      )
      .join('')}</div>
    <p class="error" id="readability" role="alert"></p></fieldset>
    <fieldset><legend>Typography</legend>${Object.entries(schema.branding.typography)
      .map(
        ([role, title]) =>
          `<label class="field">${esc(title)}<select name="${role}" class="stationSelect"></select></label>`,
      )
      .join('')}</fieldset>
    <fieldset><legend>Custom fonts</legend>
    <div id="fontList"></div>
    <label class="btn outline fontButton">${icon('cloud-upload', 17)}Add fonts<input type="file" id="fontFiles" multiple accept=".woff2,.woff,.ttf,.otf" aria-label="Add fonts"></label>
    <small class="fontNote">WOFF2, WOFF, TTF or OTF · up to 5 MB each. Use fonts licensed for web and offline display.</small><p id="fontError" class="error" role="alert"></p></fieldset>
    </div><div class="brandPreview">
    <div class="sampleHeading"><strong>Live preview</strong><div class="seg"><button type="button" class="btn chosen" data-screen="welcome">Welcome</button><button type="button" class="btn" data-screen="browse">Browse</button></div></div>
    <div class="mock" inert><iframe title="Visitor screen preview" tabindex="-1"></iframe></div>
    <div class="brandFoot"><small id="brandState" role="status"></small>${btn('revertBrand', 'Reset changes', 'refresh-cw', 'textbtn')}</div>
    <p class="error" role="alert" id="saveError"></p>
    </div></form>`;
  const form = $('#brandForm'),
    a = form.elements,
    frame = $('.mock iframe');
  let browse = false;
  const welcomeItems = showCatalog(show).items;
  function renderSample() {
    if (!frame.contentDocument?.body) return;
    frame.contentDocument.body.innerHTML = visitorScreen(show, b, true, browse);
    paintBrand(frame.contentDocument.body.firstElementChild, b);
  }
  frame.onload = renderSample;
  frame.srcdoc =
    '<!DOCTYPE html><html lang="en"><head><link rel="stylesheet" href="./style.css"><style>body { overflow:hidden }</style></head><body></body></html>';
  sampleObserver?.disconnect();
  sampleObserver = new ResizeObserver(
    ([entry]) => (frame.style.transform = 'scale(' + entry.contentRect.width / 1280 + ')'),
  );
  sampleObserver.observe($('.mock'));
  function paint() {
    const sample = frame.contentDocument?.querySelector('.kiosk');
    if (sample) paintBrand(sample, b);
    const dirty = JSON.stringify(brandFor(show)) !== JSON.stringify(b);
    $('#brandState').textContent = dirty ? 'Unsaved changes' : 'Using saved branding';
    $('[data-act="revertBrand"]').disabled = !dirty;
    $('#readability').textContent =
      contrast(b.ink, b.background) < 4.5 ? 'Choose more contrast between the text and background.' : '';
    $('#saveBrand').disabled =
      !dirty || $('#fontFiles').disabled || !!$('#readability').textContent || !form.checkValidity();
    $('#saveError').textContent = '';
    form.querySelectorAll('[data-palette]').forEach((el) =>
      el.setAttribute(
        'aria-pressed',
        keys.every((k, i) => palettes[el.dataset.palette][i] === b[k]),
      ),
    );
    const mark = $('#markSample');
    mark.style.background = b.background;
    mark.style.color = onColor(b.accent);
    mark.innerHTML = b.logo
      ? `<img alt="Current logo" src="${esc(b.logo)}">`
      : `<b style="background:${b.accent}">${esc(titleFor(show))}</b>`;
    $('#logoAction').textContent = b.logo ? 'Replace logo' : 'Upload logo';
    $('[data-act="clearLogo"]').hidden = !b.logo;
    const photo = backgroundFor(b, show.media);
    const samplePhoto = $('#backSample');
    if (samplePhoto.dataset.photo !== photo) {
      samplePhoto.dataset.photo = photo;
      samplePhoto.innerHTML = photo
        ? `<img src="${esc(photo)}" alt="Current background image">`
        : icon('image', 24);
    }
    $('#backAction').textContent = photo ? 'Replace' : 'Upload';
    $('[data-act="clearBackground"]').hidden = !photo;
    $('.backgroundDim').hidden = !photo;
    $('#backDim').value = b.backgroundDim;
    $('.backgroundDim output').textContent = b.backgroundDim + '%';
    const note = $('#backNote');
    note.textContent = !photo
      ? 'Welcome screen · PNG, JPG or WebP'
      : b.backgroundMediaId && !backgroundFor(b, welcomeItems)
        ? 'Hidden in Media. Showing the default image.'
        : {
            studio: 'Welcome screen · Right panel',
            gallery: 'Welcome screen · Top banner',
            spotlight: 'Welcome screen · Full background',
            showcase: 'Welcome screen · Behind the cards',
          }[b.layout];
    if (sample) sample.querySelector('.kbrand').innerHTML = signature(show, b);
  }
  $('#brandForm')
    .querySelectorAll('[data-screen]')
    .forEach(
      (el) =>
        (el.onclick = () => {
          browse = el.dataset.screen === 'browse';
          form.querySelectorAll('[data-screen]').forEach((btn) => btn.classList.toggle('chosen', btn === el));
          renderSample();
        }),
    );
  for (const k of keys) {
    const hex = $('#hex-' + k);
    a[k].oninput = () => {
      b[k] = a[k].value;
      hex.value = b[k].toUpperCase();
      paint();
    };
    hex.oninput = () => {
      if (hex.validity.valid) a[k].value = b[k] = '#' + hex.value.replace('#', '').toLowerCase();
      paint();
    };
    hex.onblur = () => {
      if (hex.validity.valid) hex.value = b[k].toUpperCase();
    };
  }
  form.querySelectorAll('[data-palette]').forEach(
    (el) =>
      (el.onclick = () => {
        keys.forEach((k, i) => {
          a[k].value = b[k] = palettes[el.dataset.palette][i];
          $('#hex-' + k).value = b[k].toUpperCase();
        });
        paint();
      }),
  );
  form.querySelectorAll('[name="layout"]').forEach(
    (el) =>
      (el.onchange = () => {
        b.layout = a.layout.value;
        renderSample();
        paint();
      }),
  );
  for (const role of Object.keys(schema.branding.typography))
    a[role].onchange = () => {
      b[role] = a[role].value;
      paint();
    };
  bindCustomFonts(form, b, paint);
  function setBackground(file = null, id = '') {
    if (backgroundUpload) URL.revokeObjectURL(b.backgroundImage);
    backgroundUpload = file;
    b.backgroundImage = file ? URL.createObjectURL(file) : '';
    b.backgroundMediaId = id;
    if (!file && !id) b.backgroundDim = 0;
    $('#backError').textContent = '';
    if (browse) form.querySelector('[data-screen="welcome"]').click();
    else renderSample();
    paint();
  }
  $('#mediaBackground').onclick = () => {
    const photos = welcomeItems.filter((m) => m.type === 'image');
    pickMediaImages(
      'Background image',
      photos,
      photos.some((m) => m.id === b.backgroundMediaId) ? [b.backgroundMediaId] : [],
      (ids) => setBackground(null, [...ids][0]),
      true,
    );
  };
  $('[data-act="clearBackground"]').onclick = () => setBackground();
  $('#backDim').oninput = (e) => {
    b.backgroundDim = Number(e.target.value);
    if (browse) form.querySelector('[data-screen="welcome"]').click();
    paint();
  };
  function changeLogo(file) {
    if (logoUpload) URL.revokeObjectURL(b.logo);
    logoUpload = file;
    b.logo = file ? URL.createObjectURL(file) : '';
    $('#logoError').textContent = '';
    paint();
  }
  $('[data-act="clearLogo"]').onclick = () => changeLogo(null);
  $('[data-act="revertBrand"]').onclick = () => {
    releaseBrand();
    branding();
  };
  function imageUpload(input, limit, onSelect, errorLabel) {
    input.onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > limit * 1024 * 1024)
          throw Error();
        const bitmap = await createImageBitmap(file);
        bitmap.close();
        if (form.isConnected) onSelect(file);
      } catch {
        if (form.isConnected)
          errorLabel.textContent = 'Select a valid PNG, JPG or WebP image up to ' + limit + ' MB.';
      }
    };
  }
  imageUpload($('#logoFile'), 5, changeLogo, $('#logoError'));
  imageUpload($('#backFile'), 100, setBackground, $('#backError'));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const saveBtn = $('#saveBrand');
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    form.inert = true;
    const original = show;
    const { accent, ...branding } = b;
    try {
      branding.customFonts = [];
      for (const f of b.customFonts) {
        if (!fontUploads.has(f.id)) {
          branding.customFonts.push(f);
          continue;
        }
        const data = new FormData();
        data.append('font', fontUploads.get(f.id));
        const result = await post('font', data);
        branding.customFonts.push({ ...f, src: result.src });
      }
      for (const [key, asset] of [
        ['logo', logoUpload],
        ['backgroundImage', backgroundUpload],
      ]) {
        if (!asset) continue;
        const data = new FormData();
        data.append('media', asset);
        const file = await post('upload', data);
        if (file.type !== 'image') throw Error('Choose an image for branding.');
        branding[key] = file.src;
      }
      if (form.isConnected && original === show)
        await save({ ...original, accent, branding }, 'Branding saved');
    } catch (err) {
      if (form.isConnected) $('#saveError').textContent = err.message;
    } finally {
      form.inert = false;
      saveBtn.disabled = false;
    }
  };
  paint();
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const [a, id] = b.dataset.act.split(':'),
    m = show?.media.find((x) => x.id === id);
  try {
    if (collectionWrite) await collectionWrite;
    switch (a) {
      case 'menu':
        $('.shell').classList.toggle('open');
        break;
      case 'siteInbox':
        await siteMessages();
        break;
      case 'workspace':
        location.assign('./studio.php');
        break;
      case 'signout':
        await post('logout', {});
        localStorage.removeItem('studio.show.' + studioUser.companyId);
        localStorage.setItem('studio.logout', String(Date.now()));
        location.replace('./studio.php');
        break;
      case 'duplicate':
        showForm(true, shows.find((s) => s.slug === id));
        break;
      case 'showPreview':
        selectShow(shows.find((s) => s.slug === id));
        page = 'library';
        previewFromWorkspace = true;
        choosePreview();
        break;
      case 'switch':
        switcher();
        break;
      case 'create':
        showForm(true);
        break;
      case 'show':
        closeDialog();
        selectShow(shows.find((s) => s.slug === id));
        await go('library');
        break;
      case 'page':
        await go(id);
        break;
      case 'help':
        help();
        break;
      case 'layout':
        layout = id;
        tiles();
        break;
      case 'filter':
        filter = id;
        tiles();
        break;
      case 'reset':
        filter = 'all';
        search = '';
        library();
        break;
      case 'firstTab':
        await save({ ...show, firstTab: id }, 'First tab updated');
        break;
      case 'importCSV':
        openImport(page === 'products' ? 'products' : 'media');
        break;
      case 'productAdd':
      case 'productEdit':
      case 'productUp':
      case 'productDown':
      case 'productToggle':
      case 'productRemove':
      case 'productDelete':
        await changeProduct(a, id);
        break;
      case 'groupOpen':
        closeDialog();
        openCollection(id);
        break;
      case 'groupAdd':
        collectionForm(null, id || '');
        break;
      case 'groupEdit':
        collectionForm(groupOf(id));
        break;
      case 'groupUp':
      case 'groupDown':
      case 'groupVisibility':
      case 'groupDelete':
      case 'groupRemove':
        await changeGroup(a, id);
        break;
      case 'add':
        mediaForm();
        break;
      case 'edit':
        mediaForm(m);
        break;
      case 'actions':
        options(m);
        break;
      case 'visibility':
      case 'delete':
      case 'up':
      case 'down':
        await changeMedia(a, m);
        break;
      case 'remove':
        dialog(
          'Remove this item?',
          `<div class="pad"><p>“${esc(m.title)}” will be removed from this show. Previous leads will remain.</p><div class="foot">${btn('close', 'Cancel', '', 'outline') + btn('delete:' + id, 'Remove', 'trash-2', 'dark')}</div></div>`,
        );
        break;
      case 'chooseStation':
        stationFilter = id;
        draw();
        break;
      case 'station':
        stationFilter = id;
        page = 'leads';
        draw();
        break;
      case 'trackingSettings':
        analyticsSettings();
        break;
      case 'refresh':
        await go(page);
        break;
      case 'export':
        exportCSV();
        break;
      case 'detail':
        details(visits.find((v) => v.id === id));
        break;
      case 'newCode':
        confirmNewCode();
        break;
      case 'copyCode':
        await navigator.clipboard.writeText(show.showCode);
        notify('Show code copied');
        break;
      case 'preview':
        choosePreview();
        break;
      case 'exitpreview':
        finish(false, true);
        preview = false;
        if (previewFromWorkspace) {
          previewFromWorkspace = false;
          await workspaceHome();
        } else draw();
        if (document.fullscreenElement) await document.exitFullscreen();
        break;
    }
  } catch (err) {
    notify(err.message);
  }
});
window.addEventListener('focus', async () => {
  if (!preview && show && ['leads', 'analytics'].includes(page))
    try {
      await visitList();
      report();
    } catch {}
});

(async () => {
  try {
    const session = await api('./api.php?op=account');
    studioUser = session.account;
    [schema, icons] = await Promise.all([api('schema.json'), api('assets/icons.json')]);
    if (!studioUser) {
      signInScreen(session);
      return;
    }
    shows = await api('./api.php');
    for (const m of schema.modules) pages[m.name] = [m.title, m.icon];
    await restoreEditor();
    window.addEventListener('popstate', () => restoreEditor().catch((err) => notify(err.message)));
  } catch (err) {
    startupError(err);
  }
})();
