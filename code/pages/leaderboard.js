'use strict';

// The interactive board is an entrance. Only a dedicated scoreboard stays on the rankings.
function rankedGames(s) {
  return s.modules?.leaderboard && activeSurvey(s)?.placement !== 'only' ? showCatalog(s).games.cards : [];
}
function hasLeaderboard(s) {
  return rankedGames(s).length > 0;
}
// A dedicated screen keeps a local view, independent of the show's game settings.
function boardViewChoice(value, games) {
  return value === 'rotate' || games.some(game => game.id === value) ? value : 'all';
}
function boardViewPicker(owner, games) {
  if (games.length < 2) return '';
  const selected = boardViewChoice(owner.boardView, games);
  const option = (id, title) => `<option value="${esc(id)}" ${selected === id ? 'selected' : ''}>${esc(title)}</option>`;
  return `<label class="boardPicker">TV view
    <select name="boardView">
      ${option('all', 'All games')}
      ${option('rotate', 'Rotate every 12s')}
      <optgroup label="One game">${games.map(g => option(g.id, g.title)).join('')}</optgroup>
    </select></label>`;
}
function displayModes(owner, games) {
  const desktop = isDesktopDevice();
  const board = owner.boardMode, dual = desktop && owner.dualMode && !board;
  return `<div class="displayModes" role="group" aria-label="Display mode">
    <label><input type="radio" name="displayMode" value="show" ${board || dual ? '' : 'checked'}>${icon('monitor',18)}Show</label>
    <label><input type="radio" name="displayMode" value="board" ${board ? 'checked' : ''}>${icon('chart-no-axes-column',18)}Leaderboard</label>
    ${desktop ? `<label><input type="radio" name="displayMode" value="dual" ${dual ? 'checked' : ''}>${icon('copy',16)}Show + Board</label>` : ''}
  </div>${boardViewPicker(owner, games)}${desktop && kioskScreens?.available() ? kioskScreens.picker() : ''}
  ${desktop ? '<p class="dualHint">Two windows on this PC · Local scores work offline</p>' : ''}`;
}

// Only the launcher opens a companion. Reuse the actual leaderboard page
// and its lifecycle in a second host, with no visitor routes or URL state.
const secondScreen = (() => {
  let popup, boardNav, ready = false, running = false;
  function clear() {
    boardNav?.clear();
    boardNav = null;
    ready = false;
  }
  function close() {
    kioskScreens?.close();
    running = false;
    clear();
    popup?.close();
    popup = null;
    window.removeEventListener('message', loaded);
    window.removeEventListener('pagehide', close);
  }
  function loaded(event) {
    if (event.source !== popup || event.origin !== location.origin || event.data !== 'b2l-board-ready') return;
    if (popup.closed || popup.location.href !== new URL('./app/board.html', document.baseURI).href) return;
    clear();
    ready = true;
    popup.addEventListener('pagehide', clear, {once:true});
    if (running) render();
  }
  function open() {
    if (kioskScreens?.available()) return true;
    if (popup && !popup.closed) return true;
    close();
    // Called directly from Next so Chrome can associate this window with the tap.
    popup = window.open('./app/board.html', '_blank', 'popup,width=1100,height=720');
    if (!popup || popup.closed) {
      notify('Allow pop-ups for Booth2Lead, then tap Next to open the second window.');
      return false;
    }
    window.addEventListener('message', loaded);
    window.addEventListener('pagehide', close);
    return true;
  }
  function render() {
    if (!hasLeaderboard(show)) return close();
    if (!popup && kioskScreens?.available()) return kioskScreens.start();
    if (!popup || popup.closed) return close();
    running = true;
    if (!ready) return;
    if (!boardNav) {
      boardNav = new PageNavigator(popup.document.getElementById('root'));
      boardNav.register('leaderboard', visitorNav.pages.get('leaderboard'));
    }
    boardNav.navigate('leaderboard', { companion:true });
  }
  return {open, render, close, isOpen: () => kioskScreens?.active() || (!!popup && !popup.closed)};
})();

// Keep a private key per game, never attached to a lead, survey or analytics row.
const sharedRounds = new WeakMap();
function scoreButton(log) {
  const best = sharedRounds.get(session)?.get(log.game)?.points;
  if (best >= log.points) return `<p class="scoreSaved">Best shared score · ${best} pts</p>`;
  return `<button type="button" class="btn outline shareScore" data-share-score>
    ${icon('chart-no-axes-column',19)}${best ? 'Update leaderboard' : 'Add to leaderboard'}</button>`;
}
function shareWinningScore(ctx, log, button) {
  const visit = session;
  if (!visit?.games.includes(log) || !log.complete || !show.modules.leaderboard || ctx.signal.aborted) return;
  if (!sharedRounds.has(visit)) sharedRounds.set(visit, new Map());
  const entries = sharedRounds.get(visit);
  const previous = entries.get(log.game);
  if (previous?.points >= log.points) return;
  const title = activities.find((a) => a.id === log.game).title;
  dialog('Add to leaderboard', `<form class="pad scoreForm" autocomplete="off">
    <strong>${esc(title)} · ${log.points} pts</strong>
    <label class="field">First name or nickname<input name="nickname" required maxlength="16"
      spellcheck="false" data-touch-keys inputmode="none" autocomplete="off"></label>
    <label class="field">Last name (optional)<input name="surname" maxlength="45"
      spellcheck="false" data-touch-keys inputmode="none" autocomplete="off"></label>
    <p>Only your chosen name, last initial and score will appear on the public leaderboard.</p>
    <p role="alert" class="error"></p>
    <div class="foot">${btn('close', 'Cancel', '', 'outline')}<button class="btn primary" type="submit">${preview ? 'Preview only' : 'Share score'}</button></div>
  </form>`, 'scoreDialog');
  const form = modal.querySelector('form');
  form.onsubmit = async (event) => {
    event.preventDefault();
    const send = form.querySelector('[type=submit]');
    if (send.disabled || session !== visit || ctx.signal.aborted || !button.isConnected) return;
    const first = form.elements.nickname.value.trim().replace(/\s+/g, ' ').replaceAll('’', "'");
    const last = form.elements.surname.value.trim();
    const error = form.querySelector('[role=alert]');
    if (!/^\p{L}[\p{L}\p{M}0-9 '-]{0,15}$/u.test(first) || (last && !/^\p{L}/u.test(last))) {
      error.textContent = 'Start with a letter. Use letters, numbers, spaces, hyphens or apostrophes.';
      return;
    }
    const name = first + (last ? ' ' + Array.from(last)[0] + '.' : '');
    send.disabled = true;
    const id = previous?.id || crypto.randomUUID();
    try {
      if (!preview) {
        await BoothSync.saveScore({ kind:'score', slug:key, device:device.uuid, version:show.version, id, name,
          game:log.game, value:log.moves ?? log.seconds ?? log.wins ?? log.segment ?? log.value, ties:log.ties, ts:Date.now() }, log.points);
        window.dispatchEvent(new CustomEvent('local-score', { detail: log.game }));
        flush();
      }
      entries.set(log.game, { id, points:log.points });
      if (!button.isConnected || session !== visit) return;
      if (form.isConnected) closeDialog();
      const saved = document.createElement('p');
      saved.className = 'scoreSaved';
      saved.setAttribute('role', 'status');
      saved.textContent = preview ? 'Preview only · No score shared' :
        device.dualMode ? 'Shared on this PC' :
        navigator.onLine ? 'Score saved for leaderboard' : 'Saved · Will share when online';
      button.replaceWith(saved);
    } catch {
      error.textContent = 'Could not save your score. Try again.';
      send.disabled = false;
    }
  };
}

function boardRows(rows) {
  if (!rows.length) return `<div class="boardEmpty">${resultArt(true)}<strong>Be the first to win!</strong>
    <span>Play at the booth and share your score.</span></div>`;
  let rank = 0;
  return `<ol class="boardList">${rows.map(({name, score}, i) => {
    if (!i || rows[i-1].score !== score) rank = i + 1;
    return `<li data-rank="${rank}"><b>${rank}</b><strong>${esc(name)}</strong><span>${score} <small>pts</small></span></li>`;
  }).join('')}</ol>`;
}
// Show one independent podium per game. The number of visible places is
// controlled by each panel's size, so resizing a TV needs no new score request.
function boardPodiums(games, boards) {
  return games.map(game => {
    const rows = boards[game.id] || [];
    return `<section class="boardPodium" data-podium="${esc(game.id)}">
      <h2>${icon(game.icon,22)}<span>${esc(game.title)}</span></h2>
      ${rows.length ? boardRows(rows.slice(0, 3)) : '<p>No scores yet</p>'}
    </section>`;
  }).join('');
}
// Only the online view reuses a confirmed server snapshot.
let lastBoard;
function paintBoard(el, brand) {
  const ink = contrast(brand.ink, brand.background) >= 4.5 ? brand.ink : onColor(brand.background);
  paintBrand(el, {...brand, ink});
  // A dim photo can reduce contrast. Keep text legible even with a pale accent.
  const photo = el.querySelector('.boardPhoto');
  if (photo && contrast(ink,brand.background) < 9) photo.remove();
  const min = el.querySelector('.boardPhoto') ? 9 : 4.5;
  if (contrast(brand.accent,brand.background) < min) el.style.setProperty('--detail',ink);
}
function boardMarkup(s, b, mode, sample = false) {
  const prompt = mode === 'idle' ? `<button class="boardPrompt">Tap to explore ${icon('arrow-right',22)}</button>` : '';
  const photo = s.boardPhoto ?? backgroundFor(b, showCatalog(s).items);
  return `<main class="liveBoard" data-mode="${mode}">
    ${photo ? `<img class="boardPhoto" alt="" draggable="false" src="${esc(photo)}">` : ''}
    <header>${mode === 'visit' ? ib('backGames','arrow-left','Back to games','outline') : ''}
      ${sample ? ib('exitpreview', 'x', 'Exit preview', 'outline') : ''}</header>
    ${b.logo ? `<img class="boardLogo" src="${esc(b.logo)}" alt="" draggable="false">` : ''}
    <span class="boardSignal" role="status">${sample ? 'Preview' : 'Connecting…'}</span>
    <div class="boardMain">
      <div class="boardHeading"><h1>Leaderboard</h1>
        <div class="boardTabs"></div>
      </div>
      <div class="boardStandings">${sample ? boardRows([]) : ''}</div>
      ${prompt}
    </div>
  </main>`;
}
visitorNav.register('leaderboard', {
  tab: 'games',
  route: {
    write: ({params}) => params.mode === 'visit' ? {} : null,
    read: (_, a) => a.extensions?.leaderboard && a.games.cards.length ? {params:{mode:'visit'}} : null,
  },
  beforeShow(ctx) {
    const tv = ctx.params.tv;
    const b = tv ? tv.brand : activeBrand();
    ctx.node.innerHTML = boardMarkup(tv || show, b, ctx.params.mode || 'screen', tv ? false : preview);
    paintBoard(ctx.node.firstElementChild, b);
    if (ctx.params.companion) {
      ctx.node.querySelector('header').insertAdjacentHTML('beforeend', ib('expandBoard','maximize','Full screen','outline'));
    }
  },
  onShow(ctx) {
    const { node, signal } = ctx;
    const screen = !ctx.params.mode;
    const tv = ctx.params.tv;
    const sample = !tv && preview;
    const local = !!tv || (!sample && device.dualMode);
    const games = tv ? tv.games : rankedGames(show);
    const board = node.querySelector('.liveBoard');
    const view = screen && !sample ? boardViewChoice((tv || device).boardView, games) : 'rotate';
    const tabs = node.querySelector('.boardTabs');
    const status = node.querySelector('.boardSignal');
    const area = node.querySelector('.boardStandings');
    const idleBoard = ctx.params.mode === 'idle';
    const cached = !sample && !local && lastBoard?.slug === show.slug && lastBoard?.version === show.version ? lastBoard : null;
    let boards = cached?.boards || {}, current = games[0]?.id, fresh = cached?.time || 0, waiting = false;
    if (sample) {
      boards = Object.fromEntries(games.map((g) => [g.id, []]));
      fresh = Date.now();
    }
    if (ctx.params.mode === 'visit') ctx.onAction('backGames', () => visitorNav.navigate('games'));
    if (idleBoard) ctx.on(node, 'click', (event) => {
      if (!modal.open && !event.defaultPrevented && !event.target.closest('[data-act="exitpreview"]')) enterFromLoop();
    });
    function render() {
      const enabled = games.filter((g) => !fresh || boards[g.id]);
      if (!enabled.length) {
        board.dataset.view = 'unavailable';
        tabs.replaceChildren();
        area.innerHTML = '<p class="boardNotice">Leaderboard unavailable</p>';
        return;
      }
      const single = enabled.length === 1 ? enabled[0] : screen && enabled.find(g => g.id === view);
      const all = screen && !single && view !== 'rotate';
      board.dataset.view = all ? 'all' : single ? 'single' : 'rotate';
      area.dataset.count = enabled.length;
      if (all || single) {
        tabs.replaceChildren();
        if (!fresh) area.innerHTML = '<p class="boardNotice">Waiting for live scores…</p>';
        else if (all) area.innerHTML = boardPodiums(enabled, boards);
        else area.innerHTML = !screen || boards[single.id].length ? boardRows(boards[single.id]) : '<p class="boardNotice">No scores yet</p>';
        return;
      }
      if (!enabled.some((g) => g.id === current)) current = enabled[0]?.id;
      tabs.innerHTML = enabled.map((g) =>
        `<button type="button" ${idleBoard ? 'tabindex="-1"' : ''} data-board-game="${g.id}" aria-pressed="${g.id === current}">${icon(g.icon,21)}${esc(g.title)}</button>`
      ).join('');
      const active = tabs.querySelector('[aria-pressed=true]');
      if (active && tabs.scrollWidth > tabs.clientWidth)
        tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
      area.innerHTML = !fresh ? '<p class="boardNotice">Waiting for live scores…</p>' :
        screen && !boards[current].length ? '<p class="boardNotice">No scores yet</p>' : boardRows(boards[current]);
    }
    function offline() {
      status.dataset.live = 'false';
      status.textContent = fresh ? 'Offline · Last update ' + new Date(fresh).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' }) : 'Offline · Waiting for connection';
    }
    async function poll() {
      if (waiting || signal.aborted) return;
      if (!navigator.onLine) return offline();
      waiting = true;
      try {
        const data = await postVisitor('leaderboard', {slug:key,device:device.uuid});
        if (signal.aborted) return;
        if (!navigator.onLine) return offline();
        const changed = !fresh || JSON.stringify(data.boards) !== JSON.stringify(boards);
        boards = data.boards;
        fresh = data.time * 1000;
        lastBoard = { slug:show.slug, version:show.version, boards, time:fresh };
        const live = games.some(game => boards[game.id]);
        status.dataset.live = String(live);
        status.textContent = live ? 'Live' : 'Paused';
        if (changed) render();
        if (data.version !== show.version && !checking) updateContent();
      } catch (err) {
        if (!signal.aborted) {
          offline();
          if (err.blocked || err.disconnected) await lockDisplay(err);
        }
      } finally { waiting = false; }
    }
    function rotate() {
      clearInterval(ctx.rotate);
      if (view !== 'rotate' || games.length < 2) return;
      ctx.rotate = setInterval(() => {
        const filled = games.filter((g) => boards[g.id]?.length);
        const available = filled.length ? filled : games.filter((g) => boards[g.id]);
        if (!available.length) return;
        const next = available[(available.findIndex((g) => g.id === current) + 1) % available.length].id;
        if (current !== next) { current = next; render(); }
      }, 12000);
    }
    if (!idleBoard) ctx.onClick('[data-board-game]', (target) => { current = target.dataset.boardGame; render(); rotate(); });
    if (sample) { render(); rotate(); return; }
    if (local) {
      const refresh = async (event) => {
        try {
          const entries = tv ? tv.scores : await BoothSync.localScores(key, device.uuid);
          if (tv && !entries) throw Error('Local scores unavailable');
          if (signal.aborted) return;
          boards = Object.fromEntries(games.map(g => [g.id, entries?.[g.id] || []]));
          // Only the rotating view follows a player who shares a score.
          if (view === 'rotate')
            current = event?.detail || games.find(g => boards[g.id].length)?.id || games[0]?.id;
          fresh = Date.now();
          status.textContent = 'This PC';
          status.dataset.live = 'true';
          render();
          rotate();
        } catch {
          status.dataset.live = 'false';
          status.textContent = 'Local scores unavailable';
        }
      };
      ctx.on(window, 'local-score', refresh);
      refresh();
      return;
    }
    ctx.on(window, 'online', poll);
    ctx.on(window, 'offline', offline);
    render();
    poll();
    ctx.poll = setInterval(poll, 5000);
    rotate();
  },
  onHide(ctx) {
    clearInterval(ctx.poll);
    clearInterval(ctx.rotate);
  },
});
