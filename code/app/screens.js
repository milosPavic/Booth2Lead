'use strict';
// Only the Windows fullscreen launcher supplies a display list. The URL
// fragment is local to this launch. Never put it in a show, route or API call.
const kioskScreens = (() => {
  let hint = location.hash;
  try {
    if (hint.startsWith('#desktop:')) sessionStorage.setItem('b2l-layout', hint);
    else hint = sessionStorage.getItem('b2l-layout') || '';
  } catch {}
  const match = /^#desktop:([a-f0-9]{32}):([1-9]\d*(?:,[1-9]\d*)+)$/.exec(hint);
  if (!match || !window.BroadcastChannel) return null;
  const screens = match[2].split(',');
  if (new Set(screens).size !== screens.length) return null;
  if (location.hash === hint) history.replaceState(null,'',location.pathname + location.search + '#desktop');
  const pref = 'b2l-screen-pair';
  let [main, tv] = screens;
  try {
    const saved = (localStorage.getItem(pref) || '').split(',');
    if (saved.length === 2 && saved[0] !== saved[1] && saved.every(id => screens.includes(id))) [main,tv] = saved;
  } catch {}
  // Put the chooser within reach before anyone needs to tap Next.
  document.title = 'Booth2Lead [' + main + ',' + match[1] + ']';
  function picker() {
    const select = (role, label, selected) => '<label>' + label + '<select name="' + role + '">' +
      screens.map(id => '<option value="' + id + '"' + (id === selected ? ' selected' : '') + '>' + id + '</option>').join('') +
      '</select></label>';
    return '<div class="screenPair">' + select('showScreen','Show screen',main) + select('tvScreen','TV screen',tv) + '</div>';
  }
  document.addEventListener('change', event => {
    const pair = event.target.closest('#pair .screenPair');
    if (!pair) return;
    const a = pair.querySelector('[name=showScreen]'), b = pair.querySelector('[name=tvScreen]');
    if (a.value === b.value) {
      if (event.target === a) b.value = main;
      else a.value = tv;
    }
    main = a.value;
    tv = b.value;
  });

  let link, pulse, missed, departed, failed = false;
  function close() {
    if (!link) return;
    clearInterval(pulse);
    clearTimeout(departed);
    window.removeEventListener('local-score', score);
    window.removeEventListener('pagehide', close);
    link.postMessage('stop');
    link.close();
    link = null;
    document.title = show ? show.company + ' · Booth2Lead' : 'Booth2Lead';
  }
  async function send(game) {
    const current = link, catalog = show;
    let scores;
    try {
      const entries = await BoothSync.localScores(key,device.uuid);
      scores = Object.fromEntries(rankedGames(catalog).map(({id}) =>
        [id,(entries?.[id] || []).map(({name,score}) => ({name,score}))]));
    } catch { scores = null; }
    if (!current || current !== link || catalog !== show) return;
    // Only public scoreboard fields cross to the TV. It never opens the device store.
    if (game) link.postMessage({scores,game});
    else link.postMessage({scores, brand:activeBrand(), boardPhoto:backgroundFor(activeBrand(),showCatalog(catalog).items),
      boardView:device.boardView, games:rankedGames(catalog).map(({id,title,icon}) => ({id,title,icon}))});
  }
  const score = event => send(event.detail);
  function start() {
    if (link) return send();
    if (failed || window.screen.isExtended === false) return;
    try { localStorage.setItem(pref, main + ',' + tv); } catch {}
    const id = crypto.randomUUID().replaceAll('-','').slice(-16);
    link = new BroadcastChannel('b2l-tv-' + id);
    let received = false;
    missed = 0;
    link.onmessage = ({data}) => {
      if (data === 'leaving') {
        // A TV reload also fires pagehide. Allow the replacement document to join.
        clearTimeout(departed);
        departed = setTimeout(close, 1800);
        return;
      }
      if (data === 'ready' || data === 'alive') {
        clearTimeout(departed);
        received = true;
        missed = 0;
      }
      if (data === 'ready') send();
    };
    window.addEventListener('local-score', score);
    window.addEventListener('pagehide', close);
    // The launcher only accepts its own process, launch tag and known display numbers.
    document.title = 'Booth2Lead [' + main + ',' + tv + ',' + match[1] + '-' + id + ']';
    pulse = setInterval(() => {
      if (++missed <= 7) return link.postMessage('ping');
      close();
      failed = !received;
      notify('TV not responding. Open staff controls to reopen the leaderboard.');
    }, 1500);
  }
  return {picker, start, close, active: () => !!link,
    available: () => !failed && window.screen.isExtended !== false};
})();
