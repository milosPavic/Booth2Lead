'use strict';
// One shuffled deck per hand. Aces count as one unless a single extra ten fits.
function freshDeck() {
  return shuffle(
    ['♠', '♥', '♦', '♣'].flatMap((suit) =>
      ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].map((rank) => ({ rank, suit })),
    ),
  );
}
function handValue(cards) {
  let total = 0,
    ace = false;
  for (const { rank } of cards) {
    if (rank === 'A') {
      total++;
      ace = true;
    } else total += Number(rank) || 10;
  }
  return total + (ace && total <= 11 ? 10 : 0);
}
function deal21(deck = freshDeck()) {
  const player = [deck.pop()],
    dealer = [deck.pop()];
  player.push(deck.pop());
  dealer.push(deck.pop());
  let result = '';
  function stand() {
    if (result) return;
    const p = handValue(player);
    if (p > 21) {
      result = 'Over 21. Dealer wins.';
      return;
    }
    while (handValue(dealer) < 17) dealer.push(deck.pop());
    const d = handValue(dealer);
    result =
      d > 21 ? 'Dealer went over. You win!' : p === d ? 'Tie game' : p > d ? 'You win!' : 'Dealer wins';
  }
  function hit() {
    if (result) return;
    player.push(deck.pop());
    if (handValue(player) >= 21) stand();
  }
  const p = handValue(player),
    d = handValue(dealer);
  if (p === 21 || d === 21)
    result = p === d ? 'Both have 21. Tie game.' : p === 21 ? '21! You win!' : 'Dealer has 21.';
  return {
    player,
    dealer,
    hit,
    stand,
    get won() {
      const p = handValue(player), d = handValue(dealer);
      return !!result && p <= 21 && (d > 21 || p > d);
    },
    get result() {
      return result;
    },
  };
}
function cardFace({ rank, suit }) {
  const red = suit === '♥' || suit === '♦';
  const name = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' }[suit];
  const corner = `<span>${rank}<i>${suit}</i></span>`;
  return `<div class="playingCard ${red ? 'redSuit' : ''}" role="img" aria-label="${rank} of ${name}">${corner}<b>${suit}</b>${corner}</div>`;
}
function start21(ctx, image, log) {
  const hands = gameConfig().hands || 5;
  let current = 0, wins = 0, ties = 0, round;
  const { stage } = gameStage(ctx, log.game, 'table21', `
 <div class="felt">
  ${image ? `<img class="feltBackdrop" src="${esc(image.src)}" alt="">` : ''}
  <div class="hand21 dealerHand"></div>
  <div class="line21"><strong role="status"></strong></div>
  <div class="hand21 playerHand"></div>
  <div class="turn21"></div>
  <div class="rules21">Aces count as 1 or 11. Face cards count as 10. Dealer stands on 17.</div>
 </div>`);
  function hand(selector, name, cards, hide) {
    const shown = hide ? cards.slice(0, 1) : cards;
    const label = handValue(shown) + (hide ? ' + ?' : '');
    const back = hide
      ? `<div class="playingCard back21" role="img" aria-label="Hidden card">${gameLogo()}</div>`
      : '';
    const row = stage.querySelector(selector);
    row.innerHTML = `<div class="handScore">${name}<strong>${label}</strong></div><div class="handCards" style="--cards:${cards.length}">${shown.map(cardFace).join('')}${back}</div>`;
  }
  const actions = stage.querySelector('.turn21');
  function nextHand() {
    current++;
    round = deal21();
    actions.innerHTML = `<button class="btn primary" data-hit>Hit ${icon('plus', 19)}</button><button class="btn outline" data-stand>Stand ${icon('check', 19)}</button>`;
    actions.querySelector('[data-hit]').onclick = () => {
      round.hit();
      draw();
    };
    actions.querySelector('[data-stand]').onclick = () => {
      round.stand();
      draw();
    };
    draw();
  }
  function draw() {
    const done = !!round.result;
    if (round.won) wins++;
    else if (done && handValue(round.player) === handValue(round.dealer)) ties++;
    const progress = roundPoints(log.game, { wins, hands });
    showProgress(stage, `Hand ${current} / ${hands}`, progress);
    hand('.dealerHand', 'Dealer', round.dealer, !done);
    hand('.playerHand', 'You', round.player, false);
    stage.querySelector('.line21 strong').textContent = round.result || 'Your turn';
    if (!done) return;
    if (current === hands) {
      const losses = hands - wins - ties;
      const outcome = wins > losses ? 'win' : wins === losses ? 'tie' : 'loss';
      finishGame(ctx, log, { wins, hands, ties }, `${wins} of ${hands} hands won`, outcome);
    } else {
      actions.innerHTML = `<button class="btn primary" data-next-hand>Next hand ${icon('arrow-right', 18)}</button>`;
      actions.firstElementChild.onclick = nextHand;
    }
  }
  nextHand();
  window.scrollTo(0, 0);
}
