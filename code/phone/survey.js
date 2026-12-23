'use strict';
(() => {
  const title = document.querySelector('#title'), body = document.querySelector('#body');
  const error = document.querySelector('#error');
  const escape = value => {
    const span = document.createElement('span');
    span.textContent = value ?? '';
    return span.innerHTML;
  };
  const storageKey = 'b2l-survey-session';
  let qr = location.hash.slice(1), token = '', answers = [], step = 0, form, timer;
  history.replaceState(null, '', location.pathname);
  // The draft stays in memory. Only the short-lived phone credential survives reload.
  function remember(value) {
    token = value;
    try {
      if (value) sessionStorage.setItem(storageKey,value);
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }
  function end(heading, message) {
    clearTimeout(timer);
    qr = '';
    remember('');
    answers = [];
    error.textContent = '';
    body.innerHTML = `<h1>${heading}</h1><p>${message}</p>`;
  }
  const expired = () => end('Request a new code','Scan a new survey code at the booth to start again.');
  const done = () => end('Thank you!', 'Your feedback has been recorded. You can close this page.');
  async function request(action, data) {
    const res = await fetch('../app/ajax.php?op=survey-'+action, {
      method:'POST', cache:'no-store', credentials:'omit', headers:{'X-Booth':'1','Content-Type':'application/json'},
      body:JSON.stringify(data), signal:AbortSignal.timeout(12000),
    });
    const result = await res.json();
    if (!res.ok) throw Object.assign(Error(result.error), {status:res.status});
    return result;
  }
  function failure(err) {
    if (err.status===410 || err.status===403) return expired();
    error.textContent = err.status && err.status<500 ? err.message : 'Could not confirm your request. Check your connection and try again.';
  }
  function render() {
    error.textContent = '';
    const q = form.questions[step], count = form.questions.length;
    body.innerHTML = `<form autocomplete="off">
      <div class="progress"><progress max="${count}" value="${step+1}" aria-label="Survey progress"></progress><span>${step+1} / ${count}</span></div>
      <h1 id="prompt" tabindex="-1">${escape(q.prompt)}</h1>
      <p>${surveyInstructions[q.type]} · ${q.required ? 'Required' : 'Optional'}</p>
      <div role="group" aria-labelledby="prompt">${surveyField(q,answers[step],escape)}</div>
      <div class="actions">${step ? '<button type="button">Back</button>' : ''}
        <button type="submit">${step+1===count ? 'Submit survey' : 'Next'}</button></div>
    </form>`;
    const panel = body.querySelector('form');
    panel.querySelector('h1').focus({preventScroll:true});
    window.scrollTo(0,0);
    const capture = () => { answers[step]=surveyValue(panel,q); };
    panel.oninput = () => {error.textContent='';};
    if (step) panel.querySelector('[type=button]').onclick = () => {capture(); step--; render();};
    panel.onsubmit = async event => {
      event.preventDefault();
      if (panel.inert || !token) return;
      capture();
      const values = cleanSurveyAnswers(answers);
      if (q.required && values[step]===null) {
        error.textContent='Please answer this question to continue.';
        return;
      }
      if (step+1<count) {step++; render(); return;}
      if (values.every(v=>v===null)) {
        error.textContent='Answer at least one question before submitting.';
        return;
      }
      panel.inert = true;
      error.textContent = '';
      const send = panel.querySelector('[type=submit]');
      send.textContent = 'Submitting…';
      try {
        const result = await request('submit',{token,answers:values});
        if (!result.ok || result.state!=='done') throw Error();
        done();
      } catch (err) {
        if (token) failure(err);
        panel.inert = false;
        send.textContent='Submit survey';
      }
    };
  }
  async function start() {
    const button = body.querySelector('button');
    button.disabled = true;
    error.textContent = '';
    try {
      const result = await request(qr ? 'claim':'resume',{token:qr || token});
      qr = '';
      if (result.state==='done') return done();
      if (result.token) remember(result.token);
      form = result;
      if (/^#[\da-f]{6}$/i.test(form.accent)) document.documentElement.style.setProperty('--brand', form.accent);
      title.textContent = form.title;
      answers = Array(form.questions.length).fill(null);
      timer = setTimeout(expired, form.seconds*1000);
      render();
    } catch (err) {
      failure(err);
      button.disabled = false;
    }
  }
  if (qr) remember('');
  else try {token=sessionStorage.getItem(storageKey) || '';} catch {}
  if (!qr && !token) return expired();
  body.innerHTML = '<h1>Share your feedback</h1><p>You’ll have 10 minutes to answer on your phone. Your answers are kept separate from your contact details.</p><button type="button">Start survey</button>';
  body.querySelector('button').onclick = start;
  if (token) start();
  window.addEventListener('pageshow',event=>{ if(event.persisted) location.reload(); });
})();
