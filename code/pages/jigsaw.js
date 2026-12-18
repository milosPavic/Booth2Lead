'use strict';
// A shared edge is traversed in reverse with the opposite normal by its neighbor.
const puzzleSize = 6;
const puzzleCount = puzzleSize ** 2;
const puzzleSide = puzzleSize * 100;
function jigsawPaths() {
  const n = puzzleSize;
  const randomEdge = () => (Math.random() < 0.5 ? -1 : 1) * (0.77 + Math.random() * 0.27);
  const down = Array.from({ length: n * (n - 1) }, randomEdge);
  const right = Array.from({ length: n * (n - 1) }, randomEdge);
  function edge(x, y, dx, dy, sign) {
    const point = (a, b) => `${x + dx * a + dy * b * sign} ${y + dy * a - dx * b * sign}`;
    if (!sign) return 'L' + point(100, 0);
    return (
      'L' +
      point(30, 0) +
      ' C' +
      point(41, 0) +
      ' ' +
      point(43, 3) +
      ' ' +
      point(39, 10) +
      ' C' +
      point(28, 30) +
      ' ' +
      point(72, 30) +
      ' ' +
      point(61, 10) +
      ' C' +
      point(57, 3) +
      ' ' +
      point(59, 0) +
      ' ' +
      point(70, 0) +
      ' L' +
      point(100, 0)
    );
  }
  return Array.from({ length: puzzleCount }, (_, i) => {
    const col = i % puzzleSize,
      row = Math.floor(i / puzzleSize),
      x = col * 100,
      y = row * 100;
    return (
      `M${x} ${y}` +
      edge(x, y, 1, 0, row ? -down[i - n] : 0) +
      edge(x + 100, y, 0, 1, col < n - 1 ? right[row * (n - 1) + col] : 0) +
      edge(x + 100, y + 100, -1, 0, row < n - 1 ? down[i] : 0) +
      edge(x, y + 100, 0, -1, col ? -right[row * (n - 1) + col - 1] : 0) +
      'Z'
    );
  });
}
function startJigsaw(ctx, image, log) {
  const stage = ctx.node.querySelector('.content');
  stage.className = 'content playing jigsaw';
  const paths = jigsawPaths();
  const img = `<image href="${esc(image.src)}" width="${puzzleSide}" height="${puzzleSide}" preserveAspectRatio="xMidYMid slice"/>`;
  const order = shuffle(paths.map((_, i) => i));
  const positions = [];
  // Six pieces above, six below, twelve on either side. Transpose for portrait screens.
  for (let k = 0; k < puzzleSize; k++) {
    positions.push(
      [k + 3, 1],
      [k + 3, puzzleSize + 2],
      [1, k + 2],
      [2, k + 2],
      [puzzleSize + 3, k + 2],
      [puzzleSize + 4, k + 2],
    );
  }
  const labels = paths.map((_, i) => `Row ${Math.floor(i / puzzleSize) + 1} column ${(i % puzzleSize) + 1}`);
  stage.innerHTML = `<div class="gameHead">
    <button type="button" class="btn outline" data-back>${icon('arrow-left')}Games</button>
    <h2>Puzzle</h2><span class="moveCount" role="status">0 / ${puzzleCount}</span>
    <button class="btn outline" data-hint aria-pressed="false">${icon('eye')}Hint</button>
    <button class="btn outline" type="button" data-game="puzzle">${icon('refresh-cw', 17)}Restart</button></div>
    <div class="jigsawSpace">
    <div class="jigsawSquare"><svg viewBox="0 0 ${puzzleSide} ${puzzleSide}" role="group" aria-label="Puzzle board">
    <g class="guide">${img}</g>
    ${paths
      .map(
        (path, i) => `<g><clipPath id="joint-${i}"><path d="${path}"/></clipPath>
      <g class="placedImage" clip-path="url(#joint-${i})">${img}</g>
      <path class="jointHalo" d="${path}"/>
      <path role="button" tabindex="0" aria-label="${labels[i]} space" class="joint" d="${path}" data-space="${i}"/>
      <g class="pieceCheck" aria-hidden="true" transform="translate(${(i % puzzleSize) * 100 + 50} ${Math.floor(i / puzzleSize) * 100 + 50})">
        <circle r="10" fill="#087b48" stroke="white" stroke-width="1.6"/>
        <path d="M-4.6 0 L-1.6 3.1 L4.8 -3.2" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </g></g>`,
      )
      .join('')}
    </svg></div>
    ${order
      .map((i, k) => {
        const x = (i % puzzleSize) * 100 - 28,
          y = Math.floor(i / puzzleSize) * 100 - 28;
        return `<button class="piece" type="button" aria-label="Piece ${i + 1}" aria-pressed="false" style="--column:${positions[k][0]};--row:${positions[k][1]}" data-piece="${i}">
      <svg viewBox="${x} ${y} 156 156" aria-hidden="true"><clipPath id="loose-${i}"><path d="${paths[i]}"/></clipPath>
      <g clip-path="url(#loose-${i})">${img}</g><path d="${paths[i]}" fill="none" stroke="#ffffffcc" stroke-width="1.2"/></svg></button>`;
      })
      .join('')}</div><div class="gameMessage" role="status">Drag each piece into the square.</div>`;
  const board = stage.querySelector('.jigsawSquare');
  const space = stage.querySelector('.jigsawSpace');
  const message = stage.querySelector('.gameMessage');
  const hint = stage.querySelector('[data-hint]');
  const placed = new Set();
  let selected, drag;
  hint.onclick = () => hint.setAttribute('aria-pressed', board.classList.toggle('hintOn'));
  function select(button) {
    selected?.setAttribute('aria-pressed', 'false');
    selected = button;
    button?.setAttribute('aria-pressed', 'true');
  }
  function place(button, index) {
    const id = Number(button.dataset.piece);
    select(null);
    if (id !== index || placed.has(id)) {
      message.textContent = index < 0 ? 'Drop the piece inside the square.' : 'Try another space.';
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        button.animate([{ translate: '-5px' }, { translate: '5px' }, { translate: '0px' }], {
          duration: 180,
        });
      return;
    }
    placed.add(id);
    button.hidden = true;
    const slot = board.querySelector(`[data-space="${id}"]`);
    slot.parentElement.classList.add('locked');
    // A completed edge takes precedence over a neighboring vacant edge.
    slot.ownerSVGElement.append(slot.parentElement);
    slot.removeAttribute('tabindex');
    slot.setAttribute('aria-disabled', 'true');
    stage.querySelector('.moveCount').textContent = placed.size + ' / ' + puzzleCount;
    message.textContent = 'Keep going!';
    if (placed.size === puzzleCount) {
      log.complete = true;
      if (show.modules.analytics) record();
      board.classList.add('solved');
      hint.hidden = true;
      message.innerHTML = `<strong>Well done!</strong><button class="btn primary" data-game="puzzle">Play again ${icon('arrow-right')}</button><button class="btn outline" data-back>All games</button>`;
    }
  }
  function resetDrag() {
    if (!drag) return;
    drag.ghost.remove();
    drag.button.classList.remove('held');
    drag = null;
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.moved = true;
    const size = drag.size;
    drag.ghost.style.transform = `translate3d(${e.clientX - size / 2}px,${e.clientY - size / 2}px,0)`;
  }
  for (const button of space.querySelectorAll('.piece')) {
    button.onpointerdown = (e) => {
      if (drag || e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      select(null);
      button.setPointerCapture(e.pointerId);
      const size = (board.getBoundingClientRect().width * 156) / puzzleSide;
      const ghost = button.querySelector('svg').cloneNode(true);
      const clip = ghost.querySelector('clipPath');
      clip.id = 'drag-clip';
      ghost.querySelector('g').setAttribute('clip-path', 'url(#drag-clip)');
      ghost.classList.add('dragPiece');
      ghost.style.width = ghost.style.height = size + 'px';
      stage.append(ghost);
      button.classList.add('held');
      drag = { button, ghost, size, x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false };
      move(e);
    };
    button.onpointermove = move;
    button.onpointercancel = button.onlostpointercapture = resetDrag;
    button.onpointerup = (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      move(e);
      const moved = drag.moved;
      resetDrag();
      if (!moved) {
        select(button);
        message.textContent = 'Tap a space inside the square.';
        return;
      }
      const r = board.getBoundingClientRect();
      // A release outside is always a miss, even within snapping distance of an edge.
      const x = ((e.clientX - r.left) / r.width) * puzzleSize,
        y = ((e.clientY - r.top) / r.height) * puzzleSize;
      const inside = x >= 0 && x < puzzleSize && y >= 0 && y < puzzleSize;
      place(button, inside ? Math.floor(y) * puzzleSize + Math.floor(x) : -1);
    };
    button.onclick = (e) => {
      if (e.detail === 0 && !button.hidden) select(button);
    };
  }
  board.onclick = (e) => {
    const target = e.target.closest('[data-space]');
    if (target && selected) place(selected, Number(target.dataset.space));
  };
  board.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  };
  window.scrollTo(0, 0);
}
