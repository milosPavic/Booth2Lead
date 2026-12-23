'use strict';
let surveyDraft = null;
const surveyTypes = {
  rating: 'Rating 1–5',
  single: 'Single choice',
  multi: 'Multiple choice',
  text: 'Short text',
};
const hasChoices = (type) => type === 'single' || type === 'multi';
function surveyEditor() {
  surveyDraft ??= structuredClone(
    show.survey || {
      enabled: false,
      title: 'Your feedback',
      placement: 'tab',
      questions: [{ type: 'rating', prompt: 'How would you rate your visit?', required: true, options: [] }],
    },
  );
  const draft = surveyDraft;
  draft.channel ??= 'kiosk';
  const panel = $('#panel');
  panel.innerHTML = `<div class="surveyTools"><div class="seg">
   ${btn('buildSurvey', 'Questions', 'square-pen', 'chosen', 'aria-pressed="true"')}
   ${btn('reviewSurvey', 'Results', 'chart', '', 'aria-pressed="false"')}</div>
   <div id="resultActions" class="actions" hidden>${btn('refreshResults', 'Refresh', 'refresh-cw', 'outline')}${btn('surveyCSV', 'Export CSV', 'download', 'primary', 'disabled')}</div></div>
   <form id="surveyForm">
   <div class="panel surveySettings">
    <label class="surveyRow">Enable survey<input class="switch" type="checkbox" name="enabled" ${draft.enabled ? 'checked' : ''}></label>
    <label class="field">Survey title<input name="title" required maxlength="100" value="${esc(draft.title)}"></label>
    <div class="field">Display mode<div class="seg">
    ${btn('placement:only', 'Survey only')}${btn('placement:kiosk', 'With kiosk')}</div></div>
    <div class="field" id="surveyPlacement">When to show<div class="seg">
    ${btn('placement:start', 'At entry')}
    ${btn('placement:tab', 'Survey tab', '', '', 'aria-pressed="' + (draft.placement === 'tab') + '"')}
    ${btn('placement:end', 'End of visit', '', '', 'aria-pressed="' + (draft.placement === 'end') + '"')}</div></div>
    <p class="hint" id="surveyHint"></p>
    <div class="field">Answer on<div class="seg" role="group" aria-label="Answer on">
      ${btn('channel:kiosk','On kiosk')}${btn('channel:phone','On phone')}${btn('channel:both','Both')}
    </div></div>
    <p class="hint" id="surveyChannelHint"></p>
    <p class="hint">Answers are saved separately from visitor contacts. Use Preview to try the survey without collecting responses.</p>
   </div>
   <div class="questionStack"><div id="questionList"></div>${btn('addQuestion', 'Add question', 'plus', 'outline')}<p role="alert" class="error"></p></div>
   </form><section id="surveyResults" hidden></section>`;
  const f = $('#surveyForm'),
    list = $('#questionList'),
    results = $('#surveyResults');
  let lastKiosk = draft.placement === 'only' ? 'tab' : draft.placement;
  function paintSettings() {
    f.querySelectorAll('[data-act^="placement:"]').forEach((b) =>
      b.setAttribute('aria-pressed', b.dataset.act === 'placement:' + draft.placement),
    );
    f.querySelector('[data-act="placement:kiosk"]').setAttribute('aria-pressed', draft.placement !== 'only');
    for (const b of f.querySelectorAll('[data-act^="channel:"]'))
      b.setAttribute('aria-pressed', b.dataset.act === 'channel:' + draft.channel);
    const hint = $('#surveyChannelHint');
    hint.hidden = draft.channel === 'kiosk';
    hint.textContent = show.phoneReady ?
      'Scan to answer opens the same questions on a phone. If offline, visitors can answer here.' :
      'Phone surveys need a public HTTPS address. Until it is configured, visitors can answer on the kiosk.';
    $('#surveyPlacement').hidden = draft.placement === 'only';
    $('#surveyHint').textContent = {
      only: 'All displays open directly on the survey. Products, media, games and the basket stay hidden.',
      start: 'Offer a survey before check-in. Visitors can skip it and continue to their chosen tab.',
      tab: 'Visitors can open the Survey tab whenever they like.',
      end: 'Offer the survey after End visit or a basket request. Visitors can skip it.',
    }[draft.placement];
  }
  paintSettings();
  function renderQuestions(focusIndex = null) {
    list.innerHTML = draft.questions
      .map(
        (q, i) => `<section class="panel surveyQuestion" data-index="${i}">
     <div class="surveyRow"><strong>Question ${i + 1}</strong><div class="actions">
     ${i ? ib('raiseQ', 'arrow-up', 'Move question up') : ''}${i < draft.questions.length - 1 ? ib('lowerQ', 'arrow-down', 'Move question down') : ''}${draft.questions.length > 1 ? ib('removeQ', 'trash-2', 'Remove question') : ''}</div></div>
     <label class="field">Question text<input name="prompt" maxlength="240" required value="${esc(q.prompt)}" placeholder="What would you like to ask?"></label>
     <div class="surveyPair"><label class="field">Answer type<select name="type">${Object.entries(surveyTypes)
       .map(([id, label]) => `<option value="${id}" ${id === q.type ? 'selected' : ''}>${label}</option>`)
       .join('')}</select></label>
     <label class="tick"><input name="required" type="checkbox" ${q.required ? 'checked' : ''}>Required</label></div>
     ${hasChoices(q.type) ? `<label class="field surveyOptions">Choices · one per line<textarea name="options" rows="4" maxlength="1500" required placeholder="Products&#10;Services&#10;Pricing">${esc(q.options.join('\n'))}</textarea></label>` : ''}
     </section>`,
      )
      .join('');
    f.querySelector('[data-act="addQuestion"]').disabled = draft.questions.length >= 20;
    if (focusIndex !== null) list.children[focusIndex]?.querySelector('input[name=prompt]').focus();
  }
  renderQuestions();
  f.oninput = (e) => {
    const el = e.target,
      idx = el.closest('[data-index]')?.dataset.index;
    const obj = idx === undefined ? draft : draft.questions[idx];
    el.setCustomValidity('');
    obj[el.name] =
      el.type === 'checkbox' ? el.checked : el.name === 'options' ? el.value.split('\n') : el.value;
  };
  f.onchange = (e) => {
    if (e.target.name === 'type') renderQuestions();
  };
  f.onsubmit = submit(async () => {
    await save({ ...show, survey: readSurveyDraft() }, 'Survey saved');
  });
  const view = (review) => {
    f.hidden = review;
    results.hidden = !review;
    if (!review) request++;
    $('#saveSurvey').hidden = review;
    $('#resultActions').hidden = !review;
    for (const b of panel.querySelectorAll('.surveyTools .seg button')) {
      const active = b.dataset.act === (review ? 'reviewSurvey' : 'buildSurvey');
      b.setAttribute('aria-pressed', active);
      b.classList.toggle('chosen', active);
    }
  };
  // The editor reuses #panel on navigation. Bind only to children of this screen.
  f.onclick = (e) => {
    const button = e.target.closest('button[data-act]');
    if (!button) return;
    const [action, id] = button.dataset.act.split(':');
    const i = Number(button.closest('[data-index]')?.dataset.index);
    const questions = draft.questions;
    if (action === 'channel') {
      draft.channel = id;
      paintSettings();
      return;
    }
    if (action === 'placement') {
      draft.placement = id === 'kiosk' ? lastKiosk : id;
      if (draft.placement !== 'only') lastKiosk = draft.placement;
      paintSettings();
      return;
    }
    if (action === 'addQuestion') {
      questions.push({ type: 'single', prompt: '', options: [], required: false });
      renderQuestions(questions.length - 1);
      return;
    }
    if (action === 'removeQ') questions.splice(i, 1);
    else if (action === 'raiseQ' || action === 'lowerQ') {
      const dest = i + (action === 'raiseQ' ? -1 : 1);
      [questions[i], questions[dest]] = [questions[dest], questions[i]];
    } else return;
    renderQuestions();
  };
  let report = null,
    request = 0;
  const csv = panel.querySelector('[data-act="surveyCSV"]');
  panel.querySelector('.surveyTools').onclick = async (e) => {
    const action = e.target.closest('button')?.dataset.act;
    if (action === 'buildSurvey') {
      view(false);
      return;
    }
    if (action === 'surveyCSV') {
      if (report) exportSurvey(report);
      return;
    }
    if (action !== 'reviewSurvey' && action !== 'refreshResults') return;
    const seq = ++request;
    view(true);
    csv.disabled = true;
    results.innerHTML = '<p role="status">Loading responses…</p>';
    try {
      const versions = await api('./api.php?op=survey-results&show=' + encodeURIComponent(show.slug));
      if (!results.isConnected || seq !== request) return;
      if (!versions.length) {
        results.innerHTML = empty(
          'chart',
          'No responses yet',
          'Enable the survey and save it to start collecting feedback.',
        );
        return;
      }
      results.innerHTML = `<div class="surveyResultsHead"><label class="field">Survey version<select id="surveyVersion">${versions.map(({ form, version }, i) => `<option value="${i}">${esc(form.title)} · v${version}${form.revision === show.survey?.revision ? ' (current)' : ''}</option>`).join('')}</select></label><strong id="responseCount"></strong></div><div id="surveySummary"></div>`;
      const select = $('#surveyVersion');
      const index = versions.findIndex(
        (v) => v.form.revision === (report?.form.revision || show.survey?.revision),
      );
      select.value = String(Math.max(index, 0));
      select.onchange = () => {
        report = versions[Number(select.value)];
        csv.disabled = !report.responses.length;
        $('#responseCount').textContent =
          report.responses.length + (report.responses.length === 1 ? ' response' : ' responses');
        $('#surveySummary').innerHTML = renderResults(report);
      };
      select.onchange();
    } catch (err) {
      if (seq === request) results.textContent = err.message;
    }
  };
}
function readSurveyDraft() {
  const form = structuredClone(surveyDraft);
  form.title = form.title.trim();
  for (const [i, q] of form.questions.entries()) {
    q.prompt = q.prompt.trim();
    q.options = hasChoices(q.type) ? q.options.map((x) => x.trim()).filter(Boolean) : [];
    const bad =
      hasChoices(q.type) &&
      (q.options.length < 2 ||
        q.options.length > 12 ||
        q.options.some((x) => x.length > 100) ||
        new Set(q.options).size !== q.options.length);
    if (!form.title || !q.prompt || bad) {
      const el = !form.title
        ? $('#surveyForm [name=title]')
        : $('#questionList').children[i].querySelector(q.prompt ? 'textarea' : '[name=prompt]');
      const msg =
        bad && q.prompt && form.title
          ? 'Enter 2 to 12 different choices, up to 100 characters each.'
          : 'Please enter a title and question text.';
      el.setCustomValidity(msg);
      el.reportValidity();
      throw Error(msg);
    }
  }
  return form;
}
function previewSurvey() {
  if ($('#surveyForm').hidden) {
    startPreview();
    return;
  }
  if (!$('#surveyForm').reportValidity()) return;
  const form = readSurveyDraft();
  closeDialog();
  preview = true;
  previewData = { survey: { ...form, enabled: true } };
  surveyRun = null;
  session = null;
  if (standAloneSurvey()) return returnToIdle();
  if (form.placement === 'start') return checkIn();
  if (form.placement === 'end') return visitorNav.navigate('survey', { ending: true });
  entryChoice = 'survey';
  start();
}
function renderResults({ form, responses }) {
  if (!responses.length)
    return empty('chart', 'No responses yet', 'Answers appear here after a display syncs with the server.');
  const sources = new Map();
  for (const r of responses) {
    const label = station(r.station);
    const counts = sources.get(label) || { kiosk:0, phone:0 };
    counts[r.channel === 'phone' ? 'phone' : 'kiosk']++;
    sources.set(label, counts);
  }
  const summary = [...sources].map(([label, counts]) =>
    `<p class="hint">Display ${esc(label)} · ${counts.kiosk} on kiosk · ${counts.phone} on phone</p>`).join('');
  return summary + form.questions
    .map((q, i) => {
      const answers = responses.map((r) => r.answers[i]).filter((v) => v !== null);
      const mean =
        q.type === 'rating' && answers.length
          ? ' · Average ' + (answers.reduce((a, b) => a + b, 0) / answers.length).toFixed(1) + ' / 5'
          : '';
      const header = `<h3>${i + 1}. ${esc(q.prompt)}</h3><p class="hint">${answers.length} answered · ${responses.length - answers.length} skipped${mean}${q.type === 'multi' ? ' · Multiple choices allowed' : ''}</p>`;
      let body = '';
      if (q.type === 'text')
        body = `<div class="surveyComments">${answers.map((v) => '<p>' + esc(v) + '</p>').join('')}</div>`;
      else {
        const labels = q.type === 'rating' ? [1, 2, 3, 4, 5] : q.options;
        body = labels
          .map((label, j) => {
            const value = q.type === 'rating' ? label : j;
            const count = answers.filter((a) => (Array.isArray(a) ? a.includes(value) : a === value)).length;
            const pct = answers.length ? Math.round((count / answers.length) * 100) : 0;
            return `<div class="resultBar"><span>${esc(label)}</span><progress value="${pct}" max="100" aria-label="${esc(label)}"></progress><b>${count} · ${pct}%</b></div>`;
          })
          .join('');
      }
      return `<section class="panel">${header}${body}</section>`;
    })
    .join('');
}
function exportSurvey({ form, version, responses }) {
  const rows = [['Submitted UTC', 'Display', 'Channel', ...form.questions.map((q) => q.prompt)]];
  for (const r of responses)
    rows.push([
      new Date(r.ts).toISOString(),
      station(r.station),
      r.channel === 'phone' ? 'Phone' : 'Kiosk',
      ...r.answers.map((a, i) => {
        const q = form.questions[i];
        if (a === null) return '';
        return q.type === 'single'
          ? q.options[a]
          : q.type === 'multi'
            ? a.map((j) => q.options[j]).join(' | ')
            : a;
      }),
    ]);
  downloadRows(rows, show.slug + '-survey-v' + version + '.csv');
}
