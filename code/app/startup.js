'use strict';
// One application shell per Chrome profile. Catalogs, keys and media stay scoped to each show.
const startupResults = new Map();
const versionNumber = (value) => String(value || '').replace(/^display-/, '');
function versionLine(id, version) {
  const entry = startupResults.get(id);
  const changed = entry?.before && entry.before !== version;
  const label = changed ? `v${entry.before} → v${version}` : `v${version}`;
  const state = entry?.warning ? 'warn' : changed ? 'updated' : '';
  return `<span class="syncVersion" data-state="${state}">${esc(label)}${entry?.warning ? ' · ' + esc(entry.warning) : ''}</span>`;
}
function showUpdateRing() {
  const ring = $('#updateRing');
  if (ring) ring.hidden = false;
}
async function syncSavedShow(item) {
  const { slug, version } = item;
  const owner = await BoothSync.device(slug);
  if (!owner.approved || owner.blocked) return;
  const old = await BoothSync.catalog(slug);
  try {
    const valid = old.shellRevision === shellRevision && await cachedFilesPresent(old);
    const fresh = await getCatalog(slug, valid ? version : '', 4500, owner);
    if (!fresh.unchanged) {
      showUpdateRing();
      await saveOffline(fresh, owner, { background: true });
    }
    startupResults.set(slug, { before: version });
  } catch (err) {
    if (err.blocked || err.disconnected) {
      await BoothSync.mark(slug, { ...owner, approved: false, blocked: !!err.blocked });
      return;
    }
    startupResults.set(slug, { warning: 'Using saved version' });
  }
}
const uploadCount = (queue) => queue.leads + queue.analytics + queue.surveys + queue.prizes + (queue.scores || 0);

// A saved time is historical. Only a live server response can turn the label green.
function uploadLabel(count, { connected, confirmed, sending, failed }) {
  if (count) return { text: sending && connected ? `Sending ${count}…` : `${count} pending`, tone: 'waiting' };
  if (!connected) return { text: 'Offline', tone: 'offline' };
  if (failed) return { text: 'Check upload', tone: 'waiting' };
  if (confirmed) return { text: 'Data synced', tone: 'synced' };
  return { text: 'Checking data…', tone: 'checking' };
}
function bindChooserUploads(menu, saved) {
  if (!menu.isConnected) return;
  const labels = menu.querySelectorAll('.uploadLabel');
  let revision = 0;
  async function check(item, index, pass) {
    const current = () => menu.isConnected && revision === pass && !removing && !key;
    function render(status) {
      if (!current()) return;
      const label = labels[index];
      label.dataset.state = status.tone;
      if (label.textContent !== status.text) label.textContent = status.text;
    }
    const { slug, version } = item;
    let count = 0;
    try {
      let queue = await BoothSync.queue(slug);
      count = uploadCount(queue);
      if (count || !navigator.onLine)
        render(uploadLabel(count, { connected: navigator.onLine, sending: true }));
      if (!current() || !navigator.onLine) return;
      const owner = await BoothSync.device(slug);
      if (!owner.approved || owner.blocked) return render({ text: 'Disconnected', tone: 'offline' });
      if (count) {
        await BoothSync.flush(slug).catch(() => {});
        queue = await BoothSync.queue(slug);
        count = uploadCount(queue);
      }
      if (!current() || !navigator.onLine) return;
      // Report uploads even if the operator disabled catalog updates.
      if (!item.content) {
        const valid = !startupResults.get(slug)?.warning && await cachedFilesPresent(await BoothSync.catalog(slug));
        item.content = valid ? 'ready' : 'failed';
      }
      if (!current()) return;
      const result = await postVisitor('status', {
        slug, device: owner.uuid, version, content: item.content, ...queue,
      }, owner);
      if (!current()) return;
      if (result.dataSyncedAt) await BoothSync.saveSync(slug, result.dataSyncedAt);
      render(uploadLabel(count, { connected: navigator.onLine, confirmed: result.dataSyncedAt }));
      if (result.staffRevision) syncStaffCode(slug, owner, result.staffRevision).catch(() => {});
    } catch (err) {
      if (err.disconnected || err.blocked) return render({ text: 'Disconnected', tone: 'offline' });
      render(uploadLabel(count, { connected: false }));
    }
  }
  function refresh() {
    const pass = ++revision;
    saved.forEach((item, index) => check(item, index, pass));
  }
  menu.addEventListener('check-data', refresh);
  refresh();
}
async function syncOnLaunch(preferred = '', previous = '') {
  const saved = await BoothSync.savedShows();
  const app = versionNumber(shellRevision);
  if (!navigator.onLine || (!saved.length && !navigator.serviceWorker?.controller)) return false;
  startupResults.clear();
  if (saved.length) await chooseShow(false, null, saved, preferred);
  if (preferred && !updateOnStart) showUpdateRing();
  const before = previous || versionNumber(saved.find((s) => s.shellRevision)?.shellRevision) || app;
  try {
    // A new worker installs the whole shell before activation. Reload at most once,
    // before auto-start, so the page runs the installed JavaScript immediately.
    if (!previous) {
      let timer;
      const installed = await Promise.race([
        refreshAppFiles(true),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Update timeout')), 5000); }),
      ]).finally(() => clearTimeout(timer));
      if (installed !== shellRevision) {
        if (preferred) sessionStorage.setItem('b2l-update-selection', preferred);
        sessionStorage.setItem('b2l-upgrading', app);
        location.reload();
        return true;
      }
    }
    startupResults.set('@app', { before });
  } catch {
    startupResults.set('@app', { warning: 'Using saved version' });
  }
  const remaining = saved.slice();
  async function next() {
    while (remaining.length) {
      const item = remaining.shift();
      try {
        await syncSavedShow(item);
      } catch {
        startupResults.set(item.slug, { warning: 'Update incomplete' });
      }
    }
  }
  await Promise.all([next(), next()]);
  return false;
}

function removeControl() {
  return `<button type="button" id="removeShow" class="removeShow">${icon('trash-2', 16)}Remove show</button>`;
}
function confirmRemove(item, authorized = false) {
  if (!item || refreshing || checking || session || document.getElementById('removeDialog')) return;
  const box = document.createElement('dialog');
  box.id = 'removeDialog';
  box.setAttribute('aria-labelledby', 'removeTitle');
  box.innerHTML = `<h2 id="removeTitle">Remove show?</h2>
    <p>Are you sure you want to remove <strong>${esc(item.title)} · v${Number(item.version)}</strong> from this device?</p>
    <p>The slot will be released${navigator.onLine ? '' : ' when you reconnect'}. The show and its data stay in the editor. Local scan backups will be removed.</p>
    <p class="error" role="alert"></p>
    <div><button class="btn outline" type="button" autofocus>Cancel</button>
    <button type="button" class="btn primary" id="confirmRemove">Remove show</button></div>`;
  const cancel = box.querySelector('.outline'), confirm = box.querySelector('#confirmRemove');
  box.oncancel = (e) => { if (removing) e.preventDefault(); };
  box.onclose = () => box.remove();
  cancel.onclick = () => box.close();
  confirm.onclick = async () => {
    if (removing || session || checking || refreshing) return;
    if (!authorized && !await authorizeStaff(item)) return;
    if (!box.open || removing || session || checking || refreshing) return;
    const error = box.querySelector('.error');
    error.textContent = '';
    removing = confirm.disabled = cancel.disabled = true;
    confirm.textContent = 'Checking data…';
    try {
      const slug = item.slug;
      if (key === slug && localError) throw Error('Check device storage and sync before removing.');
      const owner = await BoothSync.device(slug);
      const counts = await BoothSync.queue(slug);
      if (Object.values(counts).some((count) => count > 0) && navigator.onLine)
        await BoothSync.flush(slug).catch(() => {});
      confirm.textContent = 'Removing…';
      const released = await BoothSync.removeShow(slug, owner.uuid);
      try {
        sessionStorage.setItem('b2l-removed', released ? 'released' : 'pending');
      } catch {}
      rememberDisplay();
      changeShow();
    } catch (err) {
      removing = confirm.disabled = cancel.disabled = false;
      confirm.textContent = 'Remove show';
      error.textContent = err.message;
    }
  };
  document.body.append(box);
  box.showModal();
}
