'use strict';
const shellRevision = 'display-25';
const endpoint = './pwa/api.php?op=';
const postVisitor = (action, body, d = device) =>
  api(endpoint + action, {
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
  target = 0,
  staged = null,
  holdTimer;
let locked = false;
let repairCache = false;
// The UUID labels the current browser installation. Neither the URL nor the
// cookie can select a different show or replace the locally held display key.
function rememberDisplay(uuid = '') {
  const page = new URL('./', location.href);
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
  page.hash = id;
  try {
    if (location.href !== page.href) history.replaceState(null, '', page.href);
  } catch {
    // A restricted web view can still display its saved show.
  }
}
async function lockDisplay(err) {
  if (!err.blocked || locked) return;
  locked = true;
  connected = false;
  device.blocked = true;
  rememberDisplay();
  if (visitorNav.current) finish(false, true);
  closeDialog();
  root.innerHTML = '<div class="loading" role="status">Display blocked. Contact the show organizer.</div>';
  await BoothSync.mark(key, device);
}
async function checkUnlock() {
  if (!navigator.onLine) return;
  try {
    const response = await postVisitor('register', { slug: key, uuid: device.uuid });
    if (response.state === 'approved') {
      device.blocked = false;
      await BoothSync.mark(key, device);
      location.reload();
    }
  } catch {}
}
const running = () => !locked && !!key && !!show && !!device?.approved && !connecting;
const staffOpen = () => !!$('#cacheState');
const betweenVisits = () => !session && !surveyRun?.active && (!modal.open || staffOpen()) && !$('#pair');
const when = (stamp) => (stamp ? new Date(stamp * 1000).toLocaleString() : 'Awaiting confirmation');
function syncState() {
  const box = $('#cacheState');
  if (!box || !show) return;
  const count = pending.leads + pending.analytics + pending.surveys;
  const data = localError
    ? 'Storage unavailable'
    : count
      ? count + ' waiting'
      : lastSync
        ? 'Queue empty'
        : 'Checking…';
  const text =
    content === 'failed'
      ? 'Update incomplete'
      : content === 'downloading'
        ? 'Downloading…'
        : target > show.version
          ? 'Update available'
          : 'Saved on this display';
  box.innerHTML = `<div class="displayConnection"><b>${esc(show.title)}</b><span>${online && navigator.onLine ? 'Connected' : 'Offline'}</span></div>
 <div><strong>Data · ${data}</strong><small>${pending.leads} ${pending.leads === 1 ? 'lead' : 'leads'} · ${pending.analytics} analytics · ${pending.surveys} survey ${pending.surveys === 1 ? 'response' : 'responses'} waiting${uploadError ? ' · Retry pending' : ''}</small><small>Last confirmed empty queue · ${esc(when(lastSync))}</small></div>
 <div><strong>Content · ${text}</strong><small>Displaying v${show.version}${target ? ' · Server v' + target : ''}</small><small>Saved · ${esc(when(show.savedAt))}</small></div>`;
  $('#manualSync').disabled = checking;
  $('#changeShow').disabled = checking || syncing || !!count || localError;
  $('#manualSync').textContent = checking ? 'Syncing…' : 'Sync with server';
}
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
    pending = await BoothSync.queue(slug);
    const report = {
      slug,
      device: device.uuid,
      version: show.version,
      content,
      ...pending,
      dataError: localError || uploadError,
    };
    const result = await postVisitor('status', report);
    if (key !== slug) return;
    online = true;
    target = result.version;
    if (!report.dataError && !report.leads && !report.analytics && !report.surveys) {
      lastSync = result.serverTime;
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
  const script = new URL('./sw.js', location.href);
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
const worker = workerReady().then(
  () => true,
  (err) => err,
);
async function cachedFilesPresent(snapshot) {
  if (!Array.isArray(snapshot.cachedFiles)) return false;
  try {
    const cache = await caches.open('b2l-kiosk-v1');
    const available = new Set((await cache.keys()).map(item => item.url));
    return snapshot.cachedFiles.every(url => available.has(url));
  } catch {
    return false;
  }
}
async function saveOffline(s, credentials = device) {
  const ready = await worker;
  if (ready !== true) throw ready;
  const cache = await caches.open('b2l-kiosk-v1');
  const pdf = s.media.some((m) => m.type === 'pdf') ? await api('./pdf-assets.json') : [];
  const paths = [
    ...new Set(
      [
        ...pdf,
        s.attract?.src,
        s.branding?.logo,
        s.branding?.backgroundImage,
        ...(s.branding?.customFonts || []).map((f) => f.src),
        ...s.media.flatMap((m) => [m.src, m.cover]),
        ...s.collections.map((g) => g.cover),
        ...(s.products || []).map((p) => p.cover),
      ].filter(Boolean),
    ),
  ];
  const cachedFiles = [...new Set(paths.map(path => new URL(path, document.baseURI).href))];
  const queue = cachedFiles.slice();
  const total = queue.length;
  const progress = $('#pairFiles'), message = $('#pairProgress');
  let done = 0, failed = false;
  function updateProgress() {
    if (!progress || !progress.isConnected) return;
    progress.hidden = !total;
    progress.max = Math.max(total, 1);
    progress.value = done;
    message.textContent = done === total ? 'Checking offline files…' : `Saving for offline use · ${done} of ${total} files`;
  }
  updateProgress();
  async function download() {
    while (queue.length && !failed) {
      const url = queue.pop();
      try {
        const parsed = new URL(url);
        if (parsed.origin !== location.origin) throw Error('Invalid file origin.');
        if (!(await cache.match(url))) {
          const uploaded = parsed.searchParams.has('file');
          const res = await fetch(url, {
            headers: uploaded ? BoothSync.headers(s.slug, credentials) : {},
            signal: AbortSignal.timeout(180000),
          });
          if (res.status === 403)
            throw Object.assign(new Error('Display access denied.'), { blocked: !!(await res.json()).blocked });
          if (res.status !== 200 || res.redirected || /text\/html/i.test(res.headers.get('content-type') || ''))
            throw Error('Missing file');
          await cache.put(url, res);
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
  const snapshot = { ...s, cachedFiles, shellRevision, savedAt: Math.floor(Date.now() / 1000) };
  if (!await cachedFilesPresent(snapshot)) throw Error('Incomplete download.');
  await BoothSync.storeCatalog(snapshot);
  return snapshot;
}
function getCatalog(slug, version = '', timeout = 7500, credentials = device) {
  return api(endpoint + 'kiosk&show=' + encodeURIComponent(slug) + '&version=' + version, {
    cache: 'no-store',
    headers: BoothSync.headers(slug, credentials),
    signal: AbortSignal.timeout(timeout),
  });
}
function applyStaged() {
  if (locked || !staged || !betweenVisits()) return;
  show = staged;
  repairCache = false;
  staged = null;
  brokenClip = '';
  content = 'ready';
  if (connected) returnToIdle();
  syncState();
  scheduleReport();
}
async function updateContent(manual = false, startup = false) {
  if (checking || !running() || !betweenVisits()) return;
  applyStaged();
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
      startup ? 2400 : 7500,
    );
    online = true;
    target = fresh.version;
    if (!fresh.unchanged) {
      content = 'downloading';
      syncState();
      scheduleReport();
      staged = await saveOffline(fresh);
      content = 'waiting';
      applyStaged();
    } else content = 'ready';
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
function reconnect() {
  if (locked) {
    checkUnlock();
    return;
  }
  if (!running()) return;
  flush();
  if (betweenVisits()) updateContent();
}
function display() {
  if (locked) return;
  rememberDisplay(device.uuid);
  connected = true;
  document.title = show.company + ' · Booth2Lead';
  returnToIdle();
  scheduleReport();
}
function showStaff() {
  if (!running() || !connected || modal.open || session || surveyRun?.active || !visitorNav.current) return;
  dialog(
    'Sync status',
    `<div class="pad displayStaff"><div id="cacheState" role="status"></div>
 <button class="btn dark" id="manualSync" type="button">Sync with server</button>
 <div class="foot"><button class="btn outline" id="changeShow" type="button">Change show</button>${btn('fullscreen', 'Full screen', 'maximize', 'outline')}</div></div>`,
  );
  stopIdle();
  syncState();
  $('#manualSync').onclick = async () => {
    const button = $('#manualSync');
    button.disabled = true;
    button.textContent = 'Syncing…';
    await Promise.all([flush(), updateContent(true)]);
    await reportStatus();
    syncState();
  };
  $('#changeShow').onclick = () => pairScreen(true);
  flush();
  reportStatus();
}
function pairScreen(change = false) {
  if (!change) rememberDisplay();
  const body = `<section id="pair"><div class="pairCard">
 ${change ? '' : `<div class="logo"><svg viewBox="0 0 44 40" width="32" height="30" fill="currentColor"><path d="M2 8L14 2V32L2 38Z M17 2L29 8V38L17 32Z M32 8L43 2V32L32 38Z"/></svg><strong>Booth2Lead</strong></div><h1>Connect this display</h1>`}
 <p>Enter the show code from the editor sidebar.</p>
 <input id="pairCode" inputmode="none" pattern="[0-9A-F]{6}" maxlength="6" autocomplete="off" aria-label="Show code" placeholder="······">
 <div class="numberPad">${[...'0123456789ABCDEF', 'Clear', 'Delete'].map((n) => `<button type="button" data-digit="${n}" class="${n.length > 1 ? 'smallKey' : ''}">${n}</button>`).join('')}</div>
 <button class="btn dark" id="pairGo" type="button" disabled>Connect</button>
 <progress id="pairFiles" aria-label="Offline files saved" hidden></progress><p id="pairProgress" role="status"></p></div></section>`;
  if (change) dialog('Change show', body, 'changeDialog');
  else root.innerHTML = body;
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
    go.disabled = true;
    code.disabled = true;

    message.textContent = 'Connecting…';
    let stage = 'pair';
    try {
      const { slug } = await postVisitor('pair', { code: code.value });
      const registered = await BoothSync.device(slug);
      const request = { slug, uuid: registered.uuid, code: code.value };
      let grant = await postVisitor('register', request, registered);
      const deadline = Date.now() + 600000;
      if (!change && grant.state === 'pending') {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'btn outline';
        cancel.textContent = 'Cancel';
        cancel.onclick = () => location.reload();
        message.after(cancel);
      }
      while (grant.state === 'pending') {
        message.textContent =
          'Waiting for approval · ' + grant.challenge + ' · Match this ID in the editor under Sync status.';
        if (Date.now() > deadline) throw Error('Approval expired. Please retry.');
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (!pad.isConnected) throw Error('Pairing canceled.');
        grant = await postVisitor('register', { slug, uuid: registered.uuid }, registered);
      }
      if (grant.state !== 'approved') throw Error('Display approval required.');
      registered.number = grant.number;
      registered.blocked = false;
      registered.approved = true;
      await BoothSync.mark(slug, registered);
      stage = 'files';
      pad.classList.add('downloading');
      navigator.storage?.persist?.().catch(() => {});
      message.textContent = 'Syncing…';
      const fresh = await getCatalog(slug, '', 7500, registered);
      const saved = await saveOffline(fresh, registered);
      if (!pad.isConnected) throw Error('Pairing canceled.');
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
      display();
      flush();
    } catch (err) {
      connecting = false;
      message.parentElement?.querySelector('button.outline')?.remove();
      pad.classList.remove('downloading');
      pad.querySelector('#pairFiles').hidden = true;
      if (change && modal.open) modal.querySelector('.dialogtitle button').disabled = false;
      code.disabled = false;
      go.disabled = false;
      const msg =
        stage === 'files'
          ? 'Could not save the show. Check the connection and available storage, then retry.'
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
// Keep browser installation prompts away from visitors. Staff can use Add to Home Screen.
window.addEventListener('beforeinstallprompt', (e) => e.preventDefault());
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.altKey && e.code === 'KeyS') {
    e.preventDefault();
    showStaff();
    return;
  }
  if (!$('#pair') || connecting || e.ctrlKey || e.altKey || e.metaKey) return;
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
document.addEventListener('visitended', reconnect);
window.addEventListener('online', reconnect);
window.addEventListener('offline', () => {
  online = false;
  syncState();
});
setInterval(reconnect, 20000);
(async () => {
  icons = await api('./assets/icons.json');
  key = await BoothSync.active();
  show = key && (await BoothSync.catalog(key));
  if (!show) {
    pairScreen();
    return;
  }
  device = await BoothSync.device(key);
  if (!device.approved) {
    pairScreen();
    return;
  }
  if (device.blocked) {
    await lockDisplay({ blocked: true });
    checkUnlock();
    return;
  }
  // Even when the server version hasn't changed, repair an evicted cache at the next connection.
  repairCache = !await cachedFilesPresent(show);
  if (repairCache) content = 'failed';
  lastSync = (await BoothSync.lastSync(key)) || 0;
  online = navigator.onLine;
  flush();
  if (online) {
    root.innerHTML = '<div class="loading" role="status">Syncing…</div>';
    await Promise.race([updateContent(false, true), new Promise((resolve) => setTimeout(resolve, 2600))]);
  }
  display();
})().catch(startupError);
