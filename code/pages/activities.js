'use strict';
// The page owns navigation, timers and results. A round owns only its board.
function playActivity(ctx, log, photos) {
  const { game } = log;
  const { stage, tick } = gameStage(ctx, game, 'activityRound',
    '<div class="activityBoard"><h3 aria-live="polite"></h3><div class="activityPlay"></div></div>');
  const board = stage.querySelector('.activityPlay');
  const prompt = (message) => { stage.querySelector('.activityBoard h3').textContent = message; };
  function later(fn, ms) {
    clearTimeout(ctx.timer);
    ctx.timer = setTimeout(() => {
      if (board.isConnected && !ctx.signal.aborted && !log.complete) fn();
    }, ms);
  }
  function progress(label, value) {
    showProgress(stage, label, value == null ? 0 : roundPoints(game, { value }));
  }
  function complete(label, value) {
    board.inert = true;
    tick();
    clearInterval(ctx.clock);
    progress(label, value);
    later(() => finishGame(ctx, log, { value }, label, game === 'quiz' && !value ? 'complete' : 'win'), 620);
  }
  const start = { scratch: scratchCard, quiz: photoQuiz, reaction: reactionTargets,
    differences: findDifferences, productMatch: matchProducts };
  start[game]({ photos, board, prompt, later, progress, complete });
}

function scratchCard({ photos, board, prompt, progress, complete }) {
  const draw = Math.floor(Math.random() * 10);
  prompt('Rub the silver card to reveal your score');
  board.innerHTML = `<div class="scratchTicket">
    ${photos[0] ? `<img src="${esc(photos[0].src)}" alt="">` : ''}
    <strong>${roundPoints('scratch', { value: draw })} pts</strong>
    <canvas width="720" height="480" tabindex="0" role="button" aria-label="Scratch card"></canvas>
    </div>`;
  const canvas = board.querySelector('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const foil = g.createLinearGradient(0, 0, 720, 480);
  ['#8395ab','#e6eef4','#b9c8d8','#fbfdff','#92a4b8'].forEach((c,i) => foil.addColorStop(i / 4,c));
  g.fillStyle = foil;
  g.fillRect(0, 0, 720, 480);
  g.fillStyle = '#182c442d';
  for (let y = 12; y < 480; y += 24) for (let x = 12; x < 720; x += 24) {
    g.beginPath();
    g.arc(x, y, 2, 0, 2 * Math.PI);
    g.fill();
  }
  g.fillStyle = '#19334c';
  g.textAlign = 'center';
  g.font = 'bold 42px sans-serif';
  g.fillText('Scratch here', 360, 255);
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = 96;
  g.lineCap = 'round';
  let previous, last = 0;
  progress('0% revealed');
  function reveal() {
    if (board.inert) return;
    canvas.hidden = true;
    complete('Revealed', draw);
  }
  function check() {
    if (board.inert) return;
    last = performance.now();
    const pixels = g.getImageData(0, 0, 720, 480).data;
    let cleared = 0;
    for (let y = 4; y < 480; y += 8) for (let x = 4; x < 720; x += 8) {
      if (pixels[(720 * y + x) * 4 + 3] < 128) cleared++;
    }
    const percent = Math.round(cleared / 54);
    progress(percent + '% revealed');
    if (percent >= 55) reveal();
  }
  function rub(e) {
    if (board.inert || !canvas.hasPointerCapture(e.pointerId)) return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * 720 / r.width, y = (e.clientY - r.top) * 480 / r.height;
    g.beginPath();
    g.moveTo(previous?.x ?? x, previous?.y ?? y);
    g.lineTo(x + .01, y);
    g.stroke();
    previous = { x, y };
    if (performance.now() - last >= 100) check();
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    previous = null;
    rub(e);
  };
  canvas.onpointermove = rub;
  canvas.onlostpointercapture = check;
  canvas.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') reveal(); };
}

function photoQuiz({ photos, board, prompt, later, progress, complete }) {
  const questions = photos.slice(0, 3);
  let index = 0, correct = 0;
  function ask() {
    const photo = questions[index];
    prompt('Which title matches this photo?');
    progress(`${index+1} / 3`, correct);
    board.innerHTML = `<div class="photoQuiz"><img src="${esc(photo.src)}" alt="Quiz photo">
      <div>${shuffle(questions).map((p) => `<button type="button" class="btn outline">${esc(p.title)}</button>`).join('')}</div></div>`;
    const answers = [...board.querySelectorAll('button')];
    for (const button of answers) button.onclick = () => {
      const right = answers.find((b) => b.textContent === photo.title);
      answers.forEach((b) => { b.disabled = true; });
      right.classList.add('rightChoice');
      if (button === right) {
        correct++;
        prompt('Correct!');
      } else {
        button.classList.add('wrongChoice');
        prompt('Answer · ' + photo.title);
      }
      progress(`${correct} / 3`, correct);
      if (++index === 3) complete(correct + ' / 3 correct', correct);
      else later(ask, 850);
    };
  }
  ask();
}

function reactionTargets({ photos, board, prompt, progress, complete, later }) {
  board.innerHTML = `<div class="reactionField">
    ${photos[0] ? `<img src="${esc(photos[0].src)}" alt="">` : ''}
    <button type="button" class="reactionTarget" aria-label="Tap target" hidden></button></div>`;
  const field = board.firstElementChild, target = field.querySelector('button');
  let started, hits = 0, total = 0;
  function wait() {
    target.hidden = true;
    prompt('Wait for the target');
    progress(hits + ' / 5', hits ? Math.round(total / hits) : null);
    later(() => {
      target.style.left = 15 + Math.random() * 70 + '%';
      target.style.top = 18 + Math.random() * 64 + '%';
      target.hidden = false;
      started = performance.now();
      prompt('Tap the target!');
    }, 500 + Math.random() * 1100);
  }
  field.onclick = (e) => {
    if (board.inert) return;
    if (target.hidden || e.target !== target) {
      total += 500;
      prompt('Miss · +500 ms');
      return;
    }
    total += performance.now() - started;
    if (++hits === 5) {
      const avg = Math.min(3600000, Math.round(total / 5));
      complete(avg + ' ms avg', avg);
    } else wait();
  };
  wait();
}

function threePairs({ prompt, progress, complete }, instruction) {
  let done = 0, misses = 0;
  prompt(instruction);
  progress('0 / 3');
  return (correct) => {
    if (correct) done++;
    else misses = Math.min(misses + 1, 100000);
    if (done === 3) return complete(misses + (misses === 1 ? ' miss' : ' misses'), misses);
    prompt(correct ? instruction : 'Try again · ' + instruction);
    progress(`${done} / 3`, done ? misses : null);
  };
}

function findDifferences(round) {
  const { photos, board } = round;
  const report = threePairs(round, 'Find 3 changed symbols');
  const symbols = shuffle(matchSymbols);
  const changes = shuffle([0,1,2,3,4,5,6,7,8]).slice(0,3);
  const side = (copy) => `<div class="spotPhoto">
    <img src="${esc(photos[0].src)}" alt="">
    ${symbols.slice(0,9).map((symbol,i) => {
      const n = changes.indexOf(i);
      const [name, color, path] = copy && n >= 0 ? symbols[9+n] : symbol;
      return `<button type="button" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="${color}" d="${path}"/></svg></button>`;
    }).join('')}</div>`;
  board.innerHTML = `<div class="spotPair">${side(false)}${side(true)}</div>`;
  const tiles = [...board.querySelectorAll('button')];
  tiles.forEach((tile,i) => {
    const position = i % 9;
    tile.onclick = () => {
      const changed = changes.includes(position);
      for (const cell of [tiles[position],tiles[position+9]]) {
        cell.classList.add(changed ? 'spotFound' : 'spotMiss');
        cell.disabled = true;
      }
      report(changed);
    };
  });
}

function matchProducts(round) {
  const { photos, board } = round;
  const report = threePairs(round, 'Choose a product and its name');
  const products = photos.slice(0,3);
  const names = shuffle(products);
  if (names.every((p,i) => p === products[i])) names.push(names.shift());
  board.innerHTML = `<div class="productPairs">
    <div>${products.map((p,i) => `<button type="button" aria-label="Photo ${i+1}" aria-pressed="false">
      <img src="${esc(p.src)}" alt=""></button>`).join('')}</div>
    <div>${names.map((p) => `<button type="button" aria-pressed="false">${esc(p.title)}</button>`).join('')}</div>
  </div>`;
  const picked = [null,null];
  const rows = board.querySelectorAll('.productPairs > div');
  rows.forEach((row,side) => [...row.children].forEach((button, i) => {
    button.onclick = () => {
      const old = picked[side];
      old?.button.setAttribute('aria-pressed','false');
      const select = old?.button !== button;
      picked[side] = select ? { button, item: (side ? names : products)[i] } : null;
      button.setAttribute('aria-pressed',String(select));
      if (!picked[0] || !picked[1]) return;
      const matched = picked[0].item === picked[1].item;
      for (const { button: tile } of picked) {
        tile.setAttribute('aria-pressed','false');
        if (matched) {
          tile.disabled = true;
          tile.classList.add('rightChoice');
        } else tile.animate([{ boxShadow: 'inset 0 0 0 5px #d53838' }, { boxShadow: 'none' }], 420);
      }
      picked.fill(null);
      report(matched);
    };
  }));
}
