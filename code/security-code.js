'use strict';
function securityFields(refreshIcon) {
  return `        <div class="studioCheck" hidden>
          <label class="field" for="securityAnswer">Security code</label>
          <div class="checkRow">
            <img alt="Six-character security code" width="168" height="49">
            <button type="button" aria-label="Get a new code" title="Get a new code">${refreshIcon}</button>
            <input id="securityAnswer" name="captchaAnswer" maxlength="6" minlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter code" disabled>
          </div>
          <input type="hidden" name="captchaId">
        </div>
`;
}
function securityCheck(form, issue) {
  const check = form.querySelector('.studioCheck'), refresh = check.querySelector('button');
  const input = form.elements.captchaAnswer, id = form.elements.captchaId;
  const error = form.querySelector('.error'), picture = check.querySelector('img');
  async function newCode(focus = false) {
    const previous = id.value;
    id.value = input.value = '';
    check.hidden = false;
    refresh.disabled = input.disabled = true;
    picture.removeAttribute('src');
    try {
      const result = await issue(previous);
      if (!form.isConnected) return;
      picture.src = result.image;
      id.value = result.id;
      input.disabled = false;
      input.required = true;
      if (focus) input.focus();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      refresh.disabled = false;
    }
  }
  refresh.onclick = () => { error.textContent = ''; newCode(true); };
  return {check, refresh, error, id, newCode};
}
