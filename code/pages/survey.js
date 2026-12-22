'use strict';
// The form draft belongs to this visit only. It never becomes part of a lead.
let surveyRun = null;
function activeSurvey(s) {
  const form = (preview && previewData.survey) || s.survey;
  return form?.enabled && form.questions?.length ? form : null;
}
function standAloneSurvey() {
  const form = activeSurvey(show);
  if (!form) return false;
  if (form.placement === 'only') return true;
  return !visitorTabs(availableItems()).some((tab) => tab.name !== 'survey');
}
function continueAfterSurvey() {
  const destination = visitorNav.current.params.destination;
  surveyRun = null;
  visitorNav.navigate('welcome');
  checkIn(destination, true);
}
function finishByVisitor(thanks) {
  if (
    session &&
    activeSurvey(show)?.placement === 'end' &&
    !surveyRun?.done &&
    visitorNav.current?.name !== 'survey'
  ) {
    // The optional exit survey must not keep the previous contact or basket alive.
    masterReset();
    visitorNav.navigate('survey', { ending: true });
    return;
  }
  finish(thanks);
}
function surveyBody(form) {
  // The small branding preview renders without starting a survey.
  const state = surveyRun || { index: 0, answers: [] };
  if (state.done)
    return `<section class="content surveyView"><div class="answered" role="status">${icon('circle-check', 50)}<h1>Thank you!</h1><p>${preview ? 'Preview only. No answers were saved.' : 'Your feedback has been recorded.'}</p>${firstPage(show, availableItems()) === 'survey' ? btn('finish', 'Finish', '', 'dark') : btn('browse:' + firstPage(show, availableItems()), 'Continue exploring', 'arrow-right', 'dark')}</div></section>`;
  const i = state.index,
    q = form.questions[i],
    value = state.answers[i],
    total = form.questions.length;
  const labels = q.type === 'rating' ? ['1', '2', '3', '4', '5'] : q.options;
  const options =
    q.type === 'text'
      ? `<textarea data-touch-keys inputmode="none" autocomplete="off" aria-label="Your answer" maxlength="500" placeholder="Type your answer" rows="4">${esc(value)}</textarea>`
      : `<div class="surveyAnswers ${q.type === 'rating' ? 'surveyRating' : ''}">${labels
          .map((label, j) => {
            const num = q.type === 'rating' ? j + 1 : j;
            const selected = q.type === 'multi' ? value?.includes(num) : value === num;
            return `<label><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="answer" value="${num}" ${selected ? 'checked' : ''}><span>${esc(label)}</span></label>`;
          })
          .join(
            '',
          )}</div>${q.type === 'rating' ? '<div class="surveyScale"><span>Low</span><span>High</span></div>' : ''}`;
  return `<section class="content surveyView"><form id="visitorSurvey" autocomplete="off">
   <div class="surveyLine"><strong>${esc(form.title)}</strong><span>${i + 1} / ${total}</span></div>
   <progress aria-label="Survey progress" value="${i + 1}" max="${total}"></progress>
   <booth-scroll label="answers"><h1 id="surveyPrompt">${esc(q.prompt)}</h1>
   <p>${{ rating: 'Choose a rating', single: 'Choose one', multi: 'Choose all that apply', text: 'Write a short answer' }[q.type]} · ${q.required ? 'Required' : 'Optional'}</p>
   <div role="group" aria-labelledby="surveyPrompt">${options}</div></booth-scroll>
   <div class="surveyError" role="alert"></div>
   <div class="surveyNav">${i ? '<button class="btn outline" type="button" data-step-back>Back</button>' : ''}<button type="submit" class="btn dark">${i === total - 1 ? 'Submit survey' : 'Next'}${icon('arrow-right', 18)}</button></div>
   </form></section>`;
}
function bindSurvey({ node, params }) {
  const form = node.querySelector('#visitorSurvey');
  if (!form) return;
  const survey = activeSurvey(show),
    state = surveyRun,
    i = state.index,
    q = survey.questions[i];
  const error = form.querySelector('.surveyError');
  const capture = () => {
    state.active = true;
    error.textContent = '';
    const selected = [...form.querySelectorAll('input:checked')].map((el) => Number(el.value));
    state.answers[i] =
      q.type === 'text'
        ? form.querySelector('textarea').value
        : q.type === 'multi'
          ? selected
          : (selected[0] ?? null);
  };
  form.oninput = capture;
  form.addEventListener(
    'pointerdown',
    () => {
      state.active = true;
    },
    { once: true },
  );
  const back = form.querySelector('[data-step-back]');
  if (back)
    back.onclick = () => {
      if (state.saving) return;
      capture();
      state.index--;
      visitorNav.refresh();
    };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (state.saving || state.done || state !== surveyRun) return;
    capture();
    const answers = state.answers.map((v) =>
      typeof v === 'string' ? v.trim() || null : Array.isArray(v) && !v.length ? null : v,
    );
    if (q.required && answers[i] === null) {
      error.textContent = 'Please answer this question to continue.';
      return;
    }
    if (i + 1 < survey.questions.length) {
      state.index++;
      visitorNav.refresh();
      return;
    }
    if (answers.every((v) => v === null)) {
      error.textContent = 'Answer at least one question before submitting.';
      return;
    }
    state.saving = true;
    form.inert = true;
    try {
      if (!preview) await queueSurvey(state.id, survey.revision, answers);
      state.done = true;
      state.answers = [];
      if (surveyRun !== state || !node.isConnected) return;
      if (params.entering) continueAfterSurvey();
      else if (params.ending || params.only) finish(true);
      else visitorNav.refresh();
    } catch {
      error.textContent = 'Unable to save your answers on this device. Please try again.';
    } finally {
      form.inert = false;
      state.saving = false;
    }
  };
}
function renderSurvey(ctx) {
  const form = activeSurvey(show);
  surveyRun ??= { id: crypto.randomUUID(), index: 0, answers: Array(form.questions.length).fill(null) };
  if (ctx.params.entering || ctx.params.ending) surveyRun.active = true;
  renderVisitor(ctx, true);
  bindSurvey(ctx);
}
visitorNav.register('survey', {
  menu: { title: 'Survey', icon: 'square-pen', order: 100, available: (a) => a.survey },
  content: (s) => surveyBody(activeSurvey(s)),
  route: {
    write: ({ params }) => params.entering || params.ending || params.only ? null : {},
    read: (_, available) => available.survey ? {} : null,
  },
  beforeShow: renderSurvey,
  update: renderSurvey,
  onReset() {
    surveyRun = null;
  },
});
