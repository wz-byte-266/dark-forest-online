import { randomInt, randomUUID } from 'node:crypto';
import { awardGamePoints, holdGameEntryFees } from './statsService.js';

export const ALARM_SEATS = 4;
export const DEFAULT_ALARM_FEE = 50;
export const MAX_ALARM_FEE = 10_000;
export const alarmPrize = (fee) => Math.floor(fee * 12 / 5);
const TURN_MS = 45_000;
const SYMBOLS = ['星', '月', '日'];
const SAVE_ERROR = '保存积分失败，请重试';

function nextPlayer(match, index) {
  do {
    index = (index + 1) % match.players.length;
  } while (match.players[index].out);
  return index;
}

function deal(match, turn) {
  const deck = [...SYMBOLS.flatMap((symbol) => Array(6).fill(symbol)), '万能', '万能'];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  for (const player of match.players) player.hand = player.out ? [] : deck.splice(0, 5);
  match.target = SYMBOLS[randomInt(SYMBOLS.length)];
  match.turn = turn;
  match.lastPlay = null;
}

function settle(match, publish) {
  const winner = match.players.find((player) => !player.out);
  match.settling = true;
  const points = winner.id === match.hostId ? 0 : match.prize;
  const awards = points ? [{ nickname: winner.nickname, points }] : [];
  if (!awardGamePoints(awards, {
    earned: false, bombId: match.id,
  })) {
    match.timer = setTimeout(() => {
      settle(match, publish);
      publish();
    }, 5_000).unref();
    return;
  }
  match.settling = false;
  match.result = { winner: winner.nickname, points };
}

function schedule(match, publish) {
  clearTimeout(match.timer);
  match.actionId = randomUUID();
  match.deadline = Date.now() + TURN_MS;
  match.timer = setTimeout(() => {
    const player = match.players[match.turn];
    player.out = true;
    match.reveal = { nickname: player.nickname, timeout: true, out: true };
    advance(match, publish);
    publish();
  }, TURN_MS).unref();
}

function advance(match, publish) {
  if (match.players.filter((player) => !player.out).length === 1) {
    clearTimeout(match.timer);
    settle(match, publish);
    return;
  }
  deal(match, nextPlayer(match, match.turn));
  schedule(match, publish);
}

export function startAlarm(game, roster, hostId, publish) {
  const match = {
    id: randomUUID(),
    hostId,
    fee: game.fee,
    prize: alarmPrize(game.fee),
    players: roster.map(({ id, nickname }) => ({ id, nickname, alarms: 0, out: false })),
  };
  deal(match, randomInt(ALARM_SEATS));
  const fees = match.players.filter(({ id }) => id !== hostId)
    .map(({ nickname }) => ({ nickname, points: match.fee }));
  if (!holdGameEntryFees(match.id, fees)) return SAVE_ERROR;
  game.alarm = match;
  schedule(match, publish);
}

export function playAlarm(match, id, { actionId, action, indices }, publish) {
  if (!match || match.result || match.settling || match.actionId !== actionId
    || Date.now() >= match.deadline) return '当前回合已结束';
  const player = match.players[match.turn];
  if (player.id !== id) return '还没轮到你';
  if (action === 'play') {
    if (match.lastPlay?.empty) return '上一位玩家已出完手牌，请查验';
    if (!Array.isArray(indices) || indices.length < 1 || indices.length > 3
      || new Set(indices).size !== indices.length
      || !indices.every((index) => Number.isInteger(index) && index >= 0 && index < player.hand.length)) {
      return '请选择 1 至 3 张手牌';
    }
    const cards = indices.map((index) => player.hand[index]);
    player.hand = player.hand.filter((_, index) => !indices.includes(index));
    match.lastPlay = { player, cards, empty: player.hand.length === 0 };
    match.turn = nextPlayer(match, match.turn);
    schedule(match, publish);
    return;
  }
  if (action !== 'challenge' || !match.lastPlay) return '当前没有可查验的出牌';
  const { player: seller, cards } = match.lastPlay;
  const honest = cards.every((card) => card === match.target || card === '万能');
  const penalized = honest ? player : seller;
  penalized.alarms += 1;
  penalized.out = randomInt(4) < penalized.alarms;
  match.reveal = { nickname: penalized.nickname, cards, target: match.target, honest, out: penalized.out };
  advance(match, publish);
}

export function alarmView(match, viewerId) {
  if (!match) return null;
  const { lastPlay, result, settling } = match;
  return {
    fee: match.fee,
    actionId: match.actionId,
    turnId: result || settling ? null : match.players[match.turn].id,
    remainingMs: Math.max(0, match.deadline - Date.now()),
    target: match.target, reveal: match.reveal, result, settling,
    lastPlay: lastPlay && { nickname: lastPlay.player.nickname, count: lastPlay.cards.length, empty: lastPlay.empty },
    hand: match.players.find(({ id }) => id === viewerId)?.hand ?? [],
    players: match.players.map(({ id, nickname, alarms, out, hand }) => ({
      id, nickname, alarms, out, count: hand.length,
    })),
  };
}
