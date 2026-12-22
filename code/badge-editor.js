'use strict';
const providerTitle = (id) => schema.badgeProviders[id]?.title || '';
function badgeEditor() {
  const owner = show,
    profiles = schema.badgeProviders;
  const unavailable = id => profiles[id].kit && !owner.availableKits?.includes(id);
  const label = id => esc(profiles[id].title) + (unavailable(id) ? ' · Kit required' : '');
  const selected = owner.badgeProfile?.provider || 'id',
    stored = owner.savedBadges || [];
  const base = { slug: owner.slug, version: owner.version };
  const stations = owner.badgeStations || [{ number: 1, saved: false }];
  const displayName = (n) => 'Display ' + String(n).padStart(2, '0');
  $('#panel').innerHTML = `<div class="badgeEditor">
  <form id="badgeForm" autocomplete="off" class="panel">
  ${moduleSwitch('enabled', 'Enable badge scanner', owner.modules.badge)}
  <div id="badgeChoices">
    <h3>Choose a connection</h3>
    <p class="hint">Select an option to set it up. The scanner turns on when you save.</p>
    <div class="badgeOptions">${Object.entries(profiles)
      .map(
        ([id, p]) =>
          `<button type="button" class="btn outline" data-profile="${id}">${label(id)}</button>`,
      )
      .join('')}</div>
  </div>
  <fieldset id="badgeSetup">
  <label class="field">Badge provider<select name="provider" class="stationSelect">
  ${Object.entries(profiles)
    .map(([id, p]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${label(id)}</option>`)
    .join('')}</select></label>
  <div id="providerDetails"></div>
  <label class="field">Badge prefix (optional)<input name="prefix" maxlength="28" placeholder="e.g. MDW-" value="${esc(owner.prefix)}"></label>
  <p class="hint">Leave blank to accept any prefix. Use a scanner in keyboard mode with Enter after each scan.</p>
  </fieldset><div class="foot"><button type="submit" class="btn primary">Save changes</button></div>
  </form>
  <div class="badgeSide"><section class="panel" id="badgeTester">
  <h3>${icon('scan', 20)} Test badge</h3>
  <p class="hint">Use a sample supplied by the organizer. Tests stay out of Leads and Analytics.</p>
  <label class="field" id="testStationField" hidden>Test as<select id="testStation" class="stationSelect">${stations.map(({ number }) => `<option value="${number}">${displayName(number)}</option>`).join('')}</select></label>
  <label class="field">Test scan<input id="testScan" placeholder="Scan or paste a test badge" maxlength="8192" autocomplete="off" spellcheck="false"></label>
  <div class="actions">${btn('formatBadge', 'Check format', 'check', 'outline')}${btn('testBadge', 'Test provider', 'arrow-right', 'primary')}</div>
  <div role="status" id="testBadgeStatus"></div></section>
  <section class="panel badgeHelp"><h3>${icon('refresh-cw', 19)} How it works</h3><p class="hint" id="badgeHelp"></p></section>
  </div></div>`;
  const f = $('#badgeForm'),
    fields = f.elements,
    provider = fields.provider,
    enabled = fields.enabled;
  const test = $('#badgeTester'),
    scan = $('#testScan'),
    status = $('#testBadgeStatus');
  const testButton = test.querySelector('[data-act=testBadge]');
  const localButton = test.querySelector('[data-act=formatBadge]');
  let confirm = false,
    generation = 0;
  function reset() {
    generation++;
    status.textContent = '';
    status.className = '';
    confirm = false;
    testButton.textContent = provider.value === 'ats' ? 'Test decoding' : 'Test provider';
  }
  function display() {
    const id = provider.value,
      p = profiles[id],
      saved = stored.includes(id);
    const connected = id !== 'id';
    $('#badgeChoices').hidden = enabled.checked;
    $('#badgeSetup').hidden = $('#badgeSetup').disabled = !enabled.checked;
    test.hidden = !enabled.checked;
    $('#testStationField').hidden = id !== 'maritz' || stations.length < 2;
    const needsKit = enabled.checked && unavailable(id);
    f.querySelector('button[type=submit]').disabled = !!needsKit;
    testButton.hidden = !connected || needsKit;
    if (needsKit) {
      $('#providerDetails').innerHTML = '<p class="hint">Request the API kit and a sample badge from your organizer. Support must verify the event mapping before activation. Choose Badge ID only to collect codes in the meantime.</p>';
      $('#badgeHelp').textContent = 'No external requests are sent in this mode.';
      test.hidden = true;
      reset();
      return;
    }
    scan.value = '';
    $('#providerDetails').innerHTML = `<p class="hint">${esc(p.description)}</p>
    ${
      connected
        ? `<div class="badgeKeys"><div class="surveyRow"><strong>Event credentials</strong><span class="moduleState ${saved ? 'on' : ''}">${saved ? 'Saved' : 'Not set'}</span></div>
    <p class="hint">${saved ? 'Leave fields blank to keep the saved values for this event.' : 'Use the credentials issued for this event. They are stored on the server.'}</p>
    ${Object.entries(p.fields)
      .map(
        ([k, label]) =>
          `<label class="field">${esc(label)}<input type="password" autocomplete="new-password" name="key_${k}" ${saved ? '' : 'required'} maxlength="512" placeholder="${saved ? 'Saved · enter to replace' : 'Enter ' + esc(label)}"></label>`,
      )
      .join('')}
    ${
      id === 'maritz'
        ? `<p class="hint staffNote">Maritz needs a unique exhibitor badge ID for each capture station. After approving more displays, reload this page to assign their IDs.</p>
    ${stations.map(({ number, saved }) => `<label class="field">Staff badge ID · ${displayName(number)}<input type="password" autocomplete="new-password" name="staff_${number}" ${saved ? '' : 'required'} maxlength="512" placeholder="${saved ? 'Saved · enter to replace' : 'Enter staff badge ID'}"></label>`).join('')}`
        : ''
    }</div>`
        : ''
    }`;
    $('#badgeHelp').textContent = !enabled.checked
      ? 'Badge ID only saves the code without a license. For registration details, choose the provider named in your event kit. You can check a sample before saving. Saved credentials stay on the server for this show.'
      : !connected
        ? 'Only the scanned ID is stored. Visitors can also enter an email if Visitor check-in is enabled. No provider is contacted.'
        : (id === 'ats'
            ? 'The server decodes each encrypted badge after sync. No external API call is made.'
            : 'After consent and sync, the server requests registration data from the selected provider. Repeat scans of the same code reuse the saved result.') +
          ' Offline scans wait on this display. Review the status in Leads. Turning off the scanner preserves the connection.';
    reset();
  }
  provider.onchange = enabled.onchange = display;
  $('#badgeChoices').onclick = (e) => {
    const choice = e.target.closest('button[data-profile]');
    if (!choice) return;
    provider.value = choice.dataset.profile;
    enabled.checked = true;
    display();
    provider.focus();
  };
  f.oninput = scan.oninput = $('#testStation').onchange = reset;
  display();
  function payload() {
    const keys = {};
    if (enabled.checked)
      for (const n of Object.keys(profiles[provider.value].fields))
        keys[n] = fields.namedItem('key_' + n).value;
    if (enabled.checked && provider.value === 'maritz') {
      keys.staff = Object.fromEntries(
        stations.map(({ number }) => [number, fields.namedItem('staff_' + number).value]),
      );
    }
    return {
      ...base,
      enabled: enabled.checked,
      provider: provider.value,
      prefix: fields.prefix.value.trim(),
      keys,
    };
  }
  f.onsubmit = submit(async () => {
    const result = await post('badge-save', payload());
    if (f.isConnected && owner === show) applySavedShow(result, 'Badge settings saved');
  });
  // A scanner terminator must never activate a paid lookup or save the form.
  scan.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      localButton.click();
    }
  };
  localButton.onclick = () => testScan(false);
  testButton.onclick = () => testScan(true);
  async function testScan(real) {
    const id = provider.value,
      remote = real && id !== 'ats';
    if (!scan.value.trim()) {
      reset();
      status.textContent = 'Scan or paste a sample first.';
      scan.focus();
      return;
    }
    if (real && !f.reportValidity()) return;
    if (remote && !confirm) {
      status.className = 'notice';
      status.textContent =
        'Send this sample to ' +
        providerTitle(id) +
        ' using the credentials above? The provider may record a lead or charge for the request.';
      testButton.textContent = 'Confirm test';
      confirm = true;
      return;
    }
    reset();
    const seq = generation;
    testButton.disabled = localButton.disabled = true;
    status.textContent = 'Checking…';
    try {
      const body = payload();
      if (!real) delete body.keys;
      const res = await post('badge-test', {
        ...body,
        station: Number($('#testStation').value),
        scan: scan.value.trim(),
        confirm: real,
      });
      if (seq !== generation) return;
      status.className = 'ok';
      status.textContent = res.formatOnly
        ? 'Format accepted. No provider was contacted. Credentials have not been checked.'
        : 'Success. Returned fields include ' + res.fields.join(', ') + '.';
    } catch (e) {
      if (seq === generation) {
        status.className = 'error';
        status.textContent = e.message;
      }
    } finally {
      testButton.disabled = localButton.disabled = false;
    }
  }
}
const badgeStates = {
  matched: 'Matched',
  failed: 'Check badge',
  working: 'Looking up',
  pending: 'Pending',
  held: 'On hold',
};
function leadProfile(v) {
  const u = v.mmUser || {};
  return { ...v.badgeInfo?.fields, ...u, address:u.address_1, address2:u.address_2,
    postal:u.zipcode, title:u.job_title, email:v.badgeInfo?.fields?.email };
}
function badgeLabel(v) {
  const b = v.badgeInfo;
  const caption = [leadProfile(v).company, b && badgeStates[b.state]].filter(Boolean).join(' · ');
  return caption ? `<small class="badgeOutcome ${b?.state === 'matched' ? 'good' : ''}">${esc(caption)}</small>` : '';
}
function badgePanel(v) {
  const b = v.badgeInfo || {};
  const fields = leadProfile(v);
  const items = { ...schema.leadFields, email:'Registration email' };
  const heading = v.badgeInfo ? (providerTitle(b.provider) || 'Badge lookup') + ' · ' + badgeStates[b.state] : v.contactSource;
  if (!v.badgeInfo && !Object.keys(items).some(k => fields[k])) return '';
  return `<section class="badgePanel"><h4>${esc(heading)}</h4>
  ${Object.entries(items)
    .filter(([key]) => fields[key])
    .map(([key, label]) => `<p><strong>${esc(label)}</strong> ${esc(fields[key])}</p>`)
    .join('')}
  ${b.error ? `<p>${esc(b.error)}</p>` : ''}${b.state === 'failed' ? btn('retryBadge', 'Retry lookup', 'refresh-cw', 'outline') : ''}<small role="status"></small></section>`;
}
function wireBadgeRetry(v) {
  const button = modal.querySelector('[data-act=retryBadge]');
  if (!button) return;
  const feedback = button.nextElementSibling;
  button.onclick = async () => {
    if (!button.dataset.confirm) {
      button.dataset.confirm = 'yes';
      button.textContent = 'Confirm retry';
      feedback.textContent =
        v.badgeInfo.provider === 'ats'
          ? 'Decode this badge again?'
          : 'The provider may charge for another request. Check the provider portal first.';
      return;
    }
    button.disabled = true;
    try {
      await post('badge-retry', { slug: show.slug, version: show.version, visit: v.id });
      await visitList();
      if (!button.isConnected) return;
      report();
      details(visits.find((row) => row.id === v.id));
    } catch (e) {
      feedback.textContent = e.message;
      button.disabled = false;
    }
  };
}
