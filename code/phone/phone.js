'use strict';
(async () => {
  const $ = (s) => document.querySelector(s),
    form = $('form'),
    fields = form.elements;
  let token = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  const send = async (step, body = {}) => {
    const response = await fetch('../pwa/api.php?op=phone-' + step, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json', 'X-Booth': '1' },
      body: JSON.stringify({ ...body, token }),
      signal: AbortSignal.timeout(12000),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
    return result;
  };
  const end = (title, text) => {
    token = '';
    form.reset();
    form.hidden = true;
    $('#company').textContent = title;
    $('#message').textContent = text;
  };
  const expired = () =>
    end('Request a new code', 'Choose New QR code on the display, then scan it with your phone.');
  if (!token) {
    expired();
    return;
  }
  window.addEventListener('pagehide', expired);
  try {
    const info = await send('claim');
    token = info.token;
    const basket = info.itemCount > 0;
    $('#company').textContent = info.company;
    $('#show').textContent = info.show;
    $('#message').textContent =
      'Enter the four digits now shown on the display. Finish here while the display stays open.';
    $('#name').hidden = !info.askName;
    $('#analytics').hidden = !info.analytics;
    $('#agree').textContent =
      'I agree to share my details with ' +
      info.company +
      (basket ? ' to receive my selection and follow-up.' : ' for follow-up about this visit.');
    if (basket) {
      $('button').textContent = 'Request my selection (' + info.itemCount + ')';
    }
    form.hidden = false;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if ($('button').disabled) return;
      $('button').disabled = true;
      $('#error').textContent = '';
      try {
        await send('submit', {
          pin: fields.pin.value,
          email: fields.email.value.trim(),
          name: fields.namedItem('name').value.trim(),
          consent: fields.consent.checked,
          tracking: fields.tracking.checked,
        });
        end(
          'Thank you!',
          basket
            ? 'Your request has been recorded. You can close this page.'
            : 'You’re checked in. Continue on the display.',
        );
      } catch (err) {
        if (err.status === 410) expired();
        else
          $('#error').textContent =
            err.status === 400
              ? err.message
              : 'No confirmation received. Check the display before trying again.';
      } finally {
        $('button').disabled = false;
      }
    };
  } catch {
    expired();
  }
})();
