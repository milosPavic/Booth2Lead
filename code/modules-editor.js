'use strict';
// The setup menu and overview use the same module definitions as the individual pages.
function moduleEnabled(id) {
  if (id === 'survey') return !!show.survey?.enabled;
  if (id === 'games') return gamesEnabled(show.games);
  return !!show.modules[id];
}
function surveyTakesOver() {
  return moduleEnabled('survey') && show.survey.placement === 'only';
}
function moduleNav() {
  return (
    `<h4 class="moduleHeading"><button type="button" data-act="page:modules" ${page === 'modules' ? 'aria-current="page"' : ''}>Modules ${icon('arrow-right', 15)}</button></h4>` +
    schema.modules.map((m) => nav(m.name)).join('')
  );
}
function moduleStatus(id) {
  const on = moduleEnabled(id);
  if (on && id !== 'survey' && surveyTakesOver()) return '<span class="moduleState paused">Paused</span>';
  return `<span class="moduleState ${on ? 'on' : ''}">${on ? 'On' : 'Off'}</span>`;
}
function modules() {
  $('#panel').innerHTML = `<section class="moduleList panel" aria-label="Show modules">${schema.modules
    .map(
      (m) => `<button type="button" class="moduleLink" data-act="page:${m.name}">
    <span class="moduleIcon">${icon(m.icon, 22)}</span>
    <span class="moduleSummary"><strong>${esc(m.title)}</strong><small>${esc(m.description)}</small></span>
    ${moduleStatus(m.name)}${icon('chevron-right', 19)}
    </button>`,
    )
    .join('')}</section>
    <p class="moduleHelp">${icon('chart', 17)} Tracking preferences are in ${btn('page:analytics', 'Analytics', 'arrow-right', 'outline')} </p>`;
}
function moduleSwitch(name, label, on) {
  return `<label class="moduleSwitch"><strong>${esc(label)}</strong><input class="switch" type="checkbox" name="${name}" ${on ? 'checked' : ''}></label>`;
}
function surveyModeNote() {
  return `<div class="onlyNotice">${icon('square-pen', 18)}<span><strong>Survey only</strong> is active. Other modules will resume when you switch back to With kiosk.</span>${btn('page:survey', 'Survey settings', '', 'outline')}</div>`;
}
const cardFields = [
  ['person', 'Contact name', 'text', 95, 'Alex Morgan'],
  ['jobTitle', 'Job title', 'text', 95, 'Sales manager'],
  ['email', 'Work email', 'email', 180, 'hello@company.com'],
  ['phone', 'Work phone', 'tel', 45, '+1 555 010 1234'],
  ['website', 'Website', 'url', 250, 'https://company.com'],
  ['address', 'Office address', 'text', 160, 'Street, city, state, ZIP'],
];
function businessSettings() {
  const card = show.businessCard || {};
  return `<div class="cardEditor"><div>
    <label class="tick"><input type="checkbox" name="requireEmail" ${card.requireEmail !== false ? 'checked' : ''}>Require a visitor email before showing the QR code</label>
    <p class="hint" id="cardPolicy"></p>
    <div class="cardInputs">${cardFields.map(([name, title, type, max, hint]) =>
      `<label class="field">${title}<input type="${type}" name="${name}" value="${esc(card[name])}" maxlength="${max}" placeholder="${hint}"></label>`
    ).join('')}</div>
    <p class="hint">Include a work email or phone number. The company name and logo come from Show settings and Branding.</p>
  </div><div class="cardSample"><h3>Card preview</h3><div id="cardSample"></div>
    <p class="hint">Scan to test the contact on your phone. This QR code works offline.</p>
  </div></div>`;
}
function readBusinessCard(form) {
  return {
    requireEmail: form.elements.requireEmail.checked,
    ...Object.fromEntries(cardFields.map(([name]) => [name, form.elements[name].value.trim()])),
  };
}
function initBusinessCard(form) {
  const sample = $('#cardSample');
  const brand = brandFor(show);
  paintBrand(sample, brand);
  let refresh;
  const render = () => {
    const card = readBusinessCard(form);
    $('#cardPolicy').textContent = card.requireEmail
      ? 'Visitors who already provided an email can scan immediately. New signups appear in Leads.'
      : 'Anyone can save this contact without sharing their details.';
    try {
      sample.innerHTML = card.email || card.phone
        ? businessCardView(show, card, brand)
        : '<p>Enter a work email or phone number to preview your QR code.</p>';
    } catch {
      sample.textContent = 'Shorten the contact details to generate a QR code.';
    }
  };
  form.addEventListener('input', () => {
    clearTimeout(refresh);
    refresh = setTimeout(() => { if (form.isConnected) render(); }, 160);
  });
  render();
}
function moduleSettings(id) {
  const label = {
    checkin: 'Enable visitor check-in',
    basket: 'Enable basket',
    businesscard: 'Enable digital business card',
  }[id];
  let content = '';
  if (id === 'checkin')
    content = `<label class="field">Check-in heading<input name="heading" maxlength="95" value="${esc(show.checkin?.heading)}" placeholder="Visitor check-in"></label>
  <label class="tick"><input type="checkbox" name="askName" ${show.checkin?.askName !== false ? 'checked' : ''}>Show optional name field</label>
  <p class="hint">Visitors can enter an email or continue as guests. The basket asks guests for an email when they request materials.</p>`;
  if (id === 'basket') content = deliverySettings();
  if (id === 'businesscard') content = businessSettings();
  $('#panel').innerHTML = `<form id="moduleForm" class="panel">
    ${moduleSwitch(id, label, moduleEnabled(id))}
    <div class="moduleOptions">${content}</div>
    ${
      id === 'checkin'
        ? `<div class="phoneOption">
    <label class="tick"><input type="checkbox" name="phoneEntry" ${show.phoneEntry !== false ? 'checked' : ''}>Offer phone entry by QR code</label>
    <p class="hint">Available at check-in and in the basket for guests. Each code is valid for one scan within 90 seconds. The visitor confirms four digits shown on the display.</p>
    <p class="hint">${show.phoneReady ? 'Available on connected displays. Preview uses the touch keyboard only.' : 'QR requires a public HTTPS address (B2L_PUBLIC_URL). This local demo uses the touch keyboard.'}</p></div>`
        : ''
    }
    <div class="foot"><button type="submit" class="btn primary">Save changes</button></div></form>`;
  const form = $('#moduleForm');
  if (id === 'basket') initDelivery(form);
  if (id === 'businesscard') initBusinessCard(form);
  const options = form.querySelector('.moduleOptions');
  const paint = () => {
    options.hidden = !form.elements[id].checked;
    if (id === 'businesscard')
      options.querySelectorAll('input').forEach((input) => { input.disabled = options.hidden; });
  };
  form.elements[id].addEventListener('change', paint);
  paint();
  form.onsubmit = submit(async (f) => {
    const fields = f.elements,
      enabled = fields[id].checked;
    const next = { ...show, modules: { ...show.modules, [id]: enabled } };
    if (id === 'businesscard' && enabled) next.businessCard = readBusinessCard(f);
    if (id === 'checkin') {
      next.phoneEntry = fields.phoneEntry.checked;
      next.checkin = { heading: fields.heading.value.trim(), askName: fields.askName.checked };
    }
    if (id === 'basket' && enabled)
      next.delivery = {
        ...show.delivery,
        mode: fields.deliveryMode.value,
        days: Number(fields.days.value),
        limit: Number(fields.limit.value),
        staffEmail: fields.staffEmail.value.trim(),
      };
    await save(next, pages[id][0] + ' saved');
  });
}
function analyticsSettings() {
  dialog(
    'Tracking settings',
    `<form id="trackingForm" class="pad">
    ${moduleSwitch('analytics', 'Enable engagement analytics', show.modules.analytics)}
    <p class="hint">Track visits, views and time spent on each item. Visitors decide whether to link this activity with their contact details. Turning tracking off keeps existing reports and survey responses.</p>
    ${footer()}</form>`,
  );
  $('#trackingForm').onsubmit = submit((f) =>
    save(
      { ...show, modules: { ...show.modules, analytics: f.elements.analytics.checked } },
      'Tracking settings saved',
    ),
  );
}
