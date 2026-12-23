'use strict';
// A fullscreen Windows TV has no opener. Read icons from the offline shell
// and listen only for the public standings of this one launcher request.
async function startTV(id) {
  document.title = 'Booth2Lead TV [' + id + ']';
  const link = new BroadcastChannel('b2l-tv-' + id);
  let missed = 0, tv;
  const leaving = () => link.postMessage('leaving');
  window.addEventListener('pagehide', leaving, {once:true});
  function stop() {
    clearInterval(watch);
    window.removeEventListener('pagehide', leaving);
    link.close();
    visitorNav.clear();
    document.body.replaceChildren();
    window.close();
  }
  const watch = setInterval(() => {
    if (++missed > 8) stop();
  }, 2000);
  icons = {};
  try {
    const file = await caches.match(new URL('assets/icons.json',document.baseURI));
    if (file) icons = await file.json();
  } catch {}
  link.onmessage = ({data}) => {
    missed = 0;
    if (data === 'stop') return stop();
    if (data === 'ping') return link.postMessage(tv ? 'alive' : 'ready');
    if (data.games) {
      tv = data;
      visitorNav.navigate('leaderboard',{tv});
    } else if (tv && data.game) {
      tv.scores = data.scores;
      window.dispatchEvent(new CustomEvent('local-score', {detail:data.game}));
    }
  };
  link.postMessage('ready');
}
const tvRequest = /^#tv-([a-f0-9]{16})$/.exec(location.hash);
if (tvRequest && !window.opener) {
  startTV(tvRequest[1]);
} else if (window.opener) {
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
      const status = document.querySelector('.boardSignal');
      status.dataset.live = 'false';
      status.textContent = 'Press F11 for full screen';
    });
});
