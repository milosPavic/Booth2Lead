'use strict';
// Only the installed app can issue a handoff. The phone never receives a display key.
function wirePhoneEntry(form, items = null) {
  if (!show.phoneEntry) return;
  const option = document.createElement('div');
  option.className = 'phoneStart';
  option.hidden = !online || !navigator.onLine;
  option.innerHTML = `<button type="button" class="btn outline">${icon('scan', 22)}Use my phone</button><span>or enter here</span>`;
  form.querySelector('.field').before(option);
  const panel = document.createElement('section');
  panel.hidden = true;
  panel.className = 'phonePanel pad';
  panel.innerHTML = `<div class="phoneState" role="status"></div>
    <div class="foot"><button type="button" class="btn outline">${icon('arrow-left', 18)}Enter here</button>
    <button type="button" class="btn dark">${icon('refresh-cw', 18)}New QR code</button></div>`;
  form.after(panel);
  const state = panel.querySelector('.phoneState'),
    [back, renew] = panel.querySelectorAll('button');
  const slug = key,
    uuid = device.uuid,
    visit = items ? session.id : crypto.randomUUID();
  let active, timer, paired, lastResponse;
  const base = (ticket) => ({ slug, device: uuid, ticket });
  const current = (ticket) => form.isConnected && active === ticket && !panel.hidden;
  function cancel(ticket) {
    if (!ticket) return;
    fetch(BoothSync.service('phone-cancel', device), {
      method: 'POST',
      headers: { 'X-Booth': '1', 'Content-Type': 'application/json', ...BoothSync.headers(slug, device) },
      body: JSON.stringify(base(ticket)),
      keepalive: true,
    }).catch(() => {});
  }
  function stop() {
    clearTimeout(timer);
    const ticket = active;
    active = null;
    cancel(ticket);
  }
  function manual() {
    stop();
    form.hidden = false;
    panel.hidden = true;
    modal.scrollTop = 0;
  }
  function unavailable(message) {
    stop();
    state.innerHTML = `${icon('scan', 44)}<h3>Phone entry unavailable</h3><p>${esc(message)}</p>`;
    renew.disabled = false;
  }
  async function open() {
    if (!navigator.onLine) return manual();
    stop();
    paired = false;
    const ticket = (active = crypto.randomUUID());
    panel.hidden = false;
    form.hidden = true;
    renew.disabled = true;
    state.innerHTML = '<p>Creating a single-use code…</p>';
    modal.scrollTop = 0;
    try {
      const request = { ...base(ticket), visit, purpose: items ? 'basket' : 'checkin' };
      if (items) {
        request.start = session.start;
        request.items = items.map((m) =>
          m.type === 'product' ? { kind: 'product', id: m.id.slice(1) } : { kind: 'media', id: m.id },
        );
      }
      const res = await postVisitor('phone-open', request);
      if (!current(ticket)) {
        cancel(ticket);
        return;
      }
      const qr = qrcode(0, 'M');
      lastResponse = performance.now();
      qr.addData(res.url);
      qr.make();
      state.innerHTML = `<h3>Scan with your phone</h3>
      <div class="phoneCode">${qr.createSvgTag({ cellSize: 5, scalable: true, alt: 'One-time entry code' })}</div>
      <p>Scan within ${res.expires - res.issued} seconds. A four-digit code will appear here.</p>`;
      renew.disabled = false;
      timer = setTimeout(() => poll(ticket), 1100);
    } catch (e) {
      if (!current(ticket)) return;
      if (!e.status) {
        manual();
        option.hidden = true;
        notify('Phone entry is offline. Enter your details here.');
      } else unavailable('Use the touch keyboard or try a new code when connected.');
    }
  }
  async function poll(ticket) {
    if (!current(ticket)) return;
    try {
      const result = await postVisitor('phone-poll', base(ticket));
      if (!current(ticket)) return;
      lastResponse = performance.now();
      if (result.state === 'done') {
        const contact = {
          id: visit, phoneRef: result.phoneRef, tracking: result.tracking, consent: result.consent ?? true,
          formStage: result.formStage, formVersion: result.formVersion,
          consentSource: result.consentSource, trackingSource: result.trackingSource,
        };
        if (items) {
          Object.assign(session, contact);
          session.requested = items.map((m) => ({
            kind: m.type === 'product' ? 'product' : 'media',
            id: m.type === 'product' ? m.id.slice(1) : m.id,
            title: m.title,
          }));
          finishByVisitor(false);
          notify('Your request has been saved.');
        } else {
          start(contact, result.emailHint);
          notify('Checked in with your phone.');
        }
        return;
      }
      if (result.state === 'paired' && !paired) {
        paired = true;
        idle();
        state.innerHTML = `${icon('scan', 42)}<h3>Enter these digits on your phone</h3><strong class="phonePin">${esc(result.pin)}</strong><p>Finish on your phone. Keep this screen open until your details are saved.</p>`;
      }
      timer = setTimeout(() => poll(ticket), 1800);
    } catch (e) {
      if (!current(ticket)) return;
      if (e.status === 410 && !paired) {
        open();
        return;
      }
      if (!e.status && navigator.onLine && performance.now() - lastResponse < 9000) {
        timer = setTimeout(() => poll(ticket), 1800);
        return;
      }
      unavailable('This code is no longer active. Try a new code or enter your details here.');
    }
  }
  option.querySelector('button').onclick = open;
  back.onclick = manual;
  renew.onclick = open;
  const leave = () => {
    if (!panel.hidden) manual();
  };
  window.addEventListener('pagehide', leave);
  window.addEventListener('offline', leave);
  closer = () => {
    stop();
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('offline', leave);
  };
}
