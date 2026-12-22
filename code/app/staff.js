'use strict';

function showCodePad() {
  return `<div class="numberPad">${[...'0123456789ABCDEF', 'Clear', 'Delete'].map((n) => `<button type="button" data-digit="${n}" class="${n.length > 1 ? 'smallKey' : ''}">${n}</button>`).join('')}</div>`;
}

// Keep the verifier separate from the shared catalog. Each device has a
// different salt, and rotating the code need not change the catalog version.
const staffChecks = new Map();
async function syncStaffCode(slug, owner, revision) {
  if (staffChecks.has(slug)) return staffChecks.get(slug);
  const task = (async () => {
    const saved = await BoothSync.staff(slug);
    if (revision && saved?.revision === revision) return saved;
    // Once the server announces a change, an interrupted update must not
    // silently restore access with the old code.
    if (revision && saved) await BoothSync.saveStaff(slug, null);
    const result = await postVisitor('staff-code', {
      slug, device: owner.uuid, revision: saved?.revision,
    }, owner);
    if (saved && result.revision === saved.revision) return saved;
    if (!/^[a-f0-9]{6}$/.test(result.revision) || !/^[a-f0-9]{64}$/.test(result.proof))
      throw Error('Invalid staff access response.');
    const check = { revision: result.revision, proof: result.proof };
    await BoothSync.saveStaff(slug, check);
    return check;
  })();
  staffChecks.set(slug, task);
  try { return await task; } finally { staffChecks.delete(slug); }
}

async function checkStaffCode(slug, code) {
  const owner = await BoothSync.device(slug);
  if (!owner.approved || owner.blocked) return 'Display unavailable.';
  const attempts = await BoothSync.attempts(slug);
  const wait = 'Too many attempts. Try again in a minute.';
  if (attempts?.until > Date.now()) return wait;
  let check;
  if (navigator.onLine) {
    try { check = await syncStaffCode(slug, owner); }
    catch (err) {
      if (err.status) throw err;
    }
  }
  check ||= await BoothSync.staff(slug);
  if (!check) return 'Connect to the internet to sync this show first.';
  const encode = (value) => new TextEncoder().encode(value);
  const secret = await crypto.subtle.importKey('raw', encode(code), 'PBKDF2', false, ['deriveBits']);
  const salt = encode(`Booth2Lead:${check.previousSalt || slug}:${owner.uuid}:${check.revision}`);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, secret, 256);
  const proof = Array.from(new Uint8Array(bits), n => n.toString(16).padStart(2, '0')).join('');
  if (proof !== check.proof) {
    const count = (attempts?.count || 0) + 1;
    const locked = count >= 5;
    await BoothSync.saveAttempts(slug, locked ? { until: Date.now() + 60000 } : { count });
    return locked ? wait : 'Incorrect show code. Try again.';
  }
  await BoothSync.saveAttempts(slug, null);
  return '';
}

function authorizeStaff(item) {
  if ($('#staffGate')) return false;
  const box = document.createElement('dialog');
  box.id = 'staffGate';
  box.setAttribute('aria-labelledby', 'staffTitle');
  box.innerHTML = `<div><h2 id="staffTitle">Enter show code</h2>
    <p>${esc(item.title)}</p><output aria-label="Show code"></output>
    <div role="status"></div></div>
    ${showCodePad()}
    <div class="gateActions"><button type="button" class="btn outline" autofocus>Cancel</button>
    <button type="button" class="btn primary" disabled>Continue</button></div>`;
  const next = box.querySelector('.primary'), mask = box.querySelector('output');
  const message = box.querySelector('[role=status]');
  let code = '', busy = false, timer;
  function edit(value) {
    if (busy) return;
    clearTimeout(timer);
    timer = setTimeout(() => box.close(), 45000);
    code = value.slice(0, 6);
    mask.textContent = '●'.repeat(code.length) + '○'.repeat(6 - code.length);
    message.textContent = '';
    next.disabled = code.length !== 6;
  }
  function press(n) {
    if (n) edit(n === 'Delete' ? code.slice(0, -1) : n === 'Clear' ? '' : code + n);
  }
  box.onclick = e => press(e.target.dataset.digit);
  box.onkeydown = e => {
    e.stopPropagation();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter' && code.length === 6) next.click();
    else if (/^[0-9a-f]$/i.test(e.key)) press(e.key.toUpperCase());
    else if (e.key === 'Backspace' || e.key === 'Delete') press('Delete');
    else return;
    e.preventDefault();
  };
  next.onclick = async () => {
    if (busy || code.length !== 6) return;
    busy = next.disabled = true;
    message.textContent = 'Checking…';
    let problem;
    try { problem = await checkStaffCode(item.slug, code); }
    catch (err) {
      problem = 'Unable to check access. Please sync and try again.';
      if (key === item.slug && (err.blocked || err.disconnected)) await lockDisplay(err);
    }
    if (!box.open) return;
    if (!problem) return box.close('ok');
    busy = false;
    edit('');
    message.textContent = problem;
  };
  box.querySelector('.outline').onclick = () => box.close();
  return new Promise(resolve => {
    box.onclose = () => {
      clearTimeout(timer);
      code = '';
      box.remove();
      resolve(box.returnValue === 'ok');
    };
    document.body.append(box);
    edit('');
    box.showModal();
  });
}
