'use strict';

// The interactive board is an entrance. Only a dedicated scoreboard stays on the rankings.
function hasLeaderboard(s) {
  return !!s.modules?.leaderboard && activeSurvey(s)?.placement !== 'only' && showCatalog(s).games.cards.length > 0;
}
function displayModes(board) {
  return `<div class="displayModes" role="group" aria-label="Display mode">
    <label><input type="radio" name="displayMode" value="show" ${board ? '' : 'checked'}>${icon('monitor',18)}Show</label>
    <label><input type="radio" name="displayMode" value="board" ${board ? 'checked' : ''}>${icon('chart-no-axes-column',18)}Leaderboard</label>
  </div>`;
}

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
        await BoothSync.save([{ kind:'score', slug:key, device:device.uuid, version:show.version, id, name,
          game:log.game, value:log.moves ?? log.seconds ?? log.wins ?? log.segment ?? log.value, ties:log.ties, ts:Date.now() }]);
        flush();
      }
      entries.set(log.game, { id, points:log.points });
      if (!button.isConnected || session !== visit) return;
      if (form.isConnected) closeDialog();
      const saved = document.createElement('p');
      saved.className = 'scoreSaved';
      saved.setAttribute('role', 'status');
      saved.textContent = preview ? 'Preview only · No score shared' :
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
// Reuse only a confirmed snapshot of this show. Never invent a standing offline.
let lastBoard;
function boardMarkup(s, b, mode, sample = false) {
  const prompt = mode === 'idle' ? `<button class="boardPrompt">Tap to explore ${icon('arrow-right',22)}</button>` : '';
  return `<main class="liveBoard" data-mode="${mode}">
    <header>${mode === 'visit' ? ib('backGames','arrow-left','Back to games','outline') : ''}
      <div class="kbrand">${signature(s,b)}</div>
      <span class="boardSignal" role="status">${sample ? 'Preview' : 'Connecting…'}</span>
      ${sample ? ib('exitpreview', 'x', 'Exit preview', 'outline') : ''}</header>
    <div class="boardMain">
      <div class="boardHeading"><p>${esc(s.title)}</p><h1>Leaderboard</h1>
        <div class="boardTabs"></div>${prompt}
      </div>
      <div class="boardStandings">${sample ? boardRows([]) : ''}</div>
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
    const b = activeBrand();
    ctx.node.innerHTML = boardMarkup(show, b, ctx.params.mode || 'screen', preview);
    paintBrand(ctx.node.firstElementChild, b);
  },
  onShow(ctx) {
    const { node, signal } = ctx;
    const screen = !ctx.params.mode;
    const games = screen && !hasLeaderboard(show) ? [] : availableItems().games.cards;
    const tabs = node.querySelector('.boardTabs');
    const status = node.querySelector('.boardSignal');
    const area = node.querySelector('.boardStandings');
    const idleBoard = ctx.params.mode === 'idle';
    const cached = !preview && lastBoard?.slug === show.slug && lastBoard?.version === show.version ? lastBoard : null;
    let boards = cached?.boards || {}, current = games[0]?.id, fresh = cached?.time || 0, waiting = false;
    if (preview) {
      boards = Object.fromEntries(games.map((g) => [g.id, []]));
      fresh = Date.now();
    }
    if (ctx.params.mode === 'visit') ctx.onAction('backGames', () => visitorNav.navigate('games'));
    if (idleBoard) ctx.on(node, 'click', (event) => {
      if (!modal.open && !event.defaultPrevented && !event.target.closest('[data-act="exitpreview"]')) enterFromLoop();
    });
    function render() {
      const enabled = games.filter((g) => !fresh || boards[g.id]);
      if (!enabled.some((g) => g.id === current)) current = enabled[0]?.id;
      tabs.innerHTML = enabled.map((g) =>
        `<button type="button" ${idleBoard ? 'tabindex="-1"' : ''} data-board-game="${g.id}" aria-pressed="${g.id === current}">${icon(g.icon,21)}${esc(g.title)}</button>`
      ).join('');
      area.innerHTML = !fresh ? '<p class="boardNotice">Waiting for live scores…</p>' :
        !current ? '<p class="boardNotice">Leaderboard unavailable</p>' :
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
        status.dataset.live = String(Object.keys(boards).length > 0);
        status.textContent = Object.keys(boards).length ? 'Live' : 'Paused';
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
      ctx.rotate = setInterval(() => {
        const filled = games.filter((g) => boards[g.id]?.length);
        const available = filled.length ? filled : games.filter((g) => boards[g.id]);
        if (!available.length) return;
        const next = available[(available.findIndex((g) => g.id === current) + 1) % available.length].id;
        if (current !== next) { current = next; render(); }
      }, 12000);
    }
    if (!idleBoard) ctx.onClick('[data-board-game]', (target) => { current = target.dataset.boardGame; render(); rotate(); });
    if (preview) { render(); rotate(); return; }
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
