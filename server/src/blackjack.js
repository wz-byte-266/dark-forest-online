import { randomInt } from 'node:crypto';

export const BLACKJACK_RULES = { minBet: 2, maxBet: 100, turnSeconds: 60 };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♣', '♦'];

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
