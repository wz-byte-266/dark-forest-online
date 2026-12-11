import { randomUUID } from 'node:crypto';
import { adjustPlayerPoints, awardGamePoints } from './statsService.js';

const ZERO = { numerator: 0n, denominator: 1n };
const SAVE_ERROR = '保存积分失败，请重试';

function parseInteger(value) {
  if (Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === 'string' && value.length <= 101 && /^-?\d{1,100}$/.test(value)) return BigInt(value);
  return null;
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

function addScores(a, b) {
  const common = gcd(a.denominator, b.denominator);
  const numerator = a.numerator * (b.denominator / common) + b.numerator * (a.denominator / common);
  const denominator = (a.denominator / common) * b.denominator;
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function displayScore({ numerator, denominator }) {
  const precision = 1_000_000_000_000n;
  return Number(numerator * precision / denominator) / Number(precision);
}

export function addBombMessage(game, entry) {
  game.messages.push({ id: randomUUID(), ...entry });
  if (game.messages.length > 150) game.messages.shift();
}

function makeRound(players, setterIndex) {
  return {
    id: randomUUID(), setterId: players[setterIndex].id, phase: 'setup', secret: null, stake: 0,
    low: 1n, high: 100n, paid: new Set(), scores: new Map(), guessCount: 0,
    turnIndex: (setterIndex + 1) % players.length,
  };
}

export function startBomb(game, roster, hostId, variant) {
  if (variant !== 'casual' && variant !== 'stake') return '请选择数字炸弹模式';
  const players = [roster.find(({ id }) => id === hostId), ...roster.filter(({ id }) => id !== hostId)]
    .map(({ id, nickname }) => ({ id, nickname }));
  game.bomb = {
    id: randomUUID(),
    variant, players, hostId, index: 0, round: makeRound(players, 0),
    pool: 0, deposits: new Map(), scores: new Map(), results: null, lastHit: null,
  };
}

function nextGuesser(match, online) {
  const { round, players, variant } = match;
  for (let offset = 0; offset < players.length; offset += 1) {
    const index = (round.turnIndex + offset) % players.length;
    const { id } = players[index];
    if (id !== round.setterId && online.has(id) && (variant === 'casual' || round.paid.has(id))) {
      return { id, index };
    }
  }
  return null;
}

function collectScores(match, hitId) {
  const scores = new Map(match.scores);
  for (const [id, score] of match.round.scores) {
    if (id !== hitId) scores.set(id, addScores(scores.get(id) ?? ZERO, score));
  }
  return scores;
}

function settle(match, scores) {
  const total = [...scores.values()].reduce(addScores, ZERO);
  const hasContribution = total.numerator > 0n;
  const pool = BigInt(match.pool);
  const shares = match.players.map(({ id, nickname }) => {
    const score = scores.get(id) ?? ZERO;
    const numerator = pool * score.numerator * total.denominator;
    const denominator = score.denominator * (hasContribution ? total.numerator : 1n);
    return {
      id, nickname, contribution: displayScore(score),
      points: hasContribution ? Number(numerator / denominator) : (match.deposits.get(id) ?? 0),
      remainder: numerator % denominator, denominator,
    };
  });
  if (hasContribution) {
    const leftover = match.pool - shares.reduce((sum, share) => sum + share.points, 0);
    const ranked = [...shares].sort((a, b) => {
      const difference = a.remainder * b.denominator - b.remainder * a.denominator;
      return difference > 0n ? -1 : difference < 0n ? 1 : 0;
    });
    for (const share of ranked.slice(0, leftover)) share.points += 1;
  }
  const results = shares.map(({ remainder, denominator, ...share }) => share);
  if (!awardGamePoints(results.filter(({ id, points }) => id !== match.hostId && points > 0), {
    earned: hasContribution, bombId: match.pool ? match.id : undefined,
  })) return SAVE_ERROR;
  match.scores = scores;
  match.results = results;
  match.refunded = !hasContribution && match.deposits.size > 0;
}

export function endBomb(match) {
  if (match.variant === 'stake') return settle(match, collectScores(match));
  match.results = [];
}

export function playBomb(game, person, online, action, { roundId, number, low, high, stake, guessCount }) {
  const match = game.bomb;
  const { round, variant, players } = match;
  const { id, nickname } = person;
  if (match.results || roundId !== round.id) return '当前小回合已结束';
  if (!players.some((player) => player.id === id)) return '请等待下一大局';
  const isSetter = id === round.setterId;
  const isHost = id === match.hostId;

  if (action === 'set') {
    if (!isSetter || round.phase !== 'setup') return '当前无法设置数字';
    const min = low === undefined ? round.low : parseInteger(low);
    const max = high === undefined ? round.high : parseInteger(high);
    const secret = parseInteger(number);
    if (min === null || max === null || min >= max) return '请输入最多 100 位的整数，且最小值小于最大值';
    if (secret === null || secret < min || secret > max) return '炸弹数字必须是范围内的整数';
    if (variant === 'stake' && (!Number.isSafeInteger(stake) || stake < 1)) return '参与积分必须为正整数';
    round.low = min;
    round.high = max;
    round.secret = secret;
    round.stake = variant === 'stake' ? stake : 0;
    round.phase = variant === 'stake' ? 'enroll' : 'guess';
    return;
  }

  if (action === 'pay') {
    if (isSetter || round.phase !== 'enroll' || round.paid.has(id)) return '当前无法支付参与积分';
    const nextPool = match.pool + round.stake;
    if (!Number.isSafeInteger(nextPool)) return '积分池已达上限';
    if (!isHost) {
      const result = adjustPlayerPoints(nickname, -round.stake, { bombId: match.id });
      if (result.error) return result.error;
      match.deposits.set(id, (match.deposits.get(id) ?? 0) + round.stake);
    }
    match.pool = nextPool;
    round.paid.add(id);
    return;
  }

  if (action === 'launch') {
    if (!isSetter || round.phase !== 'enroll') return '本轮尚未开放报名';
    if (!nextGuesser(match, online)) return '至少需要一位在线玩家支付积分';
    round.phase = 'guess';
    return;
  }

  if (round.phase !== 'guess') return '本轮尚未开始猜数';
  if (guessCount !== round.guessCount) return '猜数范围已更新，请重试';
  const turn = nextGuesser(match, online);
  if (id !== turn?.id) return '还没轮到你猜数';
  const guess = parseInteger(number);
  if (guess === null || guess < round.low || guess > round.high) return '请输入当前范围内的整数';

  if (guess !== round.secret) {
    const before = round.high - round.low + 1n;
    const higher = guess < round.secret;
    if (higher) round.low = guess + 1n;
    else round.high = guess - 1n;
    if (variant === 'stake') {
      const removed = before - (round.high - round.low + 1n);
      round.scores.set(id, addScores(round.scores.get(id) ?? ZERO, { numerator: removed, denominator: before }));
    }
    round.guessCount += 1;
    addBombMessage(game, { kind: 'guess', nickname, number: String(guess), higher });
    round.turnIndex = (turn.index + 1) % players.length;
    return;
  }

  const finalRound = match.index === players.length - 1;
  if (variant === 'casual') {
    const awards = players.filter((player) => player.id !== match.hostId)
      .map((player) => ({ ...player, points: player.id === id ? 10 : 1 }));
    if (!awardGamePoints(awards)) return SAVE_ERROR;
    if (finalRound) match.results = [];
  } else {
    const scores = collectScores(match, id);
    if (finalRound) {
      const error = settle(match, scores);
      if (error) return error;
    } else match.scores = scores;
  }
  match.lastHit = { nickname, number: String(guess), roundNumber: match.index + 1 };
  addBombMessage(game, { kind: 'hit', ...match.lastHit });
  if (!finalRound) {
    match.index += 1;
    match.round = makeRound(players, match.index);
  }
}

export function bombView(match, viewerId, online) {
  if (!match) return null;
  const { round, players } = match;
  const turn = round.phase === 'guess' && !match.results ? nextGuesser(match, online) : null;
  return {
    variant: match.variant, pool: match.pool, roundNumber: match.index + 1,
    lastHit: match.lastHit, results: match.results, refunded: match.refunded,
    players: players.map(({ id, nickname }) => ({
      id, nickname, connected: online.has(id), paid: round.paid.has(id),
      contribution: displayScore(match.scores.get(id) ?? ZERO),
    })),
    round: {
      id: round.id, phase: round.phase, setterId: round.setterId, stake: round.stake,
      turnId: turn?.id, low: String(round.low), high: String(round.high), guessCount: round.guessCount,
      secret: round.setterId === viewerId && round.secret !== null ? String(round.secret) : null,
    },
  };
}
