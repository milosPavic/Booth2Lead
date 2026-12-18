'use strict';
function deliverySettings() {
  const d = show.delivery || {};
  return `<fieldset class="deliverySettings"><legend>Basket delivery</legend>
 <div class="seg">${btn('mailMode:staff', 'Staff follow-up') + btn('mailMode:auto', 'Automatic email')}</div>
 <input type="hidden" name="deliveryMode" value="${d.mode === 'auto' ? 'auto' : 'staff'}">
 <p class="hint" id="deliveryHint"></p>
 <div class="mailLimits"><label class="field">Link lifetime (days)<input name="days" type="number" min="1" max="90" required value="${d.days || 7}"></label>
 <label class="field">Downloads per file<input name="limit" type="number" min="1" max="100" required value="${d.limit || 10}"></label></div>
 <label class="field">Staff notification email (optional)<input name="staffEmail" type="email" value="${esc(d.staffEmail)}" placeholder="team@example.com"></label>
 <small>Send the visitor’s email and selected items to this address. Leave blank to keep requests in Leads only.</small>
 ${show.mailEnabled ? '' : '<p class="mailWarning">Email delivery is not configured on this server. Requests stay in Leads for follow-up. Local links work only on this computer.</p>'}
 </fieldset>`;
}
function initDelivery(f) {
  const mode = f.elements.deliveryMode;
  const buttons = f.querySelectorAll('[data-act^="mailMode:"]');
  const paint = () => {
    for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.act === 'mailMode:' + mode.value);
    $('#deliveryHint').textContent =
      mode.value === 'auto'
        ? 'Email a private link after the request reaches the server.'
        : 'Staff can copy the link or email it later from Leads.';
    const on = f.elements.basket.checked;
    f.querySelector('.deliverySettings').hidden = !on;
    f.querySelector('.deliverySettings').disabled = !on;
  };
  for (const b of buttons)
    b.onclick = () => {
      mode.value = b.dataset.act.split(':')[1];
      paint();
    };
  f.elements.basket.addEventListener('change', paint);
  paint();
}
function deliveryPanel(v) {
  if (!v.requested?.length || !v.email) return '';
  const d = v.delivery;
  const states = {
    manual: 'Awaiting staff follow-up',
    accepted: 'Accepted by mail server',
    failed: 'Email failed',
    setup: 'Mail setup required',
    revoked: 'Link revoked',
    sending: 'Submitting email…',
    pending: 'Pending',
  };
  const text = d ? states[d.state] || 'Awaiting staff follow-up' : 'No link yet';
  const href = d?.active ? new URL(d.link, location.href).href : '';
  return `<div class="mailPanel"><strong>${esc(text)}</strong>
 ${d && d.staffState !== 'off' ? `<small>Staff notification · ${esc(states[d.staffState] || d.staffState)}</small>` : ''}
 ${
   d?.active
     ? `<small>Expires ${esc(new Date(d.expires * 1000).toLocaleString())} · ${d.limit} downloads per file</small>
 <label class="field">${d.local ? 'Local preview only' : 'Private link'}<input readonly aria-label="Private link" value="${esc(href)}"></label>
 <div class="mailActions">${btn('delivery:copy', 'Copy link', 'copy', 'outline')}
 ${show.mailEnabled && d.state !== 'accepted' && d.state !== 'sending' ? btn('delivery:send', 'Send email', '', 'primary') : ''}
 ${btn('delivery:revoke', 'Revoke link', '', 'outline')}</div>`
     : `<p>${d?.expires ? 'This link has expired.' : ''}</p>${btn('delivery:renew', 'Create private link', '', 'outline')}`
 }
 <small class="mailFeedback" role="status"></small></div>`;
}
function wireDelivery(v) {
  const box = modal.querySelector('.mailPanel');
  if (!box) return;
  box.onclick = async (e) => {
    const button = e.target.closest('button[data-act]');
    if (!button) return;
    const task = button.dataset.act.split(':')[1];
    const feedback = box.querySelector('.mailFeedback');
    try {
      if (task === 'copy') {
        await navigator.clipboard.writeText(box.querySelector('input').value);
        feedback.textContent = 'Link copied';
        return;
      }
      if ((task === 'revoke' || task === 'send') && button.dataset.confirm !== 'yes') {
        feedback.textContent =
          task === 'send' ? 'Send to ' + v.email + '?' : 'The current link will stop working.';
        button.dataset.confirm = 'yes';
        button.textContent = task === 'send' ? 'Confirm send' : 'Confirm revoke';
        return;
      }
      button.disabled = true;
      v.delivery = await post('delivery', { slug: show.slug, id: v.id, task });
      if (box.isConnected) details(v);
    } catch (err) {
      feedback.textContent = err.message;
      button.disabled = false;
    }
  };
}
