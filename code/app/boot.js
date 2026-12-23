'use strict';
const shellRevision = 'display-80';
const postVisitor = (action, body, d = device) =>
  api(BoothSync.service(action, d), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Booth': '1',
      ...(d && body.slug ? BoothSync.headers(body.slug, d) : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6500),
  });
let connecting = false,
  checking = false,
  reporting = false,
  connected = false,
  reportTimer,
  content = 'ready',
  lastSync = 0,
  dataConfirmed = false,
  target = 0,
  staged = null,
  holdTimer;
let locked = false, refreshing = false, removing = false;
let repairCache = false;
let updateOnStart = true;
function isDesktopDevice() {
  // Keep Windows touch displays on the desktop default. iPadOS can report MacIntel.
  return !(navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
}
// Paths preselect a local entry. A URL alone cannot grant access or supply its key.
const appHome = new URL('./app/', document.baseURI);
const localRefreshKeys = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) &&
  document.documentElement.hasAttribute('data-dev-keys');
const desktopLaunch = (() => {
  if (window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches) return true;
  const hint = location.hash === '#desktop';
  try {
    if (hint) sessionStorage.setItem('b2l-desktop', '1');
    return hint || sessionStorage.getItem('b2l-desktop') === '1';
  } catch { return hint; }
})();
// A legacy service worker can serve this shell without an HTTP redirect.
const oldHome = new URL('../pwa/', appHome);
if (location.pathname.startsWith(oldHome.pathname)) {
  const suffix = location.pathname.slice(oldHome.pathname.length);
  const path = !suffix || suffix === 'index.php' ? appHome.pathname : BoothSync.showPath(location.pathname);
  history.replaceState(null, '', path);
}
function rememberDisplay(uuid = '', url = '', query = '') {
  const page = new URL(appHome);
  const name = 'b2l_display' + (page.port ? '_' + page.port : '');
  const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uuid) ? uuid : '';
  try {
    const prefix = name + '=';
    const saved = document.cookie.split(/;\s*/).find((c) => c.startsWith(prefix))?.slice(prefix.length) || '';
    if (saved !== id) {
      document.cookie = prefix + id + '; Path=' + page.pathname + '; SameSite=Strict; Max-Age=' +
        (id ? 31536000 : 0) + (page.protocol === 'https:' ? '; Secure' : '');
    }
  } catch {
    // Cookie restrictions must not prevent an already-paired display from starting.
  }
  if (id && url) page.pathname = BoothSync.showPath(url);
  page.search = query;
  try {
    if (location.href !== page.href) history.replaceState(null, '', page.href);
  } catch {
    // A restricted web view can still display its saved show.
  }
}
async function lockDisplay(err) {
  if ((!err.blocked && !err.disconnected) || locked || removing) return;
  locked = true;
  if (device.dualMode) secondScreen.close();
  $('#staffGate')?.close();
  $('#removeDialog')?.close();
  connected = false;
  device.blocked = !!err.blocked;
  device.approved = false;
  updateDisplayInfo();
  rememberDisplay();
  if (visitorNav.current) finish(false, true);
  closeDialog();
  const message = err.blocked ? 'Display blocked. Contact the show organizer.' :
    'Device disconnected. Enter the current show code to reconnect.';
  root.innerHTML = `<section id="pair"><div class="pairCard"><p role="status">${message}</p>
    <button type="button" id="showMenu" class="btn primary">Choose a show</button></div></section>`;
  await BoothSync.mark(key, device);
  $('#showMenu').onclick = changeShow;
}
async function checkUnlock() {
  if (!device.blocked || !navigator.onLine) return;
  try {
    const response = await postVisitor('register', { slug: key, uuid: device.uuid });
    if (response.state === 'approved') {
      device.blocked = false;
      device.approved = true;
      await BoothSync.mark(key, device);
      location.reload();
    }
  } catch {}
}
const running = () => !locked && !removing && !!key && !!show && !!device?.approved && !connecting;
const staffOpen = () => !!$('#cacheState');
const betweenVisits = () => !$('#staffGate') && !session && !surveyRun?.active && (!modal.open || staffOpen()) && !$('#pair');
const when = (stamp) => (stamp ? new Date(stamp * 1000).toLocaleString() : 'Awaiting confirmation');
function syncState() {
  const phone = $('#modal .phoneStart');
  if (phone) phone.hidden = !online || !navigator.onLine;
  const count = uploadCount(pending);
  const reachable = online && navigator.onLine;
  if (!reachable || count || localError || uploadError) dataConfirmed = false;
  const box = $('#cacheState');
  if (!box || !show) return;
  const data = localError ? { text: 'Check device storage', tone: 'waiting' }
    : uploadLabel(count, { connected: reachable, confirmed: dataConfirmed, sending: syncing, failed: uploadError });
  const details = [
    [pending.leads, 'lead'], [pending.analytics, 'analytics record'],
    [pending.surveys, 'survey response'], [pending.prizes, 'prize claim'], [pending.scores, 'score'],
  ].filter(([n]) => n).map(([n, label]) => n + ' ' + label + (n === 1 ? '' : 's')).join(' · ');
  const text =
    content === 'failed'
      ? 'Update incomplete'
      : content === 'downloading'
        ? 'Downloading…'
        : target > show.version
          ? 'Update available'
          : 'Saved on this display';
  box.innerHTML = `<div class="displayConnection"><b>${esc(show.title)}</b><span>${online && navigator.onLine ? 'Connected' : 'Offline'}</span></div>
 <div><strong class="uploadLabel" data-state="${data.tone}">${data.text}</strong>
 ${count ? `<small>${details}${uploadError ? ' · Will retry automatically' : ''}</small>` : ''}
 <small>${lastSync ? 'Last server confirmation · ' + esc(when(lastSync)) : 'Awaiting server confirmation'}</small></div>
 <div><strong>Content · ${text}</strong><small>Displaying v${show.version}${target ? ' · Server v' + target : ''}</small><small>Saved · ${esc(when(show.savedAt))} · App v${shellRevision.split('-').pop()}</small></div>`;
  const copies = $('#localScans');
  if (copies && device && key) BoothSync.scanCount(key,device.uuid).then(count => {
    copies.hidden = !count;
    copies.textContent = 'Export local scans (' + count + ')';
  }).catch(()=>{ copies.hidden = true; });
  $('#removeShow').disabled = checking || refreshing || localError;
  $('#refreshApp').disabled = checking || refreshing || localError;
  $('#manualSync').disabled = checking || refreshing;
  $('#changeShow').disabled = checking || syncing || refreshing || localError;
  $('#manualSync').textContent = checking ? 'Syncing…' : 'Sync with server';
}
let checkOnReport = false;
function scheduleReport() {
  clearTimeout(reportTimer);
  reportTimer = setTimeout(reportStatus, 400);
}
async function reportStatus() {
  if (!running() || !navigator.onLine) return;
  if (reporting) {
    scheduleReport();
    return;
  }
  reporting = true;
  const slug = key;
  try {
    await updatePending(slug);
    const report = {
      slug,
      device: device.uuid,
      version: show.version,
      content,
      ...pending,
      dataError: localError || uploadError,
    };
    const result = await postVisitor('status', report);
    if (result.staffRevision) await syncStaffCode(slug, device, result.staffRevision);
    if (key !== slug) return;
    online = true;
    target = result.version;
    if (checkOnReport) {
      checkOnReport = false;
      if (betweenVisits() && (repairCache || show.shellRevision !== shellRevision || target !== show.version))
        updateContent();
    }
    await updatePending(slug);
    dataConfirmed = !!result.dataSyncedAt && !uploadCount(pending);
    if (dataConfirmed) {
      lastSync = result.dataSyncedAt;
      await BoothSync.saveSync(slug, lastSync);
    }
  } catch (err) {
    online = false;
    if (slug === key) await lockDisplay(err);
  } finally {
    reporting = false;
    syncState();
  }
}
async function workerReady() {
  if (!('serviceWorker' in navigator) || !('caches' in window))
    throw Error('Use HTTPS or localhost to enable offline storage.');
  const script = new URL('./sw.js', appHome);
  let reg = await navigator.serviceWorker.getRegistration(location.href);
  if (reg?.active?.scriptURL === script.href) return;
  reg = await navigator.serviceWorker.register(script, { updateViaCache: 'none' });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error('Offline setup timed out. Check your connection and retry.')),
      20000,
    );
    const check = () => {
      if (reg.active?.state === 'activated') {
        clearTimeout(timer);
        resolve();
      } else if (!reg.installing && !reg.waiting && !reg.active) {
        clearTimeout(timer);
        reject(Error('Could not save the app for offline use. Please retry.'));
      }
    };
    for (const worker of [reg.installing, reg.waiting, reg.active])
      worker?.addEventListener('statechange', check);
    check();
  });
}
const prepareWorker = () => workerReady().then(() => true, (err) => err);
let worker = prepareWorker();
async function verifyOfflineApp(refresh = false, startup = false) {
  const registration = await navigator.serviceWorker.getRegistration(appHome.href);
  if (!registration?.active) throw Error('App not installed.');
  const { port1, port2 } = new MessageChannel();
  let timer;
  try {
    const ok = await new Promise((resolve) => {
      timer = setTimeout(() => resolve(false), 20000);
      port1.onmessage = (e) => {
        if (startup && e.data === 'updating-app') return showUpdateRing();
        resolve(startup ? (/^display-\d+$/.test(e.data) && e.data) : e.data === true);
      };
      registration.active.postMessage(startup ? 'check-startup-app' :
        refresh ? 'refresh-offline-app' : 'check-offline-app', [port2]);
    });
    if (!ok) throw Error('Offline app incomplete.');
    return ok;
  } finally {
    clearTimeout(timer);
    port1.close();
  }
}
async function refreshAppFiles(startup = false) {
  const ready = await worker;
  if (ready !== true) throw ready;
  const reg = await navigator.serviceWorker.getRegistration(appHome.href);
  const before = reg.active;
  await reg.update();
  const candidate = reg.installing || reg.waiting || reg.active;
  if (startup && (before !== candidate || candidate.state !== 'activated')) showUpdateRing();
  if (candidate.state !== 'activated') {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(false), 30000);
      function finish(ok) {
        clearTimeout(timeout);
        candidate.removeEventListener('statechange', check);
        if (ok) resolve();
        else reject(Error('App update incomplete.'));
      }
      function check() {
        if (candidate.state === 'activated') finish(true);
        if (candidate.state === 'redundant') finish(false);
      }
      candidate.addEventListener('statechange', check);
      check();
    });
  }
  // A newly activated worker already fetched its whole shell at install time.
  return verifyOfflineApp(before === reg.active, startup);
}
async function cachedFilesPresent(snapshot) {
  if (!Array.isArray(snapshot.cachedFiles)) return false;
  try {
    const available = new Set();
    const names = new Set(snapshot.cachedFiles.map(url =>
      new URL(url).searchParams.has('b2lShow') ? BoothSync.cacheName(snapshot.previousCache || snapshot.slug) : 'b2l-kiosk-v1'));
    for (const name of names)
      for (const item of await (await caches.open(name)).keys()) available.add(item.url);
    return snapshot.cachedFiles.every(url => available.has(url));
  } catch {
    return false;
  }
}
async function saveOffline(s, credentials = device, setup = null) {
  const ready = await worker;
  if (ready !== true) throw ready;
  const cache = await caches.open(BoothSync.cacheName(s.slug));
  const previous = credentials?.previousCache && credentials.previousCache !== s.slug
    ? await caches.open(BoothSync.cacheName(credentials.previousCache)) : null;
  const pdf = s.media.some((m) => m.type === 'pdf') ? await api('./pdf-assets.json') : [];
  const library = pdf.length ? await caches.open('b2l-kiosk-v1') : null;
  const files = new Map();
  for (const path of pdf) {
    const url = new URL(path, document.baseURI).href;
    files.set(url, { url, store: library });
  }
  // Mark only visitor assets, never the editor data, show code, links or PDF.js runtime.
  const snapshot = structuredClone(s);
  function asset(record, field) {
    if (!record?.[field]) return;
    const upload = record[field].startsWith('api.php?file=');
    const base = upload && credentials.url ? new URL(BoothSync.showPath(credentials.url), document.baseURI) : document.baseURI;
    const parsed = new URL(record[field], base);
    const url = parsed.href;
    parsed.searchParams.set('b2lShow', s.slug);
    record[field] = parsed.href;
    files.set(parsed.href, { url, store: cache });
  }
  asset(snapshot.attract, 'src');
  asset(snapshot.branding, 'logo');
  asset(snapshot.branding, 'backgroundImage');
  for (const f of snapshot.branding?.customFonts || []) asset(f, 'src');
  for (const m of [...snapshot.media, ...(snapshot.gameImages || [])]) asset(m, 'src');
  for (const row of [...snapshot.media, ...snapshot.collections, ...(snapshot.products || [])]) asset(row, 'cover');
  const cachedFiles = [...files.keys()];
  const queue = cachedFiles.slice();
  const total = queue.length;
  const progress = $('#pairFiles'), message = $('#pairProgress');
  let done = 0, failed = false;
  function updateProgress() {
    if (setup) return setup.progress?.(done, total);
    if (!progress || !progress.isConnected) return;
    progress.hidden = !total;
    progress.max = Math.max(total, 1);
    progress.value = done;
    message.textContent = done === total ? 'Checking offline files…' : `Saving for offline use · ${done} of ${total} files`;
  }
  updateProgress();
  async function download() {
    while (queue.length && !failed) {
      const id = queue.pop();
      const { url, store } = files.get(id);
      try {
        const parsed = new URL(url);
        if (parsed.origin !== location.origin) throw Error('Invalid file origin.');
        if (!(await store.match(id))) {
          const uploaded = parsed.searchParams.has('file');
          let old;
          if (previous && store === cache) {
            const original = new URL(id);
            original.searchParams.set('b2lShow', credentials.previousCache);
            old = await previous.match(original.href);
          }
          const res = old || await fetch(url, {
            cache: 'no-store',
            headers: uploaded ? BoothSync.headers(s.slug, credentials) : {},
            signal: AbortSignal.timeout(180000),
          });
          if (res.status === 403) {
            const error = await res.json();
            throw Object.assign(new Error('Display access denied.'), { blocked: error.blocked, disconnected: error.disconnected });
          }
          if (res.status !== 200 || res.redirected || /text\/html/i.test(res.headers.get('content-type') || ''))
            throw Error('Missing file');
          await store.put(id, res);
        }
        done++;
        if (!failed) updateProgress();
      } catch (err) {
        failed = true;
        throw err;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, download));
  // No catalog change until all required files are present, even after a partial download.
  Object.assign(snapshot, { cachedFiles, shellRevision, savedAt: Math.floor(Date.now() / 1000) });
  if (!await cachedFilesPresent(snapshot)) throw Error('Incomplete download.');
  if (setup && !setup.background) await verifyOfflineApp();
  await BoothSync.storeCatalog(snapshot);
  if (previous) {
    await caches.delete(BoothSync.cacheName(credentials.previousCache)).catch(() => {});
    delete credentials.previousCache;
    await BoothSync.mark(s.slug, credentials);
  }
  return snapshot;
}
async function getCatalog(slug, version = '', timeout = 7500, credentials = device) {
  if (!credentials.url) {
    // Upgrade an existing profile with its saved key. No new slot or code required.
    const grant = await postVisitor('register', { slug, uuid: credentials.uuid }, credentials);
    credentials.url = BoothSync.showPath(grant.url);
    await BoothSync.mark(slug, credentials);
    if (connected && slug === key) rememberDisplay(credentials.uuid, credentials.url);
  }
  return api(BoothSync.service('kiosk', credentials) + '&show=' + encodeURIComponent(slug) + '&version=' + version, {
    cache: 'no-store',
    headers: BoothSync.headers(slug, credentials),
    signal: AbortSignal.timeout(timeout),
  }).then((catalog) => {
    if (!catalog.unchanged && catalog.slug !== slug) throw Error('Unexpected show.');
    return catalog;
  });
}
// A developer may pull changes into the current view. Never invalidate
// a form, basket, current page or prize calculation in an ongoing visit.
function canUpdateVisit(next) {
  const ctx = visitorNav.current;
  if (!ctx || !session || modal.open || surveyRun?.active || ctx.name === 'survey') return false;
  if (JSON.stringify(show.contactForms) !== JSON.stringify(next.contactForms) ||
      show.modules.analytics !== next.modules.analytics || activeSurvey(next)?.placement === 'only')
    return false;
  const catalog = showCatalog(next);
  if (!!show.modules.leaderboard !== !!next.modules.leaderboard || ctx.name === 'leaderboard') return false;
  const played = new Set(session.games.map((round) => round.game));
  for (const game of played) {
    if (!catalog.games.cards.some((card) => card.id === game)) return false;
    const levels = (s) => JSON.stringify(s.games?.levels?.[game] || []);
    if (levels(show) !== levels(next)) return false;
  }
  if (played.has('match') && (show.games.pairs || 12) !== catalog.games.pairs) return false;
  if (played.has('twentyOne') && (show.games.hands || 5) !== (next.games.hands || 5)) return false;
  if (ctx.page.menu && !ctx.page.menu.available(catalog)) return false;
  if (ctx.params.collection && !catalog.groups.some((g) => g.id === ctx.params.collection)) return false;
  if (ctx.name === 'gallery' && gallerySelection(catalog, ctx).active !== ctx.params.mediaType) return false;
  if (ctx.name === 'map') {
    const level = catalog.map.levels.get(ctx.params.section || '');
    if (!level || (ctx.params.id && !level.products.some(p=>p.id===ctx.params.id))) return false;
  }
  if (ctx.name === 'product' && !catalog.products.some((item) => item.id === ctx.params.id)) return false;
  if (basket.length) {
    if (!next.modules.basket) return false;
    const ids = new Set([...catalog.allItems.map((item) => item.id), ...catalog.allProducts.map((p) => '@' + p.id)]);
    if (basket.some((id) => !ids.has(id))) return false;
  }
  return true;
}
function applyStaged(inPlace = false) {
  if (locked || !staged) return;
  const live = !betweenVisits();
  if (live && (!inPlace || !canUpdateVisit(staged))) return;
  show = staged;
  updateDisplayInfo();
  repairCache = false;
  staged = null;
  brokenClip = '';
  content = 'ready';
  if (connected) {
    if (!kioskScreens?.active()) document.title = show.company + ' · Booth2Lead';
    if (device.dualMode) secondScreen.render();
    if (!live && device.boardMode) visitorNav.navigate('leaderboard');
    else if (live || (inPlace && visitorNav.current?.name === 'welcome')) visitorNav.refresh();
    else returnToIdle();
  }
  syncState();
  scheduleReport();
}
async function updateContent(mode = 'auto') {
  const inPlace = mode === 'current' && localRefreshKeys;
  const manual = inPlace || mode === 'manual';
  if (refreshing || checking || !running() || $('#removeDialog') || (!inPlace && !betweenVisits())) return;
  if (!inPlace) applyStaged();
  if (!navigator.onLine) {
    online = false;
    syncState();
    return;
  }
  checking = true;
  syncState();
  try {
    const fresh = await getCatalog(
      key,
      show.shellRevision === shellRevision && !manual && !repairCache ? show.version : '',
      mode === 'startup' ? 2400 : 7500,
    );
    online = true;
    target = fresh.version;
    if (!fresh.unchanged) {
      content = 'downloading';
      syncState();
      scheduleReport();
      const snapshot = await saveOffline(fresh);
      if (inPlace && snapshot.version === show.version) {
        // A cache repair needs no redraw, especially while a video or form is open.
        repairCache = false;
        show.savedAt = snapshot.savedAt;
        content = 'ready';
      } else {
        staged = snapshot;
        content = 'waiting';
        applyStaged(inPlace);
      }
    } else content = 'ready';
    return true;
  } catch (err) {
    await lockDisplay(err);
    if (content === 'downloading') content = 'failed';
    else online = false;
  } finally {
    checking = false;
    syncState();
    scheduleReport();
  }
}
async function syncCurrentShow() {
  if (!navigator.onLine) return notify('Offline. Your current show is still available.');
  const slug = key;
  const visit = session;
  notify('Syncing this show…');
  const [updated] = await Promise.all([updateContent('current'), flush()]);
  if (locked || key !== slug || session !== visit) return;
  if (!updated) return notify('Sync incomplete. Check the server and try again.');
  await reportStatus();
  if (locked || key !== slug || session !== visit) return;
  const count = Object.values(pending).reduce((sum, n) => sum + n, 0);
  const status = staged ? `Show v${staged.version} saved for the next visit` : `Show v${show.version} synced`;
  notify(status + (localError ? ' · Check device storage' : count ? ` · ${count} waiting to send` : ''));
}
function reconnect(periodic = false) {
  if (removing) return;
  if (navigator.onLine) BoothSync.retryReleases().catch(() => {});
  if (locked) {
    checkUnlock();
    return;
  }
  if (!running()) {
    $('#pair.chooser')?.dispatchEvent(new Event('check-data'));
    // Visits can still be waiting while the startup menu is open.
    if (!connecting && navigator.onLine) BoothSync.flush().catch(() => {});
    return;
  }
  flush();
  if (!betweenVisits() || !(updateOnStart || hasHadVisit)) return;
  // A normal status response already tells us which catalog is current.
  if (periodic === true) checkOnReport = true;
  else updateContent();
}
// The read-only label stays above native dialogs without taking focus or touch events.
function updateDisplayInfo() {
  const info = $('#displayInfo');
  if (!info) return;
  if (locked || !device?.number || !show) {
    info.hidePopover?.();
    info.hidden = true;
    $('#deviceNumber').textContent = '';
    return;
  }
  $('#deviceNumber').textContent = String(device.number);
  $('#displayVersions').textContent = ` · v${show.version}`;
  info.hidden = false;
  info.showPopover?.();
}
document.addEventListener('toggle', (event) => {
  const info = $('#displayInfo');
  if (event.target.tagName === 'DIALOG' && event.target.open && info && !info.hidden) {
    info.hidePopover?.();
    info.showPopover?.();
  }
}, true);
// A URL alone never starts a visit. Scroll offsets and the marker for a
// single reload stay in this tab, separate from the show and visitor data.
function refreshPage() {
  const page = session && visitorNav.saveState();
  if (page) return { ...page, checkin: show.modules.checkin, badge: show.modules.badge };
}
// The route must be captured before closing the viewer and hiding the page.
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) visitorNav.trackUrl = false;
  if (localRefreshKeys && !event.persisted && connected && !locked && session && location.search) {
    try {
      if (!sessionStorage.getItem('b2l-refreshed')) sessionStorage.setItem('b2l-refreshed', JSON.stringify({
        slug: key, resume: true, device: device.uuid, at: Date.now(), page: refreshPage(),
      }));
    } catch {}
  }
  if (session) {
    closeDialog();
    record(session, statsID, !event.persisted);
  }
  if (!event.persisted) visitorNav.clear();
});
function restorePage(page) {
  if (!localRefreshKeys || !page || standAloneSurvey() || activeSurvey(show)?.placement === 'start' ||
      (show.modules.checkin && !page.checkin) || (show.modules.badge && !page.badge)) return false;
  const route = visitorNav.resolve(location.search, availableItems());
  if (!route) return false;
  start({}, '', route);
  visitorNav.restoreState(page);
  return true;
}
function display(page) {
  if (locked) return;
  rememberDisplay(device.uuid, device.url, page?.query);
  updateDisplayInfo();
  connected = true;
  visitorNav.trackUrl = localRefreshKeys;
  if (!kioskScreens?.active()) document.title = show.company + ' · Booth2Lead';
  if (device.dualMode) secondScreen.render();
  if (device.boardMode) visitorNav.navigate('leaderboard');
  else if (!restorePage(page)) returnToIdle();
  scheduleReport();
}
// The staff controls run between visits. On the development host, Alt+F5 can
// refresh a running demo. Don't restart if the visit changes while downloading.
async function refreshDisplay(slug, button, resume) {
  const shortcut = !button && localRefreshKeys;
  if (refreshing || checking || localError || (!shortcut && session)) return;
  const visit = session;
  const panel = button?.closest('.displayStaff, .pairCard');
  const message = panel?.querySelector('.refreshStatus');
  const status = (text) => {
    if (message) message.textContent = text;
    else notify(text);
  };
  const visible = () => !locked && (shortcut
    ? key === slug && session === visit && running()
    : panel.isConnected && !session && !surveyRun?.active);
  if (!navigator.onLine) {
    status('Offline. Your saved show is still available.');
    return;
  }
  refreshing = true;
  const controls = panel?.querySelectorAll('button, input') || [];
  controls.forEach((el) => (el.disabled = true));
  const label = button?.innerHTML;
  if (button) button.textContent = 'Refreshing…';
  status('Checking the app and show…');
  try {
    const owner = await BoothSync.device(slug);
    if (!owner?.approved || owner.blocked || !owner.secret) throw Error('Display unavailable.');
    const [fresh] = await Promise.all([
      getCatalog(slug, '', 10000, owner),
      refreshAppFiles(),
      BoothSync.flush(slug).catch(() => {}), // Unsent rows remain in the outbox.
    ]);
    if (!visible()) return;
    const snapshot = await saveOffline(fresh, owner, {
      progress(done, total) {
        if (message) status(done < total ? `Saving show · ${done} of ${total} files` : 'Verifying files…');
      },
    });
    if (shortcut && visit && visible() && !await record(visit)) return;
    if (!visible()) {
      if (resume && !locked) staged = snapshot;
      return;
    }
    status('Reloading…');
    try {
      sessionStorage.setItem('b2l-refreshed', JSON.stringify({
        slug, resume, version: snapshot.version, device: owner.uuid, at: Date.now(),
        page: shortcut ? refreshPage() : undefined,
      }));
    } catch {}
    if (shortcut) location.reload();
    else location.replace(appHome.href);
  } catch (err) {
    if (resume && (err.disconnected || err.blocked)) await lockDisplay(err);
    if (visible()) status(navigator.onLine
      ? 'Refresh incomplete. Check the server and try again.'
      : 'Offline. Your saved show is still available.');
  } finally {
    refreshing = false;
    controls.forEach((el) => (el.disabled = false));
    if (button) button.innerHTML = label;
    syncState();
  }
}
async function showStaff() {
  if (refreshing || $('#removeDialog') || !running() || !connected || modal.open || session || surveyRun?.active || !visitorNav.current) return;
  if (!await authorizeStaff(show) || !running() || !betweenVisits() || modal.open) return;
  dialog(
    'Sync status',
    `<div class="pad displayStaff"><div id="cacheState" role="status"></div>
 <button id="localScans" class="btn outline" type="button" hidden></button>
 <div class="syncActions"><button class="btn dark" id="manualSync" type="button">Sync with server</button>
 <button class="btn outline" id="refreshApp" type="button">${icon('refresh-cw', 17)}Refresh app</button></div>
 ${device.dualMode && hasLeaderboard(show) && !secondScreen.isOpen() ?
   '<button id="reopenBoard" type="button" class="btn outline">Reopen leaderboard</button>' : ''}
 <p class="refreshStatus" role="status"></p>
 <div class="foot"><button class="btn outline" id="changeShow" type="button">Change show</button>${btn('fullscreen', 'Full screen', 'maximize', 'outline')}</div>${removeControl()}</div>`,
  );
  stopIdle();
  dataConfirmed = false;
  syncState();
  const backupButton = $('#localScans'), slug = key, uuid = device.uuid;
  backupButton.onclick = async () => {
    if (!staffOpen() || key !== slug || !await authorizeStaff(show) || !staffOpen()) return;
    try {
      const scans = await BoothSync.scanCopies(slug, uuid);
      if (!staffOpen() || key !== slug) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify({show:slug,device:uuid,scans})],{type:'application/json'}));
      link.download = 'private-scans-' + slug + '.json';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    } catch { notify('Could not open the scan backup.'); }
  };
  $('#reopenBoard')?.addEventListener('click', () => {
    if (!secondScreen.open()) return;
    secondScreen.render();
    closeDialog();
  });
  $('#manualSync').onclick = async () => {
    const button = $('#manualSync');
    button.disabled = true;
    button.textContent = 'Syncing…';
    await Promise.all([flush(), updateContent('manual')]);
    await reportStatus();
    syncState();
  };
  $('#refreshApp').onclick = (e) => refreshDisplay(key, e.currentTarget, true);
  $('#removeShow').onclick = () => confirmRemove(show, true);
  $('#changeShow').onclick = changeShow;
  flush();
  reportStatus();
}
function changeShow() {
  // Reload to release the entire visitor session, media players and in-flight callbacks.
  try { sessionStorage.setItem('b2l-choose', '1'); } catch {}
  location.replace(appHome.href);
}
const boothLogo = `<div class="logo"><svg viewBox="0 0 44 40" width="32" height="30" fill="currentColor"><path d="M2 8L14 2V32L2 38Z M17 2L29 8V38L17 32Z M32 8L43 2V32L32 38Z"/></svg><strong>Booth2Lead</strong></div>`;
function updateButtonState() {
  const button = $('#updateShows');
  if (button) button.disabled = updateOnStart || !navigator.onLine || $('#startShow').disabled;
}
async function chooseShow(manual = false, refreshed = null, pending = null, preferred = '') {
  const saved = pending || await BoothSync.savedShows((s) => rankedGames(s));
  if (!saved.length) return pairScreen();
  const last = refreshed?.slug || await BoothSync.active();
  const path = location.pathname;
  const linked = path !== appHome.pathname && path !== appHome.pathname + 'index.php';
  const selected = saved.findIndex((s) => preferred ? s.slug === preferred : linked ? s.url === path : s.slug === last);
  if (linked && selected === -1) {
    if (pending) return;
    rememberDisplay();
    return pairScreen(true);
  }
  if (refreshed?.resume && selected !== -1 && saved[selected].slug === refreshed.slug &&
      (!saved[selected].dualMode || secondScreen.open()))
    return startSaved(refreshed.slug, refreshed);
  const auto = await BoothSync.autoStart();
  root.innerHTML = `<section id="pair" class="chooser"><div class="pairCard">
    <div class="chooserHeader">${boothLogo}
      <div class="appVersion"><span id="updateRing" role="status" aria-label="Updating app and shows" hidden></span>
        <span>App ${versionLine('@app', versionNumber(shellRevision))}</span></div>
    </div>
    <h1>Choose a show</h1>
    <div class="savedShows" role="group" aria-label="Saved shows">${saved.map((s, i) =>
      `<div class="savedRow">
        <label><input name="saved" type="radio" value="${i}" ${i === Math.max(0, selected) ? 'checked' : ''}>
          <span class="savedDetails"><span class="showTitle"><strong>${esc(s.title)}</strong>${versionLine(s.slug, s.version)}</span>
          <small><span>${esc(s.company)} · Device ${s.number}</span><span class="uploadLabel" role="status">Checking data…</span></small></span>
        </label>
        <button type="button" class="removeSaved" data-show-index="${i}" aria-label="Remove ${esc(s.title)}" title="Remove show">${icon('x', 19)}</button>
      </div>`
    ).join('')}</div>
    <div id="displayModes" hidden></div>
    <div class="launchOptions">
      <label class="autoLaunch"><input type="checkbox" id="updateOnStart" ${updateOnStart ? 'checked' : ''}>Update on startup</label>
      <label class="autoLaunch"><input type="checkbox" id="autoLaunch" ${auto ? 'checked' : ''}>Start last show in 10s</label>
    </div>
    <div class="chooserActions"><button type="button" class="btn outline" id="enterCode">Enter new code</button>
      <button type="button" class="btn outline" id="updateShows" disabled>Update</button>
      <button type="button" class="btn primary" id="startShow">Next</button></div>
    </div></section>`;
  if (pending) {
    $('#pair').setAttribute('aria-busy', 'true');
    $('#pair').querySelectorAll('button, input').forEach((el) => { el.disabled = true; });
    return;
  }
  const menu = $('#pair'), next = $('#startShow'), option = $('#autoLaunch');
  if (saved.some((s) => s.leaderboard)) {
    const modes = $('#displayModes');
    const active = () => saved[Number(menu.querySelector('input[name=saved]:checked').value)];
    const paintModes = () => {
      modes.hidden = !active().leaderboard;
      modes.innerHTML = modes.hidden ? '' : displayModes(active(), active().games);
    };
    $('.savedShows').addEventListener('change', paintModes);
    modes.addEventListener('change', () => {
      cancel();
      const mode = modes.querySelector('[name=displayMode]:checked').value;
      active().boardMode = mode === 'board';
      active().dualMode = mode === 'dual';
      active().boardView = modes.querySelector('[name=boardView]')?.value;
    });
    paintModes();
  }
  bindChooserUploads(menu, saved);
  let timer;
  function cancel() {
    clearInterval(timer);
    document.removeEventListener('keydown', cancel, true);
    next.textContent = 'Next';
  }
  $('.savedShows').onclick = (event) => {
    const remove = event.target.closest('.removeSaved');
    if (!remove) return;
    cancel();
    confirmRemove(saved[Number(remove.dataset.showIndex)]);
  };
  const updates = $('#updateOnStart');
  updateButtonState();
  $('#updateShows').onclick = () => menu.dispatchEvent(new Event('check-updates'));
  updates.onchange = async () => {
    cancel();
    updateOnStart = updates.checked;
    updateButtonState();
    try {
      await BoothSync.setUpdateOnStart(updateOnStart);
    } catch {
      updateOnStart = updates.checked = !updates.checked;
      updateButtonState();
      notify('Cannot save this setting.');
    }
  };
  menu.addEventListener?.('check-updates', async () => {
    cancel();
    const preferred = saved[Number(menu.querySelector('input[name=saved]:checked').value)].slug;
    menu.querySelectorAll('button, input, select').forEach((el) => { el.disabled = true; });
    try {
      if (!await syncOnLaunch(preferred)) await chooseShow(true, null, null, preferred);
    } catch (err) {
      startupError(err);
    }
  }, { once: true });
  option.onchange = () => {
    cancel();
    BoothSync.setAutoStart(option.checked).catch(() => {
      option.checked = !option.checked;
      notify('Cannot save this setting.');
    });
  };
  next.onclick = () => {
    cancel();
    const choice = saved[Number(menu.querySelector('input[name=saved]:checked').value)];
    const mode = choice.leaderboard ? menu.querySelector('[name=displayMode]:checked').value : 'show';
    if (mode === 'dual' && !secondScreen.open()) return;
    root.innerHTML = '<div class="loading" role="status">Starting…</div>';
    startSaved(choice.slug, null, mode, choice.boardView).catch(err => {
      if (mode === 'dual') secondScreen.close();
      startupError(err);
    });
  };
  $('#enterCode').onclick = () => { cancel(); pairScreen(true); };
  if (!manual && auto && selected !== -1 && saved[selected].slug === last) {
    let seconds = 10;
    next.textContent = 'Next · 10s';
    timer = setInterval(() => {
      if (!menu.isConnected) return cancel();
      if (--seconds === 0) next.click();
      else next.textContent = 'Next · ' + seconds + 's';
    }, 1000);
    menu.addEventListener('pointerdown', cancel, { once: true });
    menu.addEventListener('change', cancel, { once: true });
    document.addEventListener('keydown', cancel, true);
  }
}
function desktopSetup(pad) {
  const form = pad.querySelector('.pairCard');
  form.hidden = true;
  const card = document.createElement('div');
  card.className = 'pairCard offlineSetup';
  card.innerHTML = `${boothLogo}<div class="setupMark">${icon('download', 30)}</div>
    <h1 role="status">Preparing your show</h1><p class="setupTitle">Loading show details…</p>
    <div class="setupNumbers"><span>Getting ready…</span><b></b></div>
    <progress aria-label="Files saved for offline use"></progress>
    <p class="setupHint">Stay connected until setup is complete.</p>`;
  pad.append(card);
  const bar = card.querySelector('progress'), count = card.querySelector('.setupNumbers span'),
    percent = card.querySelector('.setupNumbers b');
  return {
    title(value) {
      card.querySelector('.setupTitle').textContent = value;
    },
    progress(done, total) {
      if (!card.isConnected) return;
      const n = total ? Math.min(99, Math.floor(done * 100 / total)) : 99;
      bar.max = 100;
      bar.value = n;
      percent.textContent = n + '%';
      count.textContent = done < total ? `${done} of ${total} files saved` : 'Checking saved files…';
    },
    ready() {
      form.remove();
      card.classList.add('ready');
      card.querySelector('.setupMark').innerHTML = icon('check', 32);
      card.querySelector('h1').textContent = 'Ready offline';
      bar.value = 100;
      percent.textContent = '100%';
      count.textContent = 'App and show saved';
      card.querySelector('.setupHint').textContent = 'You can now disconnect from the internet.';
      const start = document.createElement('button');
      start.type = 'button';
      start.id = 'openReadyShow';
      start.className = 'btn primary';
      start.textContent = 'Start show';
      start.onclick = () => display();
      if (hasLeaderboard(show)) {
        card.querySelector('.setupHint').textContent = 'Scores from other devices need a connection.';
        card.insertAdjacentHTML('beforeend', displayModes(device, rankedGames(show)));
        start.textContent = 'Next';
        start.onclick = async () => {
          const mode = card.querySelector('input[name=displayMode]:checked').value;
          if (mode === 'dual' && !secondScreen.open()) return;
          start.disabled = true;
          device.boardMode = mode === 'board';
          device.dualMode = mode === 'dual';
          if (mode !== 'show') device.boardView = card.querySelector('[name=boardView]')?.value || 'all';
          try {
            await BoothSync.mark(key, device);
            display();
          } catch (err) {
            if (device.dualMode) secondScreen.close();
            startupError(err);
          }
        };
      }
      card.append(start);
      start.focus({ preventScroll: true });
      scheduleReport();
    },
    cancel() {
      card.remove();
      form.hidden = false;
    },
  };
}
function pairScreen(canGoBack = false) {
  rememberDisplay();
  const body = `<section id="pair"><div class="pairCard">
 ${boothLogo}<h1>Connect this display</h1>
 <div class="appVersion">App ${versionLine('@app', versionNumber(shellRevision))}</div>
 <p>Enter the show code from the editor sidebar.</p>
 <input id="pairCode" inputmode="none" pattern="[0-9A-F]{6}" maxlength="6" autocomplete="off" aria-label="Show code" placeholder="······">
 ${showCodePad()}
 <button class="btn dark" id="pairGo" type="button" disabled>Connect</button>
 <progress id="pairFiles" aria-label="Offline files saved" hidden></progress><p id="pairProgress" role="status"></p>
 ${canGoBack ? '<button class="btn outline" id="backToShows" type="button">Back to shows</button>' : ''}</div></section>`;
  root.innerHTML = body;
  const back = canGoBack && $('#backToShows');
  if (back) back.onclick = () => chooseShow(true).catch(startupError);
  const code = $('#pairCode'),
    go = $('#pairGo'),
    pad = $('#pair'),
    message = $('#pairProgress');
  function edit(str) {
    if (connecting) return;
    code.value = str
      .toUpperCase()
      .replace(/[^0-9A-F]/g, '')
      .slice(0, 6);
    go.disabled = code.value.length !== 6;
    message.textContent = '';
  }
  code.oninput = () => edit(code.value);
  pad.onclick = (e) => {
    const n = e.target.dataset.digit;
    if (n) edit(n === 'Delete' ? code.value.slice(0, -1) : n === 'Clear' ? '' : code.value + n);
  };
  go.onclick = async () => {
    if (connecting || code.value.length !== 6) return;
    if (!navigator.onLine) {
      message.textContent = 'Connect to the internet to set up a show.';
      return;
    }
    connecting = true;
    if (back) back.disabled = true;
    go.disabled = true;
    code.disabled = true;

    message.textContent = 'Connecting…';
    let stage = 'pair', setup = null;
    try {
      const { showId: slug, url } = await postVisitor('pair', { code: code.value, byUuid: true }, null);
      if (!slug || slug !== BoothSync.showId(url)) throw Error('Invalid show address.');
      if (!await BoothSync.releasePending(slug)) throw Error('Could not release the previous display. Retry when connected.');
      const registered = await BoothSync.device(slug);
      registered.url = BoothSync.showPath(url);
      const request = { slug, uuid: registered.uuid, code: code.value };
      const grant = await postVisitor('register', request, registered);
      if (grant.state !== 'approved' || grant.url !== registered.url) throw Error('Device unavailable.');
      const firstSetup = desktopLaunch && !registered.approved;
      registered.number = grant.number;
      registered.blocked = false;
      registered.approved = true;
      stage = 'files';
      pad.classList.add('downloading');
      if (firstSetup) setup = desktopSetup(pad);
      navigator.storage?.persist?.().catch(() => {});
      message.textContent = 'Syncing…';
      const fresh = await getCatalog(slug, '', 7500, registered);
      setup?.title(fresh.title);
      const saved = await saveOffline(fresh, registered, setup);
      if (!pad.isConnected) throw Error('Pairing canceled.');
      await syncStaffCode(slug, registered);
      await BoothSync.mark(slug, registered);
      await BoothSync.activate(slug);
      key = slug;
      device = registered;
      show = saved;
      repairCache = false;
      target = show.version;
      content = 'ready';
      staged = null;
      lastSync = 0;
      online = true;
      connected = false;
      connecting = false;
      if (modal.open) closeDialog();
      if (setup) {
        updateDisplayInfo();
        setup.ready();
      }
      else if (hasLeaderboard(show)) changeShow();
      else display();
      flush();
    } catch (err) {
      setup?.cancel();
      if (stage === 'files' && await worker !== true) worker = prepareWorker();
      connecting = false;
      if (back) back.disabled = false;
      pad.classList.remove('downloading');
      pad.querySelector('#pairFiles').hidden = true;
      code.disabled = false;
      go.disabled = false;
      const msg =
        stage === 'files'
          ? 'Offline setup incomplete. Check your connection and storage, then tap Connect to retry.'
          : err.name === 'Error'
            ? err.message
            : 'Server unavailable. Check your connection and retry.';
      if (!pad.isConnected) {
        return;
      }
      message.textContent = msg;
      code.focus();
      code.select();
    }
  };
  code.focus();
}
// F5 syncs this show without restarting. Alt+F5 also replaces the app files.
if (localRefreshKeys) window.addEventListener('keydown', (e) => {
  if (e.key !== 'F5' || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.repeat || connecting || refreshing || locked || $('#removeDialog') || $('#staffGate')) return;
  if ($('#pair.chooser')) {
    if (!$('#startShow').disabled) location.reload();
    return;
  }
  const menuButton = $(e.altKey ? '#refreshApp' : '#manualSync');
  if (menuButton) return menuButton.click();
  if (!running() || !connected) return;
  if (checking) return notify('Sync in progress. Try again in a moment.');
  if (e.altKey && localError) return notify('Check device storage before refreshing.');
  if (e.altKey) return refreshDisplay(key, null, true);
  idle();
  syncCurrentShow().catch(() => notify('Sync incomplete. Please try again.'));
}, true);
// Keep browser installation prompts away from visitors. Staff can use Add to Home Screen.
window.addEventListener('beforeinstallprompt', (e) => e.preventDefault());
document.addEventListener('keydown', async (e) => {
  // Plain F4 switches shows only from idle. Leave OS key combinations alone.
  if (e.key === 'F4' && !e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey) {
    e.preventDefault();
    if (e.repeat || !running() || !connected || !betweenVisits() || $('#removeDialog') ||
        !['welcome', 'attract', 'leaderboard'].includes(visitorNav.current?.name)) return;
    if (checking || syncing || refreshing) return notify('Sync in progress. Please try again.');
    if (localError) return notify('Check device storage before changing shows.');
    if (!staffOpen() && !await authorizeStaff(show)) return;
    if (running() && betweenVisits() && !localError && !refreshing) changeShow();
    return;
  }
  if (e.ctrlKey && e.altKey && e.code === 'KeyS') {
    e.preventDefault();
    showStaff();
    return;
  }
  if (!$('#pairCode') || connecting || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    $('#pairGo').click();
    return;
  }
  if (e.target !== $('#pairCode') && /^(?:[0-9a-f]|Backspace|Delete)$/i.test(e.key)) {
    e.preventDefault();
    document
      .querySelector('[data-digit="' + (e.key.length > 1 ? 'Delete' : e.key.toUpperCase()) + '"]')
      .click();
  }
});
document.addEventListener('pointerdown', (e) => {
  clearTimeout(holdTimer);
  if (e.clientX < 88 && e.clientY < 88 && !session && !modal.open) holdTimer = setTimeout(showStaff, 4000);
});
for (const event of ['pointercancel', 'pointerup', 'pointermove'])
  document.addEventListener(event, (e) => {
    if (event !== 'pointermove' || e.clientX > 88 || e.clientY > 88) clearTimeout(holdTimer);
  });
let hasHadVisit = false;
document.addEventListener('visitended', () => {
  hasHadVisit = true;
  reconnect();
});
window.addEventListener('online', () => {
  updateButtonState();
  if (updateOnStart && !$('#removeDialog') && !removing && !$('#startShow')?.disabled)
    $('#pair.chooser')?.dispatchEvent(new Event('check-updates'));
});
window.addEventListener('online', reconnect);
window.addEventListener('offline', () => {
  $('#pair.chooser')?.dispatchEvent(new Event('check-data'));
  updateButtonState();
  online = false;
  syncState();
});
// Spread reconnects across time, including when an entire booth boots together.
function scheduleReconnect() {
  setTimeout(() => {
    reconnect(true);
    scheduleReconnect();
  }, 18000 + Math.random() * 4000);
}
scheduleReconnect();
async function startSaved(slug, refreshed, mode, boardView) {
  const catalog = await BoothSync.catalog(slug);
  const owner = await BoothSync.device(slug);
  if (catalog?.slug !== slug || !owner.approved || owner.blocked || !owner.secret) {
    if (mode === 'dual' || owner.dualMode) secondScreen.close();
    return chooseShow(true);
  }
  if (mode !== undefined) {
    const view = mode === 'show' ? owner.boardView : boardViewChoice(boardView, rankedGames(catalog));
    if (!!owner.boardMode !== (mode === 'board') || !!owner.dualMode !== (mode === 'dual') || owner.boardView !== view) {
      owner.boardMode = mode === 'board';
      owner.dualMode = mode === 'dual';
      owner.boardView = view;
      await BoothSync.mark(slug, owner);
    }
  }
  await BoothSync.activate(slug);
  key = slug;
  show = catalog;
  device = owner;
  // Even when the server version hasn't changed, repair an evicted cache at the next connection.
  repairCache = !await cachedFilesPresent(show);
  if (repairCache) content = 'failed';
  lastSync = (await BoothSync.lastSync(key)) || 0;
  online = navigator.onLine;
  flush();
  if (online && (updateOnStart || repairCache)) {
    root.innerHTML = '<div class="loading" role="status">Starting…</div>';
    await Promise.race([updateContent('startup'), new Promise((resolve) => setTimeout(resolve, 2600))]);
  }
  const page = refreshed?.page;
  display(page && refreshed.device === owner.uuid ? page : undefined);
}
(async () => {
  icons = await api('./assets/icons.json');
  let manual = false, refreshed = null, removed = '', previous = '', preferred = '';
  try {
    // Finish a requested update once after the app restarts, even with automatic updates off.
    previous = sessionStorage.getItem('b2l-upgrading') || '';
    if (previous) preferred = sessionStorage.getItem('b2l-update-selection') || '';
    sessionStorage.removeItem('b2l-upgrading');
    sessionStorage.removeItem('b2l-update-selection');
    removed = sessionStorage.getItem('b2l-removed');
    sessionStorage.removeItem('b2l-removed');
    manual = !!sessionStorage.getItem('b2l-choose');
    sessionStorage.removeItem('b2l-choose');
    const lastRefresh = sessionStorage.getItem('b2l-refreshed');
    sessionStorage.removeItem('b2l-refreshed');
    if (lastRefresh && !manual) {
      const saved = JSON.parse(lastRefresh);
      // Older shells sent only the show. A page is valid for this immediate restart alone.
      const age = Date.now() - saved.at;
      const sameReload = localRefreshKeys && saved.page?.query === location.search &&
        performance.getEntriesByType('navigation')[0]?.type === 'reload';
      const legacy = !saved.page && saved.at == null;
      if (legacy || ((!saved.page || sameReload) && age >= 0 && age < 30000)) refreshed = saved;
    }
  } catch {}
  const moved = await BoothSync.upgradeShowIds();
  preferred = moved.get(preferred) || preferred;
  if (refreshed) refreshed.slug = moved.get(refreshed.slug) || refreshed.slug;
  // Recover interrupted visits for all saved shows, even on an offline start.
  await BoothSync.recoverVisits();
  if (navigator.onLine) {
    BoothSync.retryReleases().catch(() => {});
    BoothSync.flush().catch(() => {});
  }
  const preference = await BoothSync.updateOnStart();
  updateOnStart = preference ?? isDesktopDevice();
  if (preference == null) await BoothSync.setUpdateOnStart(updateOnStart);
  if ((updateOnStart || preferred) && !manual && !refreshed && await syncOnLaunch(preferred, previous)) return;
  await chooseShow(manual || !!refreshed || !!preferred, refreshed, null, preferred);
  if (removed) notify(removed === 'released' ? 'Show removed · Slot released' : 'Show removed · Slot release pending');
  if (refreshed?.version && !locked) notify(`Refreshed · App v${shellRevision.split('-').pop()} · Show v${refreshed.version}`);
})().catch(startupError);
