'use strict';
// Both renderers use the same option numbers, prompts and empty-answer rules.
const surveyInstructions = {
  rating:'Choose a rating', single:'Choose one', multi:'Choose all that apply', text:'Write a short answer',
};
function surveyField(q, value, esc, kiosk = false) {
  if (q.type === 'text') {
    return `<textarea ${kiosk ? 'data-touch-keys inputmode="none"' : ''} autocomplete="off" aria-label="Your answer" maxlength="500" placeholder="Type your answer" rows="4">${esc(value)}</textarea>`;
  }
  const rating = q.type === 'rating', multi = q.type === 'multi';
  const labels = rating ? ['1', '2', '3', '4', '5'] : q.options;
  const choices = labels.map((label, j) => {
    const num = rating ? j + 1 : j;
    const selected = multi ? value?.includes(num) : value === num;
    return `<label><input type="${multi ? 'checkbox' : 'radio'}" name="answer" value="${num}" ${selected ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  });
  const scale = rating ? '<div class="surveyScale"><span>Low</span><span>High</span></div>' : '';
  return `<div class="surveyAnswers ${rating ? 'surveyRating' : ''}">${choices.join('')}</div>${scale}`;
}
function surveyValue(form, q) {
  if (q.type === 'text') return form.querySelector('textarea').value;
  const selected = [...form.querySelectorAll('input:checked')].map((el) => Number(el.value));
  return q.type === 'multi' ? selected : selected[0] ?? null;
}
function cleanSurveyAnswers(values) {
  return values.map(v => typeof v === 'string' ? v.trim() || null : Array.isArray(v) && !v.length ? null : v);
}
