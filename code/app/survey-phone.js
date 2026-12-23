'use strict';
// The survey page owns the QR, its deadline and status requests. No answers
// come back from a phone to the kiosk.
function surveyPhoneButton(primary = false) {
  return `<button type="button" class="btn ${primary ? 'dark' : 'outline'}" data-survey-scan>${icon('scan',20)}Scan to answer</button>`;
}
function surveyPhonePanel(form) {
  return `<section class="content surveyView"><div class="answered surveyPhone">
    <h1>${esc(form.title)}</h1>
    <div class="phoneState" role="status">${surveyRun.link ? '' : surveyPhoneButton(true)}</div>
    <div class="surveyNav"></div>
  </div></section>`;
}
function bindSurveyPhone(ctx, state) {
  const {node, signal} = ctx;
  const survey = activeSurvey(show);
  const current = () => !signal.aborted && state === surveyRun && !state.done;
  const payload = ticket => ({slug:key, device:device.uuid, ticket});
  function cancel(ticket) {
    if (!ticket) return;
    fetch(BoothSync.service('survey-cancel', device), {
      method:'POST', keepalive:true,
      headers:{'X-Booth':'1', 'Content-Type':'application/json', ...BoothSync.headers(key,device)},
      body:JSON.stringify(payload(ticket)),
    }).catch(() => {});
  }
  function stop() {
    clearTimeout(ctx.phonePoll);
    if (!state.link?.claimed) {
      cancel(state.link?.ticket);
      state.link = null;
    }
  }
  function manual() {
    if (!current() || state.link?.claimed) return;
    stop();
    state.manual = true;
    visitorNav.refresh();
  }
  function renderLink() {
    const link = state.link;
    if (!link) return;
    const status = node.querySelector('.phoneState'), buttons = node.querySelector('.surveyPhone .surveyNav');
    if (link.claimed) {
      status.innerHTML = `${icon('circle-check',44)}<p>Continue on your phone. You can leave this screen.</p>`;
      buttons.innerHTML = '';
      return;
    }
    status.innerHTML = link.error ? `<p>${esc(link.error)}</p>` :
      link.qr ? `<div class="phoneCode">${link.qr}</div><p>Scan and tap Start on your phone within ${link.seconds} seconds.</p>` :
      '<p>Creating your code…</p>';
    buttons.innerHTML = (survey.channel === 'both' || link.error ?
      '<button type="button" class="btn outline" data-survey-here>Answer here</button>' : '') +
      (link.qr || link.error ? '<button type="button" class="btn dark" data-survey-scan>New QR code</button>' : '');
  }
  const later = link => {
    clearTimeout(ctx.phonePoll);
    ctx.phonePoll = setTimeout(() => poll(link), 1800);
  };
  function unavailable(link, error) {
    if (!current() || state.link !== link) return;
    if (error.blocked || error.disconnected) return lockDisplay(error);
    if (!link.claimed && !error.status) return manual();
    if (link.claimed && (!error.status || error.status >= 500)) return later(link);
    link.qr = '';
    link.claimed = false;
    link.error = error.status === 410 ? 'This code has expired.' :
      error.status === 429 ? 'Please wait before requesting a new code.' : 'Phone survey unavailable.';
    renderLink();
  }
  async function poll(link) {
    if (!current() || state.link !== link) return;
    try {
      const result = await postVisitor('survey-status', payload(link.ticket));
      if (!current() || state.link !== link) return;
      if (result.state === 'done') {
        state.link = null;
        return completeSurvey(ctx,state);
      }
      if (result.state === 'claimed' && !link.claimed) {
        link.claimed = true;
        link.qr = '';
        renderLink();
      }
      later(link);
    } catch (error) { unavailable(link,error); }
  }
  async function open() {
    if (!current() || state.saving || state.link?.claimed) return;
    if (!navigator.onLine) return manual();
    stop();
    const link = state.link = {ticket:crypto.randomUUID()};
    state.active = true;
    visitorNav.refresh();
    idle();
    try {
      const info = await postVisitor('survey-open',{...payload(link.ticket),id:state.id,revision:survey.revision});
      if (!current() || state.link !== link) return cancel(link.ticket);
      const qr = qrcode(0,'M');
      qr.addData(info.url);
      qr.make();
      link.qr = qr.createSvgTag({cellSize:5, scalable:true, alt:'Scan to answer'});
      link.seconds = info.seconds;
      renderLink();
      later(link);
    } catch (error) { unavailable(link,error); }
  }
  if (!ctx.stopSurveyPhone) {
    ctx.stopSurveyPhone = stop;
    ctx.onClick('[data-survey-scan]', open);
    ctx.onClick('[data-survey-here]', manual);
    // A kiosk that starts offline should offer the phone again when it reconnects.
    // Never replace an answer the visitor has already started entering.
    const networkChanged = () => {
      if (!current() || state.link?.claimed || state.manual || state.index || state.saving) return;
      if (!navigator.onLine && state.link) {
        stop();
        visitorNav.refresh();
      } else if (!state.answers.some(v => v !== null)) visitorNav.refresh();
    };
    ctx.on(window,'offline',networkChanged);
    ctx.on(window,'online',networkChanged);
    ctx.on(window,'pagehide',stop);
  }
  renderLink();
  if (state.link?.claimed) later(state.link);
}
