import { randomInt, randomUUID } from 'node:crypto';
import { dealDeck, handTotal, isFiveCardCharlie, BLACKJACK_RULES } from './blackjack.js';
import { awardGamePoints, getPointsBalance, holdGameEntryFees } from './statsService.js';

export const TABLE_RULES = { ...BLACKJACK_RULES, maxBid: 5, biddingSeconds: 15, seats: 7 };

function schedule(round, seconds, callback) {
  clearTimeout(round.timer);
  round.deadline = Date.now() + seconds * 1000;
  round.timer = setTimeout(callback, seconds * 1000);
  round.timer.unref();
}

function natural(cards) {
  return cards.length === 2 && handTotal(cards) === 21;
}

export function playerNet(player, dealer) {
  const total = handTotal(player.cards);
  const dealerTotal = handTotal(dealer.cards);
  if (total > 21) return -player.stake;
  if (natural(dealer.cards)) return natural(player.cards) ? 0 : -player.stake;
  if (natural(player.cards) || isFiveCardCharlie(player.cards)) return player.stake * 1.5;
  if (dealerTotal > 21 || total > dealerTotal) return player.stake;
  if (total === dealerTotal) return 0;
  return -player.stake;
}

function settle(round, publish) {
  clearTimeout(round.timer);
  round.phase = 'settling';
  const dealer = round.players.find(({ id }) => id === round.dealerId);
  const awards = [];
  for (const player of round.players) {
    if (player === dealer) continue;
    player.net = playerNet(player, dealer);
  }
  dealer.net = -round.players.reduce((sum, player) => sum + (player === dealer ? 0 : player.net), 0);
  for (const player of round.players) {
    if (player.isHost) continue;
    const refund = player.deposit + Math.min(0, player.net);
    if (refund) awards.push({ nickname: player.nickname, points: refund, earned: false });
    if (player.net > 0) awards.push({ nickname: player.nickname, points: player.net });
  }
  if (!awardGamePoints(awards, { bombId: round.id })) {
    schedule(round, 5, () => {
      settle(round, publish);
      publish();
    });
    return;
  }
  round.phase = 'finished';
}

function startTurns(round, phase, publish) {
  round.phase = phase;
  schedule(round, TABLE_RULES.turnSeconds, () => {
    if (phase === 'players') startDealer(round, publish);
    else finishDealer(round, publish);
    publish();
  });
}

function finishDealer(round, publish) {
  const dealer = round.players.find(({ id }) => id === round.dealerId);
  while (handTotal(dealer.cards) < 17) dealer.cards.push(round.deck.pop());
  settle(round, publish);
}

function startDealer(round, publish) {
  const dealer = round.players.find(({ id }) => id === round.dealerId);
  if (round.players.every((player) => player === dealer || handTotal(player.cards) > 21 || isFiveCardCharlie(player.cards))
      || handTotal(dealer.cards) === 21) {
    settle(round, publish);
    return;
  }
  startTurns(round, 'dealer', publish);
}

export function chooseDealer(players) {
  const multiplier = Math.max(1, ...players.map(({ bid }) => bid));
  const called = players.filter(({ bid }) => bid === multiplier);
  const candidates = called.length ? called : players;
  return { candidates, multiplier };
}

function dealRound(round, online, publish) {
  const connected = new Map(online().map(({ id, nickname }) => [id, nickname]));
  const roster = [...round.entries.values()].filter(({ id, nickname }) => connected.get(id) === nickname);
  const cancel = (message) => {
    round.phase = 'cancelled';
    round.message = message;
  };
  if (roster.length < 2) return cancel('在线参赛玩家不足两人，本轮已取消');
  const { candidates, multiplier } = chooseDealer(roster);
  const eligible = candidates.filter((candidate) => {
    const others = roster.filter((player) => player !== candidate);
    const reserve = others.reduce((sum, { bet }) => sum + bet * multiplier * 1.5, 0);
    return (candidate.isHost || getPointsBalance(candidate.nickname) >= reserve)
      && others.every(({ nickname, bet, isHost }) => isHost || getPointsBalance(nickname) >= bet * multiplier);
  });
  if (!eligible.length) return cancel('积分不足以覆盖倍率后的下注或庄家赔付，本轮已取消');
  const dealer = eligible[randomInt(eligible.length)];
  round.dealerId = dealer.id;
  round.multiplier = multiplier;
  round.players = roster.map((entry) => {
    const stake = entry === dealer ? 0 : entry.bet * multiplier;
    const deposit = entry === dealer
      ? roster.reduce((sum, player) => sum + (player === dealer ? 0 : player.bet * multiplier * 1.5), 0)
      : stake;
    return { ...entry, stake, deposit, cards: [], done: false };
  });
  const deposits = round.players.filter(player => !player.isHost).map(({ nickname, deposit }) => ({ nickname, points: deposit }));
  if (!holdGameEntryFees(round.id, deposits)) return cancel('积分锁定失败，本轮已取消');
  round.deck = dealDeck();
  for (let i = 0; i < 2; i += 1) {
    for (const player of round.players) player.cards.push(round.deck.pop());
  }
  const dealerHand = round.players.find(({ id }) => id === dealer.id);
  if (natural(dealerHand.cards)) return settle(round, publish);
  for (const player of round.players) player.done = player !== dealerHand && natural(player.cards);
  if (round.players.every((player) => player === dealerHand || player.done)) startDealer(round, publish);
  else startTurns(round, 'players', publish);
}

export function submitBid(game, person, { id, bet, bid }, isHost, online, publish) {
  let round = game.table;
  if ((round?.id ?? null) !== id) return '牌桌已更新，请重新确认';
  if (round && !['bidding', 'finished', 'cancelled'].includes(round.phase)) return '本轮正在进行';
  if (round?.phase === 'bidding' && Date.now() >= round.deadline) return '本轮报名已结束';
  const { minBet, maxBet, maxBid, biddingSeconds } = TABLE_RULES;
  if (!Number.isInteger(bet) || bet < minBet || bet > maxBet || bet % 2) return '请填写 2–100 的偶数积分';
  if (!Number.isInteger(bid) || bid < 0 || bid > maxBid) return '请选择有效叫庄倍率';
  if (!isHost && getPointsBalance(person.nickname) < bet) return '积分不足';
  if (round?.phase !== 'bidding') {
    round = { id: randomUUID(), phase: 'bidding', entries: new Map() };
    game.table = round;
  }
  const nickname = person.nickname;
  const account = nickname.trim().toLowerCase();
  if ([...round.entries.values()].some((entry) => entry.id !== person.id && entry.account === account)) {
    return '该积分账户已在本桌报名';
  }
  round.entries.set(person.id, { id: person.id, nickname, account, bet, bid, isHost });
  if (round.entries.size >= 2 && !round.timer) {
    schedule(round, biddingSeconds, () => {
      dealRound(round, online, publish);
      publish();
    });
  }
}

export function withdrawBid(game, id) {
  const round = game.table;
  if (round?.phase !== 'bidding') return;
  round.entries.delete(id);
  if (round.entries.size < 2) {
    clearTimeout(round.timer);
    round.timer = undefined;
    round.deadline = undefined;
  }
}

export function tableIsPlaying(round) {
  return ['players', 'dealer', 'settling'].includes(round?.phase);
}

export function tableAction(round, personId, { id, action, cardCount }, publish) {
  if (!round || round.id !== id || !['players', 'dealer'].includes(round.phase)
    || Date.now() >= round.deadline) return '当前操作已过期';
  const player = round.players.find((entry) => entry.id === personId);
  const isDealer = personId === round.dealerId;
  if (!player || player.done || (round.phase === 'dealer') !== isDealer
    || player.cards.length !== cardCount) return '当前无法操作这手牌';
  if (action !== 'hit' && action !== 'stand') return '未知操作';
  if (action === 'stand' && isDealer && handTotal(player.cards) < 17) return '庄家不足 17 点必须要牌';
  if (action === 'hit') player.cards.push(round.deck.pop());
  player.done = action === 'stand' || handTotal(player.cards) >= 21 || (!isDealer && isFiveCardCharlie(player.cards));
  if (isDealer && player.done) settle(round, publish);
  if (!isDealer && round.players.every((entry) => entry.id === round.dealerId || entry.done)) {
    startDealer(round, publish);
  }
}

export function tableView(round, viewerId) {
  if (!round) return null;
  const reveal = round.phase === 'finished' || round.phase === 'settling';
  return {
    id: round.id, phase: round.phase, dealerId: round.dealerId, multiplier: round.multiplier,
    message: round.message,
    remainingMs: round.deadline === undefined ? null : Math.max(0, round.deadline - Date.now()),
    entries: [...round.entries.values()].map(({ id, nickname, bet, bid }) => ({ id, nickname, bet, bid })),
    players: (round.players ?? []).map(({ id, nickname, cards, stake, deposit, done, net }) => {
      const visible = reveal || id === viewerId;
      const shown = visible ? cards : cards.map((card, index) => id === round.dealerId && index === 0 ? card : null);
      return { id, nickname, cards: shown, total: handTotal(shown.filter(Boolean)), stake, deposit, done,
        charlie: (reveal || id === viewerId) && id !== round.dealerId && isFiveCardCharlie(cards),
        net: round.phase === 'finished' ? net : undefined };
    }),
  };
}
