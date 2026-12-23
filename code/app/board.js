'use strict';
// The second window has no pairing, queue, visitor session or server connection.
if (window.opener) {
  window.opener.postMessage('b2l-board-ready', location.origin);
  setInterval(() => {
    if (!window.opener || window.opener.closed) {
      document.body.replaceChildren();
      window.close();
    }
  }, 1500);
}
document.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('click', event => {
  if (event.target.closest('[data-act=expandBoard]'))
    document.documentElement.requestFullscreen().catch(() => {
      document.querySelector('.boardSignal').textContent = 'Press F11 for full screen';
    });
});
