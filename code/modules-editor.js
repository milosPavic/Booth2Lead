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
  const on = moduleEnabled(id) || (id === 'checkin' && show.modules.basket);
  if (on && id !== 'survey' && surveyTakesOver()) return '<span class="moduleState paused">Paused</span>';
  let label = on ? 'On' : 'Off';
  if (id === 'checkin' && on) {
    label = show.modules.checkin ? (show.modules.basket ? 'Entry & Send' : 'At entry') : 'On Send';
  }
  return `<span class="moduleState ${on ? 'on' : ''}">${label}</span>`;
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
function contactOptions(stage) {
  const basket = stage === 'basket';
  const config = show.contactForms?.[stage];
  const field = (key, label, on, locked = false) => `<label class="tick"><input type="checkbox"
    name="${stage}${key}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}>${label}</label>`;
  const scanner = !basket && show.modules.badge;
  return `<div class="contactOptions">
    ${field('Name', 'Show optional name field', (basket ? config : show.checkin)?.askName !== false)}
    ${basket ? '' : field('Profile', 'Offer optional company, phone and address fields on the kiosk', !!show.checkin?.askProfile)}
    ${field('Consent', 'Require an “I agree” checkbox', scanner || config?.requireConsent !== false, scanner)}
    ${field('Tracking', 'Offer to link views to contact details', config?.offerTracking !== false, !show.modules.analytics)}
    ${scanner ? '<p class="hint">Badge scans require explicit consent.</p>' : ''}
  </div>`;
}
function readContactOptions(fields, stage) {
  const settings = {
    requireConsent: fields[stage+'Consent'].checked,
    offerTracking: fields[stage+'Tracking'].checked,
  };
  if (stage === 'basket') settings.askName = fields.basketName.checked;
  if (stage === 'checkin' && show.modules.badge)
    settings.requireConsent = show.contactForms?.checkin?.requireConsent !== false;
  return settings;
}
function contactHint() {
  return `<p class="hint contactHint">Without “I agree”, visitors see a short notice about email use.
    ${show.modules.analytics ? 'Views are linked only if the visitor opts in.' : 'Enable Analytics to offer linked views.'}</p>`;
}
function checkinSettings() {
  return `<div class="captureSteps">
    <section class="captureStep" aria-label="At entry">
      ${moduleSwitch('checkin', 'At the start of a visit', show.modules.checkin)}
      <p class="hint">${show.modules.badge ? 'The badge scanner still opens when email check-in is off.' : 'Ask for an email before browsing. Visitors can skip this step.'}</p>
      <div id="entryOptions">
        ${contactOptions('checkin')}
        <label class="field">Check-in heading<input name="heading" maxlength="95" value="${esc(show.checkin?.heading)}" placeholder="Visitor check-in"></label>
      </div>
    </section>
    <section class="captureStep" aria-label="On Send">
      ${moduleSwitch('basket', 'When visitors tap Send', show.modules.basket)}
      <p class="hint">Enable the basket and ask for an email. Saved details and consent are reused for this visit.</p>
      <div id="sendOptions">${contactOptions('basket')}</div>
    </section>
  </div>${contactHint()}`;
}
function moduleSettings(id) {
  const definition = schema.modules.find((m) => m.name === id);
  const label = {
    basket: 'Enable basket',
    businesscard: 'Enable digital business card',
  }[id] || 'Enable ' + definition.title;
  let content = definition.visitor ? fields(definition.fields || [], show.moduleContent?.[id] || {}) : '';
  if (id === 'leaderboard') content = `<section class="captureStep"><h3>Live scores</h3>
    <p>After a win, players can share their first name or nickname and an optional last initial. Only the best shared round per game and visit counts.</p>
    <p><b>One PC, two monitors</b> · Choose <b>Show + Board</b> to display this PC’s top 8 per game in a second window. Both windows work offline and share one slot.</p>
    <p><b>Multiple devices</b> · Choose <b>Leaderboard</b> on a separate connected screen to combine scores across kiosks. Each paired device uses one slot.</p>
    <p class="hint">Kiosks upload saved scores when they reconnect.</p>
    ${showCatalog(show).games.cards.length ? '' : '<p class="hint">Enable a playable game in Games to use the leaderboard.</p>'}</section>`;
  if (id === 'checkin') content = checkinSettings();
  if (id === 'basket') content = deliverySettings() +
    `<section class="captureStep"><h3>When visitors tap Send</h3>${contactOptions('basket')}${contactHint()}</section>`;
  if (id === 'businesscard') content = businessSettings();
  $('#panel').innerHTML = `<form id="moduleForm" class="panel">
    ${id === 'checkin' ? content : `${moduleSwitch(id, label, moduleEnabled(id))}
    <div class="moduleOptions">${content}</div>`}
    ${
      id === 'checkin'
        ? `<div class="phoneOption">
    <label class="tick"><input type="checkbox" name="phoneEntry" ${show.phoneEntry !== false ? 'checked' : ''}>Offer phone entry by QR code</label>
    <p class="hint">${show.phoneReady ? 'A one-time QR code expires after 90 seconds. Visitors confirm four digits from the display.' : 'Phone entry requires a public HTTPS address. This local demo uses the touch keyboard.'}</p></div>`
        : ''
    }
    <div class="foot"><button type="submit" class="btn primary">Save changes</button></div></form>`;
  const form = $('#moduleForm');
  if (id === 'basket') initDelivery(form);
  if (id === 'businesscard') initBusinessCard(form);
  const options = form.querySelector('.moduleOptions');
  const paint = () => {
    if (id === 'checkin') {
      const entry = form.elements.checkin.checked;
      $('#entryOptions').hidden = !entry && !show.modules.badge;
      form.elements.heading.closest('label').hidden = !entry;
      form.elements.checkinName.closest('label').hidden = !entry;
      $('#sendOptions').hidden = !form.elements.basket.checked;
      form.querySelector('.phoneOption').hidden = !entry && !form.elements.basket.checked;
      form.querySelector('.contactHint').hidden = !entry && !show.modules.badge && !form.elements.basket.checked;
      return;
    }
    options.hidden = !form.elements[id].checked;
    if (id === 'businesscard' || definition.visitor)
      options.querySelectorAll('input,textarea').forEach((input) => { input.disabled = options.hidden; });
  };
  form.elements[id].addEventListener('change', paint);
  if (id === 'checkin') form.elements.basket.addEventListener('change', paint);
  paint();
  form.onsubmit = submit(async (f) => {
    const fields = f.elements,
      enabled = fields[id].checked;
    const next = { ...show, modules: { ...show.modules, [id]: enabled } };
    if (definition.visitor && definition.fields?.length)
      next.moduleContent = { ...show.moduleContent, [id]: readFields(definition.fields, f) };
    if (id === 'businesscard' && enabled) next.businessCard = readBusinessCard(f);
    if (id === 'checkin' || id === 'basket') {
      next.contactForms = { ...show.contactForms, basket: readContactOptions(fields, 'basket') };
    }
    if (id === 'checkin') {
      next.modules.basket = fields.basket.checked;
      next.contactForms.checkin = readContactOptions(fields, 'checkin');
      next.phoneEntry = fields.phoneEntry.checked;
      next.checkin = { heading: fields.heading.value.trim(), askName: fields.checkinName.checked, askProfile: fields.checkinProfile.checked };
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
    <p class="hint">Visits, views and viewing time appear after each visit ends and the display syncs. Use Visitor check-in to choose when to offer visitors the option to link views to their contact details. Turning tracking off keeps existing reports and survey responses.</p>
    ${footer()}</form>`,
  );
  $('#trackingForm').onsubmit = submit((f) =>
    save(
      { ...show, modules: { ...show.modules, analytics: f.elements.analytics.checked } },
      'Tracking settings saved',
    ),
  );
}
