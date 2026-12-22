'use strict';
// A photo never has a mark over it. Each pair has a single visual to remember.
// Standalone shapes fill only the remaining slots after three looks per photo.
const matchSymbols = [
  ['Star', '#b55100', 'M12 1 15.4 8 23 9 17.5 14.4 19 22 12 18.4 5 22 6.5 14.4 1 9 8.6 8Z'],
  ['Heart', '#c7274c', 'M12 22 3 13C-3 6 6-2 12 5 18-2 27 6 21 13Z'],
  ['Lightning', '#6045c4', 'M13 1 3 14H11L10 23 21 9H13L16 1Z'],
  ['Moon', '#243b86', 'M16 2A10.5 10.5 0 1 0 22 16 9.4 9.4 0 0 1 16 2Z'],
  ['Tree', '#087656', 'M12 1 4 11H8L2 19H10V23H14V19H22L16 11H20Z'],
  ['Music', '#9d287a', 'M9 5 22 2V16A4 3.5 0 1 1 19 12.6V7L12 8.6V19A4 3.5 0 1 1 9 15.6Z'],
  ['Cloud', '#116ba4', 'M5 19A5 5 0 0 1 5 9 7 7 0 0 1 18.5 9.2 5 5 0 0 1 19 19Z'],
  ['Crown', '#965e08', 'M1 5 7 10 12 2 17 10 23 5 20 17H4ZM4 19H20V22H4Z'],
  ['Diamond', '#008087', 'M12 1 22 12 12 23 2 12Z'],
  ['Arrow', '#235bb6', 'M1 9H13V3L23 12 13 21V15H1Z'],
  ['Umbrella', '#b34317', 'M11 3V1H13V3Q22 4 23 13Q20 10 17 13Q15 11 13 12V19A4 4 0 0 1 5 19H8A1 1 0 0 0 10 19V12Q9 11 7 13Q4 10 1 13Q2 4 11 3Z'],
  ['Plus', '#9c334a', 'M9 2H15V9H22V15H15V22H9V15H2V9H9Z'],
];
function gameDeck(images, pairs) {
  const pool = shuffle(images);
  const looks = ['original', 'black and white', 'diagonal color and black and white'];
  return Array.from({ length: pairs }, (_, n) => {
    const look = Math.floor(n / pool.length);
    if (look < looks.length) {
      const item = pool[n % pool.length];
      return { ...item, look, title: item.title + (look ? ' · ' + looks[look] : '') };
    }
    const [title, color, path] = matchSymbols[n - 3 * pool.length];
    return { title, color, path };
  });
}
function matchFace(card) {
  if (card.path) return `<span class="pairSymbol" style="color:${card.color}"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="${card.path}"/></svg></span>`;
  const photo = `<img draggable="false" src="${esc(card.src)}" alt="">`;
  return `<span class="pairPhoto" data-look-id="${card.look}">${photo}${card.look === 2 ? photo : ''}</span>`;
}
const activities = [
  {
    id: 'puzzle',
    title: 'Puzzle',
    icon: 'layout-grid',
    description: 'Fit 36 pieces. Finish faster for more points.',
    help: 'Each round uses one photo for a 6 × 6 puzzle.',
    min: 1,
  },
  {
    id: 'match',
    title: 'Match cards',
    icon: 'layers',
    description: 'Find every pair in as few moves as possible.',
    help: 'Match identical cards. Extra pairs use black-and-white photos, then a diagonal split between color and black and white.',
    min: 2,
  },
  {
    id: 'twentyOne',
    title: '21',
    icon: 'sparkles',
    description: 'Beat the dealer without going over 21.',
    help: 'Play against the dealer. A photo sets the table background. No bets.',
    min: 0,
  },
  {
    id: 'wheel',
    title: 'Spin Wheel',
    icon: 'sparkles',
    description: 'Spin for up to 100 points.',
    help: 'Each spin earns points. Choose a background photo or use your brand colors.',
    min: 0,
  },
  {
    id: 'scratch', title: 'Scratch & Win', icon: 'sparkles', min: 0,
    description: 'Rub the silver card to reveal your points.',
    help: 'Scratch the card to uncover a photo and a score. A brand color fills in when there is no image.',
  },
  {
    id: 'quiz', title: 'Brand Quiz', icon: 'book-open', min: 3,
    description: 'Name the photo in three quick rounds.',
    help: 'Choose at least three different photos with distinct, recognizable titles. Titles become answer choices.',
  },
  {
    id: 'reaction', title: 'Reaction Game', icon: 'timer', min: 0,
    description: 'Tap five targets as fast as you can.',
    help: 'Five targets appear one at a time over the selected background.',
  },
  {
    id: 'differences', title: 'Find the Differences', icon: 'search', min: 1,
    description: 'Spot three changed symbols.',
    help: 'Find three symbol changes on two copies of a photo. Tap either side.',
  },
  {
    id: 'productMatch', title: 'Product Match', icon: 'package-open', min: 3,
    description: 'Pair each product with its name.',
    help: 'Uses three visible products with distinct names and photos from Products.',
  },
];
function sourceForGame(cfg, id) {
  if (cfg.sources?.[id]) return cfg.sources[id];
  // Older shows used a shared selection. Keep it independent for each game now.
  if (['match','puzzle'].includes(id) && cfg.items?.length) return { mode: 'choose', items: cfg.items.slice() };
  return { mode: 'random', items: [] };
}
function gamesEnabled(cfg) {
  return cfg?.enabled ?? activities.some(({ id }) => !!cfg?.[id]);
}
function distinctPhotos(photos) {
  const seen = new Set();
  return photos.filter((m) => {
    const key = m.src || m.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function namedPhotos(photos) {
  const names = new Set();
  return distinctPhotos(photos).filter((item) => {
    const name = item.title?.trim().toLowerCase();
    if (!name || names.has(name)) return false;
    names.add(name);
    return true;
  });
}
function gamePhotos(id, photos, products, items) {
  if (id === 'productMatch') return namedPhotos(products.map((p) => ({
    id: p.id, title: p.title, src: productImageSource(p, items),
  })).filter((p) => p.src));
  if (id === 'quiz') return namedPhotos(photos);
  return id === 'match' ? distinctPhotos(photos) : photos;
}
function gameOptions(s, items, products = []) {
  const cfg = previewData.games || s.games || {};
  const visible = items.filter((m) => m.type === 'image');
  const extras = s.gameImages || (s.media || []).filter((m) => m.gamesOnly && !m.visible);
  const selectable = [...visible, ...extras, ...(previewData.games?.uploads || [])];
  const cards = [];
  for (const game of activities) {
    if (cfg.enabled === false || !cfg[game.id]) continue;
    const source = sourceForGame(cfg, game.id);
    const allowed = new Set(source.items);
    const photos = source.mode === 'random' ? visible : selectable.filter((m) => allowed.has(m.id));
    const images = gamePhotos(game.id, photos, products, items);
    if (images.length < game.min) continue;
    const cover = images.find((m) => !cards.some((c) => c.cover?.id === m.id)) || images[cards.length % images.length];
    cards.push({ ...game, images, cover });
  }
  return { cards, pairs: cfg.pairs || 12 };
}
// Every completed round earns up to 100 points. Only this visit counts.
const wheelPoints = [100,30,60,10,80,40,90,20,70,50];
function roundPoints(game, result) {
  if (game === 'scratch') return 10 * (result.value + 1);
  if (game === 'quiz') return Math.round(100 * result.value / 3);
  if (game === 'reaction') return Math.max(10, 100 - Math.floor(Math.max(0, result.value - 300) / 10));
  if (game === 'differences' || game === 'productMatch') return Math.max(10, 100 - 10 * result.value);
  if (game === 'wheel') return wheelPoints[result.segment];
  if (game === 'puzzle') return Math.max(10, Math.min(100, Math.floor(12000 / result.seconds)));
  if (game === 'match') return Math.round((100 * result.pairs) / result.moves);
  return Math.round((100 * result.wins) / result.hands);
}
function gameConfig() {
  return previewData.games || show.games || {};
}
function gameStanding(game) {
  const rounds = (session?.games || []).filter((log) => log.game === game && log.complete);
  const total = rounds.reduce((sum, log) => sum + log.points, 0);
  const levels = gameConfig().levels?.[game] || [];
  const earned = levels.filter((level) => level.score <= total).at(-1);
  const next = levels.find((level) => level.score > total);
  return { rounds, total, earned, next, claim: prizeVisit.claims[game] };
}
function prizeCode(id) {
  return id.replaceAll('-', '').slice(0, 12).toUpperCase().match(/.{4}/g).join(' ');
}
// The same controls and round score are used on the board and at the finish.
function backToGames() {
  return `<button type="button" class="btn outline" data-back aria-label="Back to games">${icon('arrow-left', 23)}</button>`;
}
function newGameButton(game) {
  return `<button type="button" class="btn primary" data-game="${game}" aria-label="New game">${icon('play', 18)}New game</button>`;
}
function roundScore(detail, points) {
  return `<div class="roundScore"><span class="moveCount">${esc(detail)}</span> · <strong>${points} pts</strong></div>`;
}
// All games use the same frame. Only the board, optional tools and game-specific progress vary.
function gameStage(ctx, game, layout, board, { tools = '', onTick } = {}) {
  const stage = ctx.node.querySelector('.content');
  const title = activities.find((item) => item.id === game).title;
  stage.className = 'content playing ' + layout;
  stage.innerHTML = `<div class="gameHead">
    <div class="gameNav">${backToGames()}<h2>${title}</h2></div>
    <div class="roundScore">
      <span class="moveCount"></span>
      <span class="roundClock" role="timer" aria-label="Elapsed time">${icon('timer', 22)}<span>00:00</span></span>
      <strong>0 pts</strong>
    </div>
    <div class="gameActions">${tools}${newGameButton(game)}</div>
  </div>${board}`;
  const clock = stage.querySelector('.roundClock span');
  const started = performance.now();
  function tick() {
    const seconds = Math.floor((performance.now() - started) / 1000);
    clock.textContent = gameTime(seconds);
    onTick?.(stage, seconds);
    return seconds;
  }
  tick();
  ctx.clock = setInterval(tick, 1000);
  return { stage, tick };
}
function gameTime(seconds) {
  return time(seconds).padStart(5, '0');
}
// Only the current round is shown here. Completed rounds accumulate in Games for prizes.
function showProgress(stage, detail, points) {
  const line = stage.querySelector('.roundScore');
  line.querySelector('.moveCount').textContent = detail;
  line.querySelector('strong').textContent = points + ' pts';
}
function prizeButton(game, { earned, claim }) {
  if (!earned) return '';
  return `<button type="button" class="btn primary" data-prize="${game}">${claim ? 'View code' : 'Claim'}</button>`;
}
function resultArt(won) {
  if (!won) return `<div class="resultCards" aria-hidden="true"><b>A♠</b><b>K♥</b></div>`;
  return `<svg class="resultCup" aria-hidden="true" viewBox="0 0 180 108" fill="none">
    <g stroke-linecap="round" stroke-width="4">
      <path d="M33 30l-7-5m10 48-8 4m120-49 6-5m-6 51 7 5" stroke="var(--detail)"/>
      <path d="M18 51h9m126 0h9M50 12l-3-7m83 7 3-7" stroke="#efad26"/>
    </g>
    <path d="M64 24H46Q45 52 72 55M116 24h18q1 28-26 31" stroke="#de8915" stroke-width="7" stroke-linejoin="round"/>
    <path d="M84 60h12v14q0 8 10 12H74q10-4 10-12z" fill="#db8811"/>
    <path d="M60 16h60v13c0 22-13 39-30 39S60 51 60 29z" fill="#ffcb40"/>
    <path d="M109 16h11v13c0 22-13 39-30 39-6 0-11-2-15-5 26 3 34-17 34-47" fill="#f2a016"/>
    <rect x="56" y="11" width="68" height="9" rx="4.5" fill="#ffda67"/>
    <path d="M90 26l4.4 9 10 1.5-7.2 7L99 53l-9-4.7-9 4.7 1.8-9.5-7.2-7 10-1.5z" fill="#fff9df"/>
    <rect x="72" y="83" width="36" height="7" rx="3.5" fill="#ffca40"/>
    <path d="M69 90h42l3 11H66z" fill="var(--ink)"/>
    <rect x="63" y="99" width="54" height="5" rx="2.5" fill="var(--ink)"/>
  </svg>`;
}
function finishGame(ctx, log, result, detail, outcome = 'win') {
  if (log.complete || ctx.signal.aborted || !session?.games.includes(log)) return;
  clearInterval(ctx.clock);
  const game = log.game;
  Object.assign(log, result, { complete: true, points: roundPoints(game, result) });
  if (show.modules.analytics) record();
  const standing = gameStanding(game);
  const prize = standing.claim?.level || standing.earned;
  const title = game === 'wheel' ? 'Spin complete!' :
    game === 'quiz' && result.value < 3 ? 'Quiz complete!' :
    game === 'reaction' ? 'Round complete!' : { win: 'You won!', tie: "It’s a tie!", loss: 'Dealer won' }[outcome];
  const stage = ctx.node.querySelector('.playing');
  // Preserve the board's layout and final clock while the result is open.
  stage.querySelectorAll('.gameHead button').forEach((b) => b.remove());
  for (const child of stage.children) child.inert = true;
  stage.insertAdjacentHTML('beforeend', `<div class="gameResult" role="dialog" aria-labelledby="roundTitle" aria-describedby="roundStats">
    <div class="resultPanel">
      ${resultArt(outcome === 'win' || outcome === 'complete')}
      <h2 id="roundTitle" tabindex="-1">${title}</h2>
      <div id="roundStats">${roundScore(detail, log.points)}</div>
      ${prize ? `<div class="resultPrize">${icon('badge-check', 22)}<b>${esc(prize.name)}</b>${prizeButton(game, standing)}</div>` : ''}
      ${outcome === 'win' && show.modules.leaderboard ? scoreButton(log) : ''}
      <div class="resultActions">${backToGames()}${newGameButton(game)}</div>
    </div>
  </div>`);
  const share = stage.querySelector('[data-share-score]');
  if (share) share.onclick = () => shareWinningScore(ctx, log, share);
  stage.querySelector('#roundTitle').focus({ preventScroll: true });
}
function openPrize(game) {
  const { rounds, earned, next, total, claim } = gameStanding(game);
  if (!session || !earned) return;
  const visit = prizeVisit;
  const level = claim?.level || earned;
  const title = claim ? 'Prize code' : 'Claim your prize';
  const notice = preview ? 'Preview only. No prize will be issued.' :
    'Show this code to booth staff. They can verify it after the display syncs.';
  dialog(title, `<div class="prizeDetail">
    <small>${activities.find((a) => a.id === game).title} · ${claim?.score ?? total} pts</small>
    <h3>${esc(level.name)}</h3>
    ${claim ? `<strong>${preview ? 'DEMO' : prizeCode(claim.id)}</strong><p>${notice}</p>` :
    `<p>One prize per game this visit.${next ? ' Keep playing for ' + esc(next.name) + ' at ' + next.score + ' pts.' : ''}</p>`}
    <p class="error" role="alert"></p>
    <div>${!claim ? '<button class="btn outline" data-dismiss>Keep playing</button>' : ''}
    <button class="btn primary" data-confirm>${claim ? 'Done' : 'Claim prize'}</button></div>
  </div>`, 'prizeDialog');
  const confirm = modal.querySelector('[data-confirm]');
  if (claim) {
    confirm.onclick = closeDialog;
    return;
  }
  modal.querySelector('[data-dismiss]').onclick = closeDialog;
  confirm.disabled = visit.busy;
  confirm.onclick = async () => {
    if (visit.busy || visit !== prizeVisit || visit.claims[game]) return;
    confirm.disabled = visit.busy = true;
    const id = crypto.randomUUID();
    try {
      if (!preview) await queuePrize({
        id, game, version: show.version, visit: visit.id,
        results: rounds.map((r) => r.seconds ?? r.moves ?? r.wins ?? r.segment ?? r.value),
      });
      visit.claims[game] = { id, level, score: total };
      if (visit !== prizeVisit) return;
      document.querySelectorAll(`[data-prize="${game}"]`).forEach((b) => (b.textContent = 'View code'));
      if (confirm.isConnected) openPrize(game);
    } catch {
      if (confirm.isConnected) modal.querySelector('.error').textContent = 'Could not save your claim. Please try again.';
    } finally {
      visit.busy = confirm.disabled = false;
      if (visit === prizeVisit && modal.matches('.prizeDialog')) modal.querySelector('[data-confirm]').disabled = false;
    }
  };
}
function gameSummary(id) {
  const standing = gameStanding(id);
  const { total, earned, next, claim } = standing;
  const level = claim?.level || earned || next;
  const label = level ? `${esc(level.name)} · ${level.score} pts` : 'Up to 100 pts per round';
  return `<div class="gameSummary"><div><b>${total} pts</b><small>${label}</small></div>${prizeButton(id, standing)}</div>`;
}
function gamesMenu({ cards }) {
  const menu = cards.map(({ id, title, description, cover, icon: glyph }) => {
    const is21 = id === 'twentyOne';
    const hint = is21 ? `Win as many of ${gameConfig().hands || 5} hands as you can.` : description;
    const photo = cover ? `<img src="${esc(cover.src)}" alt="">` : '';
    const preview = id === 'wheel' ? '<span class="wheelPreview" aria-hidden="true"></span>' : is21 ? '<span class="tablePreview" aria-hidden="true"><b>A♠</b><b>K♥</b></span>' :
      ['scratch', 'quiz', 'reaction', 'differences', 'productMatch'].includes(id)
        ? `<span class="activityIcon" aria-hidden="true">${icon(glyph, 36)}</span>` : '';
    return catalogCard({
      title, subtitle: hint, image: photo + preview, game: id, arrow: true, footer: gameSummary(id),
    });
  });
  const board = show.modules.leaderboard ? btn('standings', 'Leaderboard', 'chart', 'outline openBoard') : '';
  return `<section class="content catalogPane">${catalogBar([], 'Games', '', null, '', board)}
    <booth-scroll label="games"><div class="grid browse gameMenu">${menu.join('')}</div></booth-scroll></section>`;
}

function shuffle(values) {
  const list = values.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
function gameLogo() {
  return activeBrand().logo
    ? `<img class="gameLogo" src="${esc(activeBrand().logo)}" alt="">`
    : esc(titleFor(show));
}
function startWheel(ctx, image, log) {
  const labels = wheelPoints.map((points,i) =>
    `<b style="transform:rotate(${i*36}deg)">${points}</b>`).join('');
  const {stage,tick} = gameStage(ctx, 'wheel', 'wheelRound', `
    <div class="spinBoard">
      ${image ? `<img src="${esc(image.src)}" alt="">` : ''}
      <div class="spinDevice">
        <div class="spinFace" aria-hidden="true">${labels}</div>
        <button type="button" class="spinButton">Spin</button>
      </div>
    </div>`);
  const button = stage.querySelector('.spinButton');
  const face = stage.querySelector('.spinFace');
  button.onclick = () => {
    if (button.disabled || ctx.signal.aborted) return;
    button.disabled = true;
    stage.querySelector('[data-game]').disabled = true;
    let n;
    do { n = crypto.getRandomValues(new Uint8Array(1))[0]; } while (n >= 250);
    const segment = n % 10;
    const delay = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3100;
    face.style.transitionDuration = delay + 'ms';
    face.style.transform = `rotate(${1800 - segment * 36}deg)`;
    button.textContent = '…';
    ctx.timer = setTimeout(() => {
      if (ctx.signal.aborted || !button.isConnected) return;
      button.textContent = wheelPoints[segment];
      tick();
      clearInterval(ctx.clock);
      showProgress(stage, '1 spin', wheelPoints[segment]);
      ctx.timer = setTimeout(() => finishGame(ctx, log, { segment }, '1 spin'), 650);
    }, delay);
  };
}
function playRound(ctx, game) {
  const { node, signal } = ctx;
  const games = availableItems().games;
  const settings = games.cards.find((c) => c.id === game);
  if (!settings) return;
  ctx.setParams({ game }, false);
  const { images } = settings;
  const { pairs } = games;
  node.querySelector('.kiosk > header').inert = true;
  clearTimeout(ctx.timer);
  clearInterval(ctx.clock);
  let first = null,
    moves = 0,
    busy = false;
  const matched = new Set();
  const log = { game, complete: false };
  if (session) {
    session.games.push(log);
    if (show.modules.analytics) record();
  }
  if (game === 'puzzle') return startJigsaw(ctx, shuffle(images)[0], log);
  if (game === 'wheel') return startWheel(ctx, shuffle(images)[0], log);
  if (game === 'twentyOne') return start21(ctx, shuffle(images)[0], log);
  if (game !== 'match') return playActivity(ctx, log, shuffle(images));
  const pool = gameDeck(images, pairs);
  const moveLabel = () => moves + (moves === 1 ? ' move' : ' moves');
  const grid = { 8: 4, 10: 5, 12: 6, 15: 6, 18: 6 }[pairs];
  const keys = pool.map((_, i) => i);
  const tiles = shuffle(keys.concat(keys));
  const { stage } = gameStage(ctx, game, 'cardTable', `
  <div class="gameLayout"><div class="board match" style="--cols:${grid};--rows:${(pairs * 2) / grid}"></div>
  <div class="instructions"><strong class="pairProgress">0 / ${pairs} pairs</strong><p>Find two identical cards.</p></div></div>`);
  showProgress(stage, moveLabel(), 0);
  const board = stage.querySelector('.board');
  const mark = gameLogo();
  function drawTile(i, revealed = false) {
    const el = board.children[i];
    const pos = tiles[i];
    el.disabled = matched.has(i);
    el.classList.toggle('face', revealed || matched.has(i));
    {
      el.setAttribute('aria-label', revealed || matched.has(i) ? pool[pos].title : 'Card ' + (i + 1));
      el.innerHTML =
        revealed || matched.has(i)
          ? matchFace(pool[pos])
          : mark;
    }
  }
  tiles.forEach((_, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    board.append(button);
    drawTile(i);
    button.onclick = () => {
      if (busy || matched.has(i)) return;
      if (first === i) return;
      if (first === null) {
        first = i;
        drawTile(i, true);
        return;
      }
      const j = first;
      first = null;
      moves++;
      const found = matched.size / 2 + Number(tiles[i] === tiles[j]);
      const accuracy = roundPoints('match', { pairs: found, moves });
      showProgress(stage, moveLabel(), Math.floor(accuracy * found / pairs));
      {
        drawTile(i, true);
        if (tiles[i] === tiles[j]) {
          matched.add(i);
          matched.add(j);
          stage.querySelector('.pairProgress').textContent = matched.size / 2 + ' / ' + pairs + ' pairs';
          drawTile(i);
          drawTile(j);
          if (matched.size === tiles.length) complete();
        } else {
          busy = true;
          ctx.timer = setTimeout(() => {
            if (!signal.aborted) {
              drawTile(i);
              drawTile(j);
              busy = false;
            }
          }, 850);
        }
      }
    };
  });
  function complete() {
    busy = true;
    board.classList.add('won');
    finishGame(ctx, log, { moves, pairs }, moveLabel());
  }
}
visitorNav.register('games', {
  menu: { title: 'Games', icon: 'sparkles', order: 30, available: (a) => a.games.cards.length > 0 },
  content: (s, a) => gamesMenu(a.games),
  restartOnSelect: true,
  route: {
    write: ({ params }) => ({ game: params.game }),
    read(query, { games }) {
      if (!games.cards.length) return null;
      const game = games.cards.find((c) => c.id === query.get('game'));
      return { params: { game: game?.id } };
    },
  },
  beforeShow(ctx) {
    renderVisitor(ctx, true);
  },
  onShow(ctx) {
    if (ctx.params.game) playRound(ctx, ctx.params.game);
    ctx.onAction('standings', () => {
      if (hasLeaderboard(show)) visitorNav.navigate('leaderboard', {mode:'visit'});
    });
    ctx.onClick('[data-game],[data-back],[data-prize]', (button) => {
      if (button.dataset.prize) return openPrize(button.dataset.prize);
      if (button.hasAttribute('data-back')) visitorNav.navigate('games');
      else playRound(ctx, button.dataset.game);
    });
  },
  update(ctx) {
    const { node } = ctx;
    if (node.querySelector('.gameMenu')) return renderVisitor(ctx, true);
    // The live board owns its timer, dealt cards and pieces until the round ends.
    const basketButton = node.querySelector('[data-act="basket"]');
    if (basketButton) {
      basketButton.innerHTML = cartIcon();
      basketButton.setAttribute('aria-label', cartLabel());
    }
  },
  onHide(ctx) {
    clearInterval(ctx.clock);
    clearTimeout(ctx.timer);
  },
});
