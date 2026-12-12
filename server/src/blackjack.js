import { randomInt, randomUUID } from 'node:crypto';
import { awardGamePoints, getPointsBalance, holdGameEntryFees } from './statsService.js';

export const BLACKJACK_RULES = { minBet: 2, maxBet: 100, turnSeconds: 60 };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♣', '♦'];
const SAVE_ERROR = '积分保存失败，请稍后重试';

export function handTotal(cards) {
  let aces = 0;
  let total = 0;
  for (const { rank } of cards) {
    if (rank === 'A') aces += 1;
    total += Math.min(RANKS.indexOf(rank) + 1, 10);
  }
  return aces && total + 10 <= 21 ? total + 10 : total;
}

export function isFiveCardCharlie(cards) {
  return cards.length === 5 && handTotal(cards) <= 21;
}

export function dealDeck() {
  const deck = SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function settle(hand, publish) {
  clearTimeout(hand.timer);
  hand.phase = 'settling';
  const { id, bet, nickname, practice, outcome } = hand;
  const profit = outcome === 'blackjack' || outcome === 'charlie' ? bet * 1.5 : outcome === 'win' ? bet : 0;
  const returned = outcome === 'loss' ? 0 : bet;
  const awards = [];
  if (returned) awards.push({ nickname, points: returned, earned: false });
  if (profit) awards.push({ nickname, points: profit });
  if (!practice && !awardGamePoints(awards, { bombId: id })) {
    hand.timer = setTimeout(() => {
      settle(hand, publish);
      publish();
    }, 5_000);
    hand.timer.unref();
    return;
  }
  hand.net = practice ? 0 : returned + profit - bet;
  hand.phase = 'finished';
}

function stand(hand, publish) {
  while (handTotal(hand.dealer) < 17) hand.dealer.push(hand.deck.pop());
  const dealer = handTotal(hand.dealer);
  const player = handTotal(hand.player);
  hand.outcome = dealer > 21 || player > dealer ? 'win' : player === dealer ? 'push' : 'loss';
  settle(hand, publish);
}

function scheduleStand(hand, publish) {
  clearTimeout(hand.timer);
  hand.deadline = Date.now() + BLACKJACK_RULES.turnSeconds * 1_000;
  hand.timer = setTimeout(() => {
    stand(hand, publish);
    publish();
  }, BLACKJACK_RULES.turnSeconds * 1_000);
  hand.timer.unref();
}

export function startBlackjack(game, person, practice, { bet, previousId }, publish) {
  const previous = game.hands.get(person.id);
  if (previous && previous.phase !== 'finished') return '请先完成当前牌局';
  if ((previous?.id ?? null) !== previousId) return '牌局已更新，请重新下注';
  const { minBet, maxBet } = BLACKJACK_RULES;
  if (!Number.isInteger(bet) || bet < minBet || bet > maxBet || bet % 2) {
    return '请下注 2–100 之间的偶数积分';
  }
  if (!practice && getPointsBalance(person.nickname) < bet) return '积分不足';

  const id = randomUUID();
  const deck = dealDeck();
  const player = [deck.pop()];
  const dealer = [deck.pop()];
  player.push(deck.pop());
  dealer.push(deck.pop());
  const hand = { id, nickname: person.nickname, bet, practice, deck, player, dealer, phase: 'playing' };
  if (!practice && !holdGameEntryFees(id, [{ nickname: hand.nickname, points: bet }])) return SAVE_ERROR;
  game.hands.set(person.id, hand);
  const natural = handTotal(player) === 21;
  const dealerNatural = handTotal(dealer) === 21;
  if (natural || dealerNatural) {
    hand.outcome = natural && dealerNatural ? 'push' : natural ? 'blackjack' : 'loss';
    settle(hand, publish);
  } else {
    scheduleStand(hand, publish);
  }
}

export function playBlackjack(hand, { id, cardCount, action }, publish) {
  if (!hand || hand.phase !== 'playing' || id !== hand.id || cardCount !== hand.player.length) {
    return '牌局已更新，请重新操作';
  }
  if (action !== 'hit' && action !== 'stand') return '未知操作';
  if (action === 'stand' || Date.now() >= hand.deadline) {
    stand(hand, publish);
    return;
  }
  hand.player.push(hand.deck.pop());
  const total = handTotal(hand.player);
  if (total > 21) {
    hand.outcome = 'loss';
    settle(hand, publish);
  } else if (isFiveCardCharlie(hand.player)) {
    hand.outcome = 'charlie';
    settle(hand, publish);
  } else if (total === 21) {
    stand(hand, publish);
  } else {
    scheduleStand(hand, publish);
  }
}

export function blackjackView(hand) {
  if (!hand) return null;
  const playing = hand.phase === 'playing';
  const dealer = playing ? [hand.dealer[0], null] : hand.dealer;
  return {
    id: hand.id, bet: hand.bet, phase: hand.phase, player: hand.player, dealer,
    playerTotal: handTotal(hand.player), dealerTotal: handTotal(playing ? dealer.slice(0, 1) : dealer),
    remainingMs: playing ? Math.max(0, hand.deadline - Date.now()) : 0,
    outcome: hand.outcome, net: hand.net,
  };
}
