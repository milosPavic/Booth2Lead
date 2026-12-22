'use strict';
// Build a vCard from public exhibitor fields only. The visitor never appears in the QR.
function businessVCard(company, card) {
  const clean = (v) => String(v || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
  const quote = (v) => clean(v).replace(/[\\,;]/g, '\\$&');
  const person = clean(card.person);
  const parts = (person || clean(company)).split(/\s+/);
  const family = parts.pop();
  const lines = [
    'BEGIN:VCARD', 'VERSION:3.0', 'N:' + quote(family) + ';' + quote(parts.join(' ')) + ';;;',
    'FN:' + quote(person || company), 'ORG:' + quote(company),
  ];
  if (card.jobTitle) lines.push('TITLE:' + quote(card.jobTitle));
  if (card.phone) lines.push('TEL;TYPE=WORK,VOICE:' + quote(card.phone));
  if (card.email) lines.push('EMAIL;TYPE=INTERNET,WORK:' + quote(card.email));
  if (/^https?:\/\//i.test(card.website)) lines.push('URL:' + clean(card.website));
  if (card.address) lines.push('ADR;TYPE=WORK:;;' + quote(card.address) + ';;;;');
  if (!person) lines.push('X-ABShowAs:COMPANY');
  return [...lines, 'END:VCARD', ''].join('\r\n');
}
function businessQR(company, card) {
  const qr = qrcode(0, 'M');
  const bytes = new TextEncoder().encode(businessVCard(company, card));
  qr.addData(String.fromCharCode(...bytes), 'Byte');
  qr.make();
  return qr.createSvgTag({ cellSize: 4, scalable: true, alt: 'Scan to save the exhibitor contact' });
}
function businessCardView(s, card, brand) {
  const lines = [card.jobTitle, card.email, card.phone, card.website, card.address].filter(Boolean);
  return '<section class="vcardView"><div class="cardIdentity">' +
    (brand.logo ? '<img class="cardLogo" alt="" src="' + esc(brand.logo) + '">' : '') +
    '<h3>' + esc(s.company) + '</h3>' + (card.person ? '<strong>' + esc(card.person) + '</strong>' : '') +
    lines.map((v) => '<span>' + esc(v) + '</span>').join('') +
    '</div><div class="cardCode">' + businessQR(s.company, card) + '</div></section>';
}
function openBusinessCard() {
  const card = show.businessCard;
  if (!show.modules.businesscard || !card || standAloneSurvey()) return;
  function reveal() {
    dialog('Save contact', businessCardView(show, card, activeBrand()) +
      '<div class="cardEnd"><span>Scan with your phone to save this contact.</span>' +
      btn('close', 'Done', 'check', 'primary') + '</div>', 'businessDialog');
    idle();
  }
  if (!card.requireEmail || session?.email || session?.phoneRef) return reveal();
  dialog('Save contact', '<form class="pad" id="cardSignup"><p>Enter your email to get the contact QR code for ' +
    esc(show.company) + '.</p><label class="field">Email address<input name="email" type="email" data-touch-keys inputmode="none" required maxlength="180" autocomplete="off" placeholder="you@company.com"></label>' +
    '<label class="tick"><input name="consent" required type="checkbox">I agree to share my email with ' +
    esc(show.company) + ' for follow-up about this visit.</label><div class="foot">' +
    btn('close', 'Cancel', '', 'outline') + '<button class="btn primary">Show QR code</button></div></form>');
  const form = $('#cardSignup');
  form.onsubmit = submit(async (f) => {
    const prior = session;
    const details = { ...readContact(f, 'card'), cardSignup: true };
    // A standalone signup on the welcome screen ends here, even when the visitor walks away.
    const visit = prior ? { ...prior, ...details } : newVisit(details);
    if (!(await record(visit, prior ? statsID : crypto.randomUUID(), !prior)))
      throw Error('Unable to save your contact. Please try again.');
    if (!form.isConnected || prior !== session) return;
    if (prior) {
      session = visit;
      visitHint = maskedEmail(visit.email);
      const ctx = visitorNav.current;
      ctx.node.querySelector('.kiosk > header > .actions').innerHTML = visitorActions(show, false, true, ctx);
    }
    reveal();
  });
  idle();
}
