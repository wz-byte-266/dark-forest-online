import { randomInt, randomUUID } from 'node:crypto';
import { awardGamePoints, getPointsBalance, holdGameEntryFees } from './statsService.js';

export const STAIRS_RULES = { minLayers: 4, maxLayers: 30, maxFee: 10000, defaultRequiredLayers: 3, turnSeconds: 60 };
const SAVE_ERROR = '保存积分失败，请重试';

function multiplierTenths(depth) {
  return 10 + (depth ? 1 + depth * (depth - 1) / 2 : 0);
}

function payout(match, depth) {
  return Math.floor(match.fee * multiplierTenths(depth) / 10);
}

function beginTurn(match, index, publish) {
  clearTimeout(match.timer);
  match.index = index;
  match.actionId = randomUUID();
  match.deadline = Date.now() + STAIRS_RULES.turnSeconds * 1000;
  function expire() {
    const player = match.players[index];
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
  for (let index = players.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [players[index], players[swap]] = [players[swap], players[index]];
  }
  const id = randomUUID();
  const deposits = players.filter(({ id }) => id !== hostId)
    .map(({ nickname }) => ({ nickname, points: fee, entry: true }));
  if (!holdGameEntryFees(id, deposits)) return SAVE_ERROR;
  const match = {
    id, hostId, fee, requiredLayers, players, deposits, pool: fee * players.length, result: null,
    steps: Array.from({ length: layers }, () => ({ bomb: randomInt(2), revealed: false })),
  };
  game.stairs = match;
  beginTurn(match, 0, publish);
}

function completeAction(match, player, change, publish) {
  const { status = 'playing', depth = player.depth, repair = 0 } = change;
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
  if (status === 'bomb') match.steps[depth].revealed = true;
  match.last = { nickname: player.nickname, status, depth, repair, reward };
  if (finished) {
    clearTimeout(match.timer);
    match.result = { winner: winner ? player.nickname : null, reward: winner ? reward : 0, dividend, system: pool - dividend };
    for (const other of match.players) {
      if (other.status === 'playing') other.status = 'finished';
    }
    return;
  }
  const next = match.players.findIndex((other, index) => index > match.index && other.status === 'playing');
  beginTurn(match, next === -1 ? match.players.findIndex((other) => other.status === 'playing') : next, publish);
}

export function playStairs(match, id, { actionId, action, side }, publish) {
  if (!match || match.result || actionId !== match.actionId || Date.now() >= match.deadline) return '当前行动已结束';
  const player = match.players[match.index];
  if (player.id !== id) return '还没轮到你';
  if (action === 'cash') {
    if (player.depth < match.requiredLayers) return `通过前 ${match.requiredLayers} 层后才能兑现`;
    return completeAction(match, player, { status: 'cashed' }, publish);
  }
  if (action !== 'step' || (side !== 0 && side !== 1)) return '请选择左砖或右砖';
  const step = match.steps[player.depth];
  const isHost = id === match.hostId;
  if (side === step.bomb) {
    if (step.revealed) return '这块砖已经炸毁';
    return completeAction(match, player, { status: 'bomb' }, publish);
  }
  const depth = player.depth + 1;
  const repair = step.revealed ? depth : 0;
  if (!isHost && repair && getPointsBalance(player.nickname) < repair) return `通过这一层需要 ${repair} 修理积分`;
  return completeAction(match, player, { depth, repair, status: depth === match.steps.length ? 'winner' : 'playing' }, publish);
}

export function stairsView(match, viewerId) {
  if (!match) return null;
  const player = match.players.find(({ id }) => id === viewerId);
  return {
    fee: match.fee,
    requiredLayers: match.requiredLayers,
    pool: match.pool,
    steps: match.steps.map(({ bomb, revealed }) => revealed ? bomb : null),
    layerMultipliers: match.steps.map((_, index) => multiplierTenths(index + 1) / 10),
    players: match.players,
    turnId: match.result ? null : match.players[match.index].id,
    actionId: match.actionId,
    remainingMs: match.result ? null : Math.max(0, match.deadline - Date.now()),
    multiplier: player ? multiplierTenths(player.depth) / 10 : 1,
    cashValue: player ? payout(match, player.depth) : 0,
    last: match.last,
    result: match.result,
  };
}
