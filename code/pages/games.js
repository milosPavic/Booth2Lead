'use strict';
function gameDeck(images, pairs) {
  const pool = shuffle(images);
  const marks = ['●', '★', '◆', '▲', '♥', '✚', '☀', '■', '✿'];
  return Array.from({ length: pairs }, (_, n) => {
    const item = pool[n % pool.length];
    const mark = pairs > pool.length ? marks[Math.floor(n / pool.length)] : '';
    return { ...item, mark, title: item.title + (mark ? ' ' + mark : '') };
  });
}
const activities = [
  {
    id: 'puzzle',
    title: 'Puzzle',
    icon: 'layout-grid',
    description: 'Fit all 36 pieces into the square.',
    help: 'Each round uses one photo for a 6 × 6 puzzle.',
    min: 1,
  },
  {
    id: 'match',
    title: 'Match cards',
    icon: 'layers',
    description: 'Find all the matching pairs.',
    help: 'Use at least two photos. A symbol distinguishes pairs when photos repeat.',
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
];
function sourceForGame(cfg, id) {
  if (cfg.sources?.[id]) return cfg.sources[id];
  // Older shows used a shared selection. Keep it independent for each game now.
  if (id !== 'twentyOne' && cfg.items?.length) return { mode: 'choose', items: cfg.items.slice() };
  return { mode: 'random', items: [] };
}
function gamesEnabled(cfg) {
  return cfg?.enabled ?? activities.some(({ id }) => !!cfg?.[id]);
}
function gameOptions(s, items) {
  const cfg = previewData.games || s.games || {};
  const visible = items.filter((m) => m.type === 'image');
  const cards = [];
  for (const game of activities) {
    if (cfg.enabled === false || !cfg[game.id]) continue;
    const source = sourceForGame(cfg, game.id);
    const allowed = new Set(source.items);
    const images = source.mode === 'random' ? visible : visible.filter((m) => allowed.has(m.id));
    if (images.length < game.min) continue;
    const cover = images.find((m) => !cards.some((c) => c.cover?.id === m.id)) || images[0];
    cards.push({ ...game, images, cover });
  }
  return { cards, pairs: cfg.pairs || 12 };
}
function gamesMenu({ cards }) {
  return `<section class="content"><h1>Games</h1><div class="grid browse gameMenu">${cards.map(({ id, title, description, cover }) => `<article><button class="openGroup" data-game="${id}"><span class="thumb">${cover ? `<img src="${esc(cover.src)}" alt="">` : ''}${id === 'twentyOne' ? '<span class="tablePreview" aria-hidden="true"><b>A♠</b><b>K♥</b></span>' : ''}</span><span class="groupInfo"><strong class="groupName">${title}</strong><small>${description}${icon('arrow-right', 21)}</small></span></button></article>`).join('')}</div></section>`;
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
function playRound(ctx, game) {
  const { node, signal } = ctx;
  const games = availableItems().games;
  const settings = games.cards.find((c) => c.id === game);
  if (!settings) return;
  const { images } = settings;
  const { pairs } = games;
  clearTimeout(ctx.timer);
  let first = null,
    moves = 0,
    busy = false;
  const matched = new Set();
  const log = { game, complete: false };
  if (session && show.modules.analytics) {
    session.games.push(log);
    record();
  }
  if (game === 'puzzle') return startJigsaw(ctx, shuffle(images)[0], log);
  if (game === 'twentyOne') return start21(ctx, shuffle(images)[0], log);
  const pool = gameDeck(images, pairs);
  const title = 'Match cards';
  const grid = { 8: 4, 10: 5, 12: 6, 15: 6, 18: 6 }[pairs];
  const keys = pool.map((_, i) => i);
  const tiles = shuffle(keys.concat(keys));
  const stage = node.querySelector('.content');
  stage.className = 'content playing cardTable';
  stage.innerHTML = `<div class="gameHead"><button type="button" class="btn outline" data-back>${icon('arrow-left')}Games</button><h2>${title}</h2><span class="moveCount" role="status">0 moves</span><button class="btn outline" type="button" data-game="${game}">${icon('refresh-cw', 17)}Restart</button></div>
  <div class="gameLayout"><div class="board match" style="--cols:${grid};--rows:${(pairs * 2) / grid}"></div>
  <div class="instructions"><strong class="pairProgress">0 / ${pairs} pairs</strong><p>${pool[0].mark ? 'Match the photo and symbol.' : 'Find the matching photos.'}</p></div></div>`;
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
          ? `<img draggable="false" src="${esc(pool[pos].src)}" alt="">${pool[pos].mark ? `<b class="pairMark">${pool[pos].mark}</b>` : ''}`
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
      stage.querySelector('.moveCount').textContent = moves + (moves === 1 ? ' move' : ' moves');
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
    log.complete = true;
    if (show.modules.analytics) record();
    board.classList.add('won');
    stage.querySelector('.instructions').innerHTML =
      `<h2 role="status">Well done!</h2><p>You finished in ${moves} ${moves === 1 ? 'move' : 'moves'}.</p><button class="btn primary" data-game="${game}">Play again ${icon('arrow-right')}</button><button class="btn outline" data-back>All games</button>`;
  }
}
visitorNav.register('games', {
  beforeShow(ctx) {
    renderVisitor(ctx, true);
  },
  onShow(ctx) {
    idle();
    ctx.node.addEventListener(
      'click',
      (e) => {
        const button = e.target.closest('[data-game],[data-back]');
        if (!button) return;
        if (button.hasAttribute('data-back')) visitorNav.navigate('games');
        else playRound(ctx, button.dataset.game);
      },
      { signal: ctx.signal },
    );
  },
  update({ node }) {
    const basketButton = node.querySelector('[data-act="basket"]');
    if (basketButton) {
      basketButton.innerHTML = cartIcon();
      basketButton.setAttribute('aria-label', cartLabel());
    }
  },
  beforeHide(ctx) {
    clearTimeout(ctx.timer);
  },
});
