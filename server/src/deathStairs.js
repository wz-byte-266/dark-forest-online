import { randomInt, randomUUID } from 'node:crypto';
import { awardGamePoints, getPointsBalance, holdGameEntryFees } from './statsService.js';

export const STAIRS_RULES = { minLayers: 4, maxLayers: 30, maxFee: 10000, defaultRequiredLayers: 3, turnSeconds: 60 };
const SAVE_ERROR = '保存积分失败，请重试';
const CARDS = {
  shield: { name: '免死', description: '本轮踩到未引爆的雷时，仍可通过这一层。' },
  peek: { name: '透视', description: '仅你可以看到当前层的地雷位置。' },
  swap: { name: '换位', description: '与本轮尚未行动的指定玩家交换顺序，由对方立即行动。' },
  repair: { name: '免修', description: '免除本轮通过已炸毁层时的修理费用。' },
};

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

function multiplierTenths(depth) {
  return 10 + (depth ? 1 + depth * (depth - 1) / 2 : 0);
}

function payout(match, depth) {
  return Math.floor(match.fee * multiplierTenths(depth) / 10);
}

function beginRound(match, publish) {
  match.round++;
  match.order = shuffle(match.players.filter(({ status }) => status === 'playing'));
  for (const player of match.order) {
    match.hands.get(player.id).used = null;
  }
  beginTurn(match, 0, publish);
}

function beginTurn(match, index, publish) {
  clearTimeout(match.timer);
  match.index = index;
  match.actionId = randomUUID();
  match.deadline = Date.now() + STAIRS_RULES.turnSeconds * 1000;
  function expire() {
    const player = match.order[index];
    const error = completeAction(match, player, { status: 'timeout' }, publish);
    if (error) match.timer = setTimeout(expire, 5000).unref();
    publish();
  }
  match.timer = setTimeout(expire, STAIRS_RULES.turnSeconds * 1000).unref();
}

export function startStairs(game, roster, hostId, { fee, layers, requiredLayers = STAIRS_RULES.defaultRequiredLayers }, publish) {
  const { minLayers, maxLayers, maxFee } = STAIRS_RULES;
  if (!Number.isInteger(fee) || fee < 1 || fee > maxFee) return `入场积分须为 1–${maxFee} 的整数`;
  if (!Number.isInteger(layers) || layers < minLayers || layers > maxLayers) {
    return `阶梯数量须为 ${minLayers}–${maxLayers} 层`;
  }
  if (!Number.isInteger(requiredLayers) || requiredLayers < 1 || requiredLayers > layers) {
    return `禁止提前兑现的层数须为 1–${layers} 层`;
  }
  const players = roster.map(({ id, nickname }) => ({ id, nickname, depth: 0, status: 'playing' }));
  if (new Set(players.map(({ nickname }) => nickname.trim().toLowerCase())).size !== players.length) {
    return '参赛玩家须使用不同昵称';
  }
  const short = players.filter(({ id, nickname }) => id !== hostId && getPointsBalance(nickname) < fee);
  if (short.length) return `入场积分不足：${short.map(({ nickname }) => nickname).join('、')}`;
  const id = randomUUID();
  const deposits = players.filter(({ id }) => id !== hostId)
    .map(({ nickname }) => ({ nickname, points: fee, entry: true }));
  if (!holdGameEntryFees(id, deposits)) return SAVE_ERROR;
  const match = {
    id, hostId, fee, requiredLayers, players, deposits, pool: fee * players.length, result: null,
    round: 0,
    hands: new Map(players.map(({ id }) => [
      id, { cards: shuffle(Object.keys(CARDS)).slice(0, 3), used: null },
    ])),
    steps: Array.from({ length: layers }, () => ({ bomb: randomInt(2), revealed: false })),
  };
  game.stairs = match;
  beginRound(match, publish);
}

function completeAction(match, player, change, publish) {
  const { status = 'playing', depth = player.depth, repair = 0, shielded = false } = change;
  const winner = status === 'winner';
  const hasNext = match.players.some((other) => other === player ? status === 'playing' : other.status === 'playing');
  const finished = winner || !hasNext;
  const pool = match.pool + repair;
  if (!Number.isSafeInteger(pool)) return '奖池积分超出有效范围';
  const dividend = winner ? Math.floor(pool / 2) : 0;
  const reward = winner || status === 'cashed' ? payout(match, depth) : 0;
  const awards = [];
  let deposits = match.deposits;
  if (status === 'cashed') {
    deposits = deposits.filter((deposit) => !deposit.entry || deposit.nickname !== player.nickname);
  }
  if (player.id !== match.hostId && repair) {
    awards.push({ nickname: player.nickname, points: -repair, earned: false });
    deposits = [...deposits, { nickname: player.nickname, points: repair }];
  }
  if (reward && player.id !== match.hostId) awards.push({ nickname: player.nickname, points: reward + dividend });
  if (awards.length || finished) {
    const saved = awardGamePoints(awards, {
      bombId: match.id,
      ...(finished ? {} : { entryFees: deposits }),
    });
    if (!saved) return SAVE_ERROR;
  }

  match.deposits = deposits;
  match.pool = pool;
  Object.assign(player, { depth, status, reward });
  if (status === 'bomb' || shielded) match.steps[shielded ? depth - 1 : depth].revealed = true;
  match.last = { nickname: player.nickname, status, depth, repair, reward, shielded };
  if (finished) {
    clearTimeout(match.timer);
    match.result = { winner: winner ? player.nickname : null, reward: winner ? reward : 0, dividend, system: pool - dividend };
    for (const other of match.players) {
      if (other.status === 'playing') other.status = 'finished';
    }
    return;
  }
  if (match.index + 1 < match.order.length) beginTurn(match, match.index + 1, publish);
  else beginRound(match, publish);
}

function useCard(match, player, card, targetId, publish) {
  const hand = match.hands.get(player.id);
  if (hand.used || !hand.cards.includes(card)) return '本轮无法使用这张牌';
  const step = match.steps[player.depth];
  if ((card === 'shield' || card === 'peek') && step.revealed) return '这一层的地雷已公开';
  if (card === 'repair' && !step.revealed) return '这一层无需修理';
  if (card === 'swap') {
    const target = match.order.findIndex(({ id }, index) => index > match.index && id === targetId);
    if (target === -1) return '请选择本轮尚未行动的其他玩家';
    [match.order[match.index], match.order[target]] = [match.order[target], match.order[match.index]];
    beginTurn(match, match.index, publish);
  }
  hand.cards.splice(hand.cards.indexOf(card), 1);
  hand.used = card;
}

export function playStairs(match, id, { actionId, action, side, card, targetId }, publish) {
  if (!match || match.result || actionId !== match.actionId || Date.now() >= match.deadline) return '当前行动已结束';
  const player = match.order[match.index];
  if (player.id !== id) return '还没轮到你';
  if (action === 'card') return useCard(match, player, card, targetId, publish);
  if (action === 'cash') {
    if (player.depth < match.requiredLayers) return `通过前 ${match.requiredLayers} 层后才能兑现`;
    return completeAction(match, player, { status: 'cashed' }, publish);
  }
  if (action !== 'step' || (side !== 0 && side !== 1)) return '请选择左砖或右砖';
  const step = match.steps[player.depth];
  const isHost = id === match.hostId;
  const used = match.hands.get(id).used;
  const onBomb = side === step.bomb;
  if (onBomb && step.revealed) return '这块砖已经炸毁';
  if (onBomb && used !== 'shield') {
    return completeAction(match, player, { status: 'bomb' }, publish);
  }
  const depth = player.depth + 1;
  const repair = step.revealed && used !== 'repair' ? depth : 0;
  if (!isHost && repair && getPointsBalance(player.nickname) < repair) return `通过这一层需要 ${repair} 修理积分`;
  return completeAction(match, player, {
    depth, repair, shielded: onBomb, status: depth === match.steps.length ? 'winner' : 'playing',
  }, publish);
}

export function stairsView(match, viewerId) {
  if (!match) return null;
  const player = match.players.find(({ id }) => id === viewerId);
  const hand = !match.result && player?.status === 'playing' ? match.hands.get(viewerId) : null;
  const turnId = match.result ? null : match.order[match.index].id;
  return {
    fee: match.fee,
    requiredLayers: match.requiredLayers,
    pool: match.pool,
    steps: match.steps.map(({ bomb, revealed }) => revealed ? bomb : null),
    layerMultipliers: match.steps.map((_, index) => multiplierTenths(index + 1) / 10),
    players: match.players,
    round: match.round,
    order: match.order.map(({ id }) => id),
    turnIndex: match.index,
    hand: hand ? hand.cards.map((id) => ({ id, ...CARDS[id] })) : [],
    usedCard: hand?.used ?? null,
    peekSide: hand?.used === 'peek' && turnId === viewerId ? match.steps[player.depth].bomb : null,
    turnId,
    actionId: match.actionId,
    remainingMs: match.result ? null : Math.max(0, match.deadline - Date.now()),
    multiplier: player ? multiplierTenths(player.depth) / 10 : 1,
    cashValue: player ? payout(match, player.depth) : 0,
    last: match.last,
    result: match.result,
  };
}
