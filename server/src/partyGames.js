import { randomInt, randomUUID } from 'node:crypto';
import { adjustPlayerPoints, getPointsBalance } from './statsService.js';
import { loadPartyWords, savePartyWords } from './partyWordStore.js';
import { addBombMessage, bombView, endBomb, playBomb, startBomb } from './numberBomb.js';
import { ALARM_SEATS, DEFAULT_ALARM_FEE, MAX_ALARM_FEE, alarmPrize, alarmView, playAlarm, startAlarm } from './alarmCards.js';
import { STAIRS_RULES, playStairs, stairsView, startStairs } from './deathStairs.js';
import { BLACKJACK_RULES, blackjackView, playBlackjack, startBlackjack } from './blackjack.js';
import { TABLE_RULES, submitBid, withdrawBid, tableAction, tableIsPlaying, tableView } from './blackjackTable.js';
import { EMOJIS } from '../../client/src/data/emojis.js';

const EMOJI_NAMES = new Set(EMOJIS.map(({ name }) => name));
const MODES = ['draw', 'say'];
const BOMB = 'bomb';
const ALARM = 'alarm';
const STAIRS = 'stairs';
const BLACKJACK = 'blackjack';
const BLACKJACK_TABLE = 'blackjackTable';
const DEFAULT_GROUPS = [
  { name: '动物与自然', words: ['向日葵', '企鹅', '大熊猫', '长颈鹿', '蜘蛛网', '仙人掌', '蒲公英', '瀑布', '章鱼', '雪人'] },
  { name: '交通与游乐', words: ['摩天轮', '自行车', '热气球', '消防车', '斑马线', '过山车', '潜水艇', '降落伞', '游乐园'] },
  { name: '日常用品', words: ['电风扇', '手电筒', '望远镜', '洗衣机', '保温杯', '日历', '弹簧', '吸尘器', '指南针'] },
  { name: '游戏与生活', words: ['机器人', '冰淇淋', '棉花糖', '乒乓球', '滑板', '稻草人', '万花筒', '不倒翁', '跳绳', '纸飞机', '鸡蛋', '七巧板'] },
];
const COLORS = ['#172033', '#dc2626', '#ea580c', '#16a34a', '#2563eb', '#9333ea'];
const DEFAULT_ROUND_SECONDS = 60;
const MAX_ROUND_SECONDS = 3600;
const RESULTS_MS = 3_000;
const LIMIT = 15;
const MAX_SEGMENTS = 12_000;
const MAX_CUSTOM_WORDS = 500;
const MAX_GROUPS = 30;

function groupWords(game) {
  const groups = new Map(DEFAULT_GROUPS.map(({ name, words }) => [name, new Set(words)]));
  for (const { name, words } of game.customGroups) {
    if (!groups.has(name)) groups.set(name, new Set());
    for (const word of words) groups.get(name).add(word);
  }
  return groups;
}

function wordBank(games) {
  return Object.fromEntries(MODES.map((mode) => {
    const custom = new Map(games[mode].customGroups.map(({ name, words }) => [name, words]));
    const builtIn = new Map(DEFAULT_GROUPS.map(({ name, words }) => [name, words]));
    return [mode, [...groupWords(games[mode]).keys()].map((name) => ({
      name,
      builtInWords: builtIn.get(name) ?? [],
      customWords: custom.get(name) ?? [],
    }))];
  }));
}

function canStart(game) {
  if (game.mode === BLACKJACK || game.mode === BLACKJACK_TABLE) return false;
  if (game.mode === STAIRS) return !game.stairs || Boolean(game.stairs.result);
  if (game.mode === ALARM) return !game.alarm || Boolean(game.alarm.result);
  if (game.mode === BOMB) return !game.bomb || Boolean(game.bomb.results);
  const round = game.round;
  return !round || (round.finished && !round.settling && !round.nextRoundAt && game.words.length === 0);
}

function canEnd(game) {
  if (game.mode === BOMB) return !canStart(game);
  return game.round && !game.endedByHost && (!game.round.finished || game.words.length > 0);
}

export function createPartyGames(io, findClient) {
  function games(room) {
    if (!room.partyGames) {
      const customGroups = loadPartyWords(room.roomId);
      room.partyGames = Object.fromEntries(MODES.map((mode) => [
        mode, { mode, ids: new Set(), words: [], customGroups: customGroups[mode], round: null, messages: [] },
      ]));
      room.partyGames[BOMB] = { mode: BOMB, ids: new Set(), words: [], round: null, bomb: null, messages: [] };
      room.partyGames[ALARM] = {
        mode: ALARM, ids: new Set(), ready: new Set(), words: [], alarm: null, messages: [], fee: DEFAULT_ALARM_FEE,
      };
      room.partyGames[STAIRS] = { mode: STAIRS, ids: new Set(), words: [], stairs: null, messages: [] };
      room.partyGames[BLACKJACK] = { mode: BLACKJACK, ids: new Set(), words: [], hands: new Map() };
      room.partyGames[BLACKJACK_TABLE] = { mode: BLACKJACK_TABLE, ids: new Set(), words: [], table: null };
    }
    return room.partyGames;
  }

  function members(room, game) {
    return [...game.ids].map((id) => [room.host, ...room.players, ...room.spectators]
      .find((person) => person?.id === id)).filter(Boolean);
  }

  function occupiesSeat(person, game) {
    const { bomb, round } = game;
    const hand = game.hands?.get(person.id);
    return person.connected || (game.alarm && !game.alarm.result && game.alarm.players.some(({ id }) => id === person.id))
      || (hand && hand.phase !== 'finished')
      || (tableIsPlaying(game.table) && game.table.players.some(({ id }) => id === person.id))
      || (game.stairs && !game.stairs.result && game.stairs.players.some(({ id }) => id === person.id))
      || (round && !round.finished && round.roster.includes(person.id))
      || (bomb && !bomb.results && bomb.players.some(({ id }) => id === person.id));
  }

  function onlineMembers(room, game) {
    return members(room, game).filter((member) => member.connected);
  }

  function send(room, person) {
    const all = games(room);
    const game = Object.values(all).find((entry) => entry.ids.has(person.id));
    const round = game?.round;
    io.to(person.socketId).emit('party_state', {
      roomId: room.roomId,
      mode: game?.mode ?? null,
      counts: Object.fromEntries(Object.values(all).map((entry) => [
        entry.mode, members(room, entry).filter((member) => occupiesSeat(member, entry)).length,
      ])),
      members: game ? members(room, game).filter((member) => occupiesSeat(member, game))
        .map(({ id, nickname, connected }) => ({ id, nickname, connected })) : [],
      balance: person === room.host ? '∞' : getPointsBalance(person.nickname),
      canStart: game ? canStart(game) : false,
      canEnd: Boolean(game && canEnd(game) && person === room.host),
      endedByHost: Boolean(game?.endedByHost),
      remainingWords: game?.words.length ?? 0,
      bomb: game?.mode === BOMB
        ? bombView(game.bomb, person.id, new Set(onlineMembers(room, game).map(({ id }) => id))) : null,
      ...(game?.mode === BOMB ? { bombMessages: game.messages } : {}),
      ...(game?.mode === BLACKJACK ? {
        blackjack: blackjackView(game.hands.get(person.id)),
        blackjackRules: BLACKJACK_RULES,
      } : {}),
      ...(game?.mode === BLACKJACK_TABLE ? {
        blackjackTable: tableView(game.table, person.id),
        blackjackTableRules: TABLE_RULES,
      } : {}),
      ...(game?.mode === STAIRS ? {
        stairs: stairsView(game.stairs, person.id),
        stairsRules: STAIRS_RULES,
        stairsMessages: game.messages,
      } : {}),
      ...(game?.mode === ALARM ? {
        alarm: alarmView(game.alarm, person.id),
        alarmRules: { fee: game.fee, prize: alarmPrize(game.fee), maxFee: MAX_ALARM_FEE },
        alarmReady: [...game.ready],
        alarmMessages: game.messages,
      } : {}),
      ...(game && MODES.includes(game.mode) ? { wordMessages: game.messages } : {}),
      round: round ? {
        id: round.id,
        presenterId: round.presenterId,
        presenterName: round.presenterName,
        guessers: round.roster.filter((id) => id !== round.presenterId),
        deadline: round.deadline,
        remainingMs: round.deadline === null ? null : Math.max(0, round.deadline - Date.now()),
        finished: round.finished,
        answerLength: round.answerLength,
        previousAnswer: round.previousAnswer,
        answer: round.finished || person.id === round.presenterId ? round.answer : null,
        clues: round.clues,
        winners: round.winners,
        presenterPoints: round.presenterPoints,
        settling: round.settling,
        nextRoundAt: round.nextRoundAt,
      } : null,
      ...(person === room.host ? {
        roundSeconds: game?.roundSeconds ?? DEFAULT_ROUND_SECONDS,
        wordGroups: Object.fromEntries(MODES.map((mode) => [
          mode, Array.from(groupWords(all[mode]), ([name, words]) => ({ name, count: words.size })),
        ])),
      } : {}),
    });
  }

  function publish(room) {
    for (const game of Object.values(games(room))) {
      if (game.mode === ALARM || game.mode === STAIRS) {
        for (const member of members(room, game)) {
          if (!occupiesSeat(member, game)) game.ids.delete(member.id);
        }
        continue;
      }
      if (game.mode === BOMB) {
        if (game.bomb?.results) {
          for (const member of members(room, game)) {
            if (!member.connected) game.ids.delete(member.id);
          }
        }
        continue;
      }
      if (game.words.length && game.round?.finished && !game.round.settling && !game.round.nextRoundAt) {
        startRound(room, game);
      }
    }
    for (const person of [room.host, ...room.players, ...room.spectators]) {
      if (person?.connected && person.socketId) send(room, person);
    }
  }

  function board(room, game, event, data) {
    for (const person of members(room, game)) {
      if (person.connected) io.to(person.socketId).emit(event, data);
    }
  }

  function publishMessage(room, game, message) {
    board(room, game, 'party_message_append', { roomId: room.roomId, mode: game.mode, message });
  }

  function appendChat(room, game, person, content) {
    const entry = { nickname: person.nickname, ...content };
    if (game.mode === BOMB) {
      addBombMessage(game, { kind: 'chat', ...entry });
    } else {
      game.messages.push({ id: randomUUID(), ...entry });
      if (game.messages.length > 150) game.messages.shift();
    }
    publishMessage(room, game, game.messages.at(-1));
  }

  function finish(room, game, round) {
    if (round.finished) return;
    round.finished = true;
    clearTimeout(round.timer);
    for (const member of members(room, game)) {
      if (!member.connected) game.ids.delete(member.id);
    }
    const correct = round.winners.length;
    round.presenterPoints = correct > 0 && correct < round.roster.length - 1 ? 1 : 0;
    function settle() {
      if (round.presenterPoints && round.presenterId !== room.host?.id) {
        const presenter = [room.host, ...room.players, ...room.spectators]
          .find((person) => person?.id === round.presenterId);
        const result = adjustPlayerPoints(presenter?.nickname ?? round.presenterName,
          round.presenterPoints, { earned: true });
        if (result.error) {
          round.settling = true;
          setTimeout(settle, 5000).unref();
          publish(room);
          return;
        }
      }
      round.settling = false;
      if (!game.endedByHost) {
        round.nextRoundAt = Date.now() + RESULTS_MS;
        round.nextRoundTimer = setTimeout(() => {
          round.nextRoundAt = null;
          publish(room);
        }, RESULTS_MS).unref();
      }
      publish(room);
    }
    settle();
  }

  function startRound(room, game, firstPresenter) {
    const previous = game.round;
    const online = members(room, game).filter((member) => member.connected);
    if (online.length < 2) return;
    const previousIndex = online.findIndex((member) => member.id === previous?.presenterId);
    const presenter = firstPresenter ?? online[(previousIndex + 1) % online.length];
    const answer = game.words.splice(randomInt(game.words.length), 1)[0];
    const round = {
      id: randomUUID(),
      presenterId: presenter.id,
      presenterName: presenter.nickname,
      roster: online.map((member) => member.id),
      answer,
      answerLength: [...answer].length,
      previousAnswer: previous?.finished ? previous.answer : null,
      deadline: null,
      finished: false,
      settling: false,
      presenterPoints: null,
      clues: [],
      winners: [],
      strokes: [],
      segmentCount: 0,
    };
    game.round = round;
  }

  function startCountdown(room, game, round) {
    if (round.deadline !== null) return false;
    const duration = game.roundSeconds * 1000;
    round.deadline = Date.now() + duration;
    round.timer = setTimeout(() => finish(room, game, round), duration).unref();
    return true;
  }

  function register(socket) {
    const handle = (action, { needsGame = true, live = false, broadcast = true } = {}) =>
      (payload, reply) => {
        const cb = typeof reply === 'function' ? reply : () => {};
        const context = findClient(socket);
        if (!context) return cb({ error: '请先加入房间' });
        const { room, person } = context;
        const all = games(room);
        const game = Object.values(all).find((entry) => entry.ids.has(person.id));
        if (needsGame && !game) return cb({ error: '请先选择小游戏' });
        const round = game?.round;
        if (live && (!round || round.id !== payload?.roundId || round.finished
          || (round.deadline !== null && Date.now() >= round.deadline))) {
          return cb({ error: '当前轮次已结束' });
        }
        const result = action(room, game, person, payload ?? {});
        if (typeof result === 'string') return cb({ error: result });
        if (broadcast) publish(room);
        cb({ ok: true, ...result });
      };

    socket.on('party_select', handle((room, current, person, { mode }) => {
      if (mode !== null && ![BOMB, ALARM, STAIRS, BLACKJACK, BLACKJACK_TABLE, ...MODES].includes(mode)) return '未知游戏';
      const next = mode === null ? null : games(room)[mode];
      if (current === next) return;
      const hand = current?.hands?.get(person.id);
      if (hand && hand.phase !== 'finished') return '请等待 21 点牌局结算后再离开';
      if (tableIsPlaying(current?.table) && current.table.players.some(({ id }) => id === person.id)) {
        return '请等待叫庄桌结算后再离开';
      }
      if (current?.mode === ALARM && !canStart(current)) return '请等待警报牌桌结算后再离开';
      if (next?.mode === ALARM && !canStart(next)) return '请等待警报牌桌结算后再入场';
      if (current?.mode === STAIRS && !canStart(current)) return '请等待死亡阶梯结算后再离开';
      if (next?.mode === STAIRS && !canStart(next)) return '请等待死亡阶梯结算后再入场';
      if (current?.mode === BOMB && !canStart(current) && current.bomb.players.some(({ id }) => id === person.id)) {
        return '请等待数字炸弹大局结束后再切换游戏';
      }
      const limit = mode === ALARM ? ALARM_SEATS : mode === BLACKJACK_TABLE ? TABLE_RULES.seats : LIMIT;
      if (next && members(room, next).filter((member) => occupiesSeat(member, next)).length >= limit) {
        return `该游戏已满 ${limit} 人`;
      }
      current?.ready?.delete(person.id);
      current?.hands?.delete(person.id);
      if (current?.mode === BLACKJACK_TABLE) withdrawBid(current, person.id);
      current?.ids.delete(person.id);
      next?.ids.add(person.id);
    }, { needsGame: false }));
    socket.on('party_blackjack_bet', handle((room, game, person, payload) => {
      if (game.mode !== BLACKJACK) return '请先进入 21 点';
      return startBlackjack(game, person, person === room.host, payload, () => publish(room));
    }));
    socket.on('party_blackjack_action', handle((room, game, person, payload) => {
      if (game.mode !== BLACKJACK) return '请先进入 21 点';
      return playBlackjack(game.hands.get(person.id), payload, () => publish(room));
    }));
    socket.on('party_blackjack_table_bid', handle((room, game, person, payload) => {
      if (game.mode !== BLACKJACK_TABLE) return '请先进入 21 点叫庄桌';
      if (person === room.host) return '主持人可观战，坐庄与下注需使用玩家积分账户';
      if (payload.withdraw === true) {
        if (game.table?.phase !== 'bidding' || game.table.id !== payload.id) return '报名已结束';
        withdrawBid(game, person.id);
        return;
      }
      return submitBid(game, person, payload, () => onlineMembers(room, game), () => publish(room));
    }));
    socket.on('party_blackjack_table_action', handle((room, game, person, payload) => {
      if (game.mode !== BLACKJACK_TABLE) return '请先进入 21 点叫庄桌';
      return tableAction(game.table, person.id, payload, () => publish(room));
    }));
    socket.on('party_start', handle((room, game, person, { groups, variant, roundSeconds = DEFAULT_ROUND_SECONDS, fee, layers, requiredLayers }) => {
      if (game.mode === BLACKJACK || game.mode === BLACKJACK_TABLE) return '请在牌桌上报名或下注';
      if (game.mode === ALARM) return '四人确认入场后自动开桌';
      if (person !== room.host) return '仅主持人可开始游戏';
      if (!canStart(game)) return '当前游戏还在进行中';
      const online = onlineMembers(room, game);
      if (online.length < 2) return '至少需要 2 人进入游戏';
      if (game.mode === STAIRS) return startStairs(game, online, person.id, { fee, layers, requiredLayers }, () => publish(room));
      if (game.mode === BOMB) {
        const error = startBomb(game, online, person.id, variant);
        if (error) return error;
        game.endedByHost = false;
        return;
      }
      if (!Number.isInteger(roundSeconds) || roundSeconds < 1 || roundSeconds > MAX_ROUND_SECONDS) {
        return '每轮时长须为 1–3600 秒的整数';
      }
      if (!Array.isArray(groups) || !groups.length || groups.length > MAX_GROUPS) return '请选择至少一组题目';
      const available = groupWords(game);
      const words = new Set();
      for (const name of new Set(groups)) {
        const group = available.get(name);
        if (!group) return '所选题组不存在';
        for (const word of group) words.add(word);
      }
      if (!words.size) return '所选题组没有可用的题目';
      game.endedByHost = false;
      game.roundSeconds = roundSeconds;
      game.words = [...words];
      startRound(room, game, person);
    }));
    socket.on('party_end', handle((room, game, person) => {
      if (game.mode === ALARM) return '警报牌桌按对局结果自动结算';
      if (person !== room.host) return '仅主持人可结束游戏';
      if (!canEnd(game)) return '当前没有进行中的游戏';
      if (game.mode === BOMB) {
        const error = endBomb(game.bomb);
        if (error) return error;
        game.endedByHost = true;
        publish(room);
        return;
      }
      game.endedByHost = true;
      game.words = [];
      const round = game.round;
      clearTimeout(round.nextRoundTimer);
      round.nextRoundAt = null;
      if (round.finished) publish(room);
      else finish(room, game, round);
    }, { broadcast: false }));
    socket.on('party_alarm_set_fee', handle((room, game, person, { fee }) => {
      if (game.mode !== ALARM || !canStart(game)) return '当前无法设置入场积分';
      if (person !== room.host) return '仅主持人可设置入场积分';
      if (!Number.isInteger(fee) || fee < 1 || fee > MAX_ALARM_FEE) {
        return `入场积分须为 1–${MAX_ALARM_FEE} 的整数`;
      }
      if (game.fee === fee) return;
      game.fee = fee;
      game.ready.clear();
    }));
    socket.on('party_alarm_ready', handle((room, game, person, { ready, fee }) => {
      if (game.mode !== ALARM || !canStart(game)) return '当前无法确认入场';
      if (ready !== true) {
        game.ready.delete(person.id);
        return;
      }
      if (fee !== game.fee) return '入场积分已变更，请重新确认';
      if (person !== room.host && getPointsBalance(person.nickname) < fee) return '入场积分不足';
      game.ready.add(person.id);
      const roster = onlineMembers(room, game);
      if (roster.length !== ALARM_SEATS || !roster.every(({ id }) => game.ready.has(id))) return;
      const names = new Set(roster.map(({ nickname }) => nickname.trim().toLowerCase()));
      const insufficient = roster.filter((member) => member !== room.host && getPointsBalance(member.nickname) < fee);
      for (const { id } of insufficient) game.ready.delete(id);
      const error = names.size !== ALARM_SEATS ? '参赛玩家须使用不同昵称'
        : insufficient.length ? '有玩家入场积分不足'
          : startAlarm(game, roster, room.host?.id, () => publish(room));
      if (error) {
        game.ready.delete(person.id);
        publish(room);
        return error;
      }
      game.ready.clear();
    }));
    socket.on('party_alarm_action', handle((room, game, person, payload) => {
      if (game.mode !== ALARM) return '请先进入警报牌桌';
      return playAlarm(game.alarm, person.id, payload, () => publish(room));
    }));
    socket.on('party_alarm_chat', handle((room, game, person, { text }) => {
      if (game.mode !== ALARM) return '请先进入警报牌桌';
      if (typeof text !== 'string' || !text.trim()) return '请输入聊天内容';
      if (text.length > 300) return '发言最多 300 个字符';
      appendChat(room, game, person, { text: text.trim() });
    }, { broadcast: false }));
    socket.on('party_emoji_chat', handle((room, game, person, { mode, emojiName }) => {
      if (mode !== game.mode) return '请先进入对应的小游戏';
      if (!EMOJI_NAMES.has(emojiName)) return '未知表情包';
      appendChat(room, game, person, { emojiName });
    }, { broadcast: false }));
    socket.on('party_stairs_action', handle((room, game, person, payload) => {
      if (game.mode !== STAIRS) return '请先进入死亡阶梯';
      return playStairs(game.stairs, person.id, payload, () => publish(room));
    }));
    socket.on('party_stairs_chat', handle((room, game, person, { text }) => {
      if (game.mode !== STAIRS) return '请先进入死亡阶梯';
      if (typeof text !== 'string' || !text.trim()) return '请输入聊天内容';
      if (text.length > 300) return '发言最多 300 个字符';
      appendChat(room, game, person, { text: text.trim() });
    }, { broadcast: false }));
    socket.on('party_finish_draw_round', handle((room, game, person) => {
      const round = game.round;
      if (game.mode !== 'draw' || round.presenterId !== person.id) return '仅画手可结束本轮';
      if (round.deadline === null) return '请先落笔再结束本轮';
      finish(room, game, round);
    }, { live: true, broadcast: false }));
    for (const action of ['set', 'pay', 'launch', 'guess']) {
      socket.on(`party_bomb_${action}`, handle((room, game, person, payload) => {
        if (game.mode !== BOMB || !game.bomb) return '请先开始数字炸弹';
        return playBomb(game, person, new Set(onlineMembers(room, game).map(({ id }) => id)), action, payload);
      }));
    }
    socket.on('party_bomb_chat', handle((room, game, person, { text }) => {
      if (game.mode !== BOMB) return '请先进入数字炸弹';
      if (typeof text !== 'string' || !text.trim()) return '请输入聊天内容';
      if (text.length > 300) return '发言最多 300 个字符';
      appendChat(room, game, person, { text: text.trim() });
    }, { broadcast: false }));
    socket.on('party_get_word_bank', handle((room, _game, person) => {
      if (person !== room.host) return '仅主持人可管理题库';
      return { groups: wordBank(games(room)) };
    }, { needsGame: false, broadcast: false }));

    socket.on('party_update_word_group', handle((room, _game, person, { mode, originalName, name, text, remove, previousWords }) => {
      if (person !== room.host) return '仅主持人可管理题库';
      if (!MODES.includes(mode)) return '请选择小游戏';
      const all = games(room);
      const game = all[mode];
      const groups = groupWords(game);
      const current = game.customGroups.find((item) => item.name === originalName);
      const builtIn = DEFAULT_GROUPS.find((item) => item.name === originalName);
      if (originalName !== null && !current && !builtIn) return '该题组已变更，请重新打开题库';
      if (originalName !== null && JSON.stringify(previousWords) !== JSON.stringify(current?.words ?? [])) {
        return '该题组已变更，请重新打开题库';
      }
      let customGroups = game.customGroups.filter((item) => item.name !== originalName);
      if (remove === true) {
        if (!current) return '没有可以删除的自定义题目';
      } else {
        name = typeof name === 'string' ? name.trim() : '';
        if (!name || [...name].length > 24 || /[\r\n]/.test(name)) return '请输入 1–24 个字的题组名称';
        if (builtIn && name !== originalName) return '内置题组名称不可更改';
        if (name !== originalName && groups.has(name)) return '此题组名称已存在';
        if (typeof text !== 'string' || text.length > MAX_CUSTOM_WORDS * 65) return '题目输入过长';
        const builtInWords = new Set(builtIn?.words ?? []);
        const words = [...new Set(text.split(/[\r\n]+/).map((word) => word.trim()).filter(Boolean))]
          .filter((word) => !builtInWords.has(word));
        if (!words.length) return '请输入至少一道自定义题目';
        if (words.some((word) => [...word].length > 32)) return '每道题最多 32 个字';
        customGroups.push({ name, words });
      }
      const groupCount = new Set([...DEFAULT_GROUPS, ...customGroups].map((item) => item.name)).size;
      if (groupCount > MAX_GROUPS) return '每个游戏最多可有 30 组题目';
      if (customGroups.reduce((count, item) => count + item.words.length, 0) > MAX_CUSTOM_WORDS) {
        return '每个游戏最多可添加 500 道自定义题';
      }
      const updated = Object.fromEntries(MODES.map((id) => [id, id === mode ? customGroups : all[id].customGroups]));
      if (!savePartyWords(room.roomId, updated)) return '保存题库失败，请重试';
      game.customGroups = customGroups;
      return { groups: wordBank(all) };
    }, { needsGame: false }));
    socket.on('party_refresh', handle((room, _game, person) => send(room, person),
      { needsGame: false, broadcast: false }));
    socket.on('party_board', handle((_room, game, _person, { roundId }) => {
      if (game.mode !== 'draw' || game.round?.id !== roundId) return;
      socket.emit('party_board_reset', { roundId, strokes: game.round.strokes });
    }, { broadcast: false }));
    socket.on('party_word_chat', handle((room, game, person, { mode, text }) => {
      if (game.mode !== mode || !MODES.includes(mode)) return '请先进入对应的猜词游戏';
      if (typeof text !== 'string' || !text.trim()) return '请输入聊天内容';
      if (text.length > 300) return '发言最多 300 个字符';
      const round = game.round;
      const clean = text.trim();
      const message = round && !round.finished
        ? clean.replaceAll(round.answer, '*'.repeat(round.answerLength))
        : clean;
      appendChat(room, game, person, { text: message });
    }, { broadcast: false }));
    socket.on('party_message', handle((room, game, person, { text }) => {
      const round = game.round;
      if (!round.roster.includes(person.id)) return '请等待下一轮';
      if (typeof text === 'string' && text.length > 300) return '发言最多 300 个字符';
      const clean = typeof text === 'string' ? text.trim() : '';
      if (!clean) return '请输入内容';
      const masked = clean.replaceAll(round.answer, '*'.repeat([...round.answer].length));
      const message = { id: randomUUID(), nickname: person.nickname, text: masked };
      if (person.id === round.presenterId) {
        if (game.mode !== 'say') return '本轮请用画板出题';
        if (round.clues.length >= 100) return '本轮提示已达上限';
        round.clues.push(message);
        startCountdown(room, game, round);
        publish(room);
        return;
      }
      if (round.deadline === null) return '请等待出题者开始后再猜词';
      if (clean === round.answer && !round.winners.some((winner) => winner.id === person.id)) {
        const points = 1;
        if (person !== room.host) {
          const result = adjustPlayerPoints(person.nickname, points, { earned: true });
          if (result.error) return result.error;
        }
        round.winners.push({ id: person.id, nickname: person.nickname, points });
        message.points = points;
      }
      game.messages.push(message);
      if (game.messages.length > 150) game.messages.shift();
      if (round.winners.length === round.roster.length - 1) finish(room, game, round);
      else if (message.points) publish(room);
      else publishMessage(room, game, message);
    }, { live: true, broadcast: false }));
    socket.on('party_stroke', handle((room, game, person, { strokeId, color, from, to, segments, batchId }) => {
      const round = game.round;
      if (game.mode !== 'draw' || round.presenterId !== person.id) return '仅画手可绘画';
      const point = (value) => Array.isArray(value) && value.length === 2
        && value.every((coordinate) => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1);
      const lines = segments === undefined ? [[from, to]] : segments;
      if (typeof strokeId !== 'string' || strokeId.length > 40 || !strokeId.length
        || !(color === 'eraser' || COLORS.includes(color))
        || !Array.isArray(lines) || !lines.length || lines.length > 64
        || !lines.every((line) => Array.isArray(line) && line.length === 2 && line.every(point))
        || (segments !== undefined && (typeof batchId !== 'string' || batchId.length > 64))) return '画笔数据无效';
      if (round.segmentCount + lines.length > MAX_SEGMENTS) return '画板已满，请撤回部分笔画';
      if (round.deadline === null && color === 'eraser') return;
      let stroke = round.strokes.at(-1);
      if (stroke?.id !== strokeId) {
        stroke = { id: strokeId, color, segments: [] };
        round.strokes.push(stroke);
      }
      stroke.segments.push(...lines);
      round.segmentCount += lines.length;
      if (startCountdown(room, game, round)) publish(room);
      board(room, game, 'party_board_segment', {
        roundId: round.id, color: stroke.color,
        ...(segments === undefined ? { from, to } : { segments: lines, batchId }),
      });
    }, { live: true, broadcast: false }));
    socket.on('party_undo', handle((room, game, person) => {
      const round = game.round;
      if (game.mode !== 'draw' || round.presenterId !== person.id) return '仅画手可撤回';
      const removed = round.strokes.pop();
      if (!removed) return;
      round.segmentCount -= removed.segments.length;
      board(room, game, 'party_board_reset', { roundId: round.id, strokes: round.strokes });
    }, { live: true, broadcast: false }));
    socket.on('party_clear_board', handle((room, game, person) => {
      const round = game.round;
      if (game.mode !== 'draw' || round.presenterId !== person.id) return '仅画手可清空画布';
      round.strokes = [];
      round.segmentCount = 0;
      board(room, game, 'party_board_reset', { roundId: round.id, strokes: round.strokes });
    }, { live: true, broadcast: false }));
  }

  function disconnect(room, person) {
    if (person) {
      for (const game of Object.values(games(room))) {
        game.ready?.delete(person.id);
        if (game.mode === BLACKJACK || game.mode === BLACKJACK_TABLE) continue;
        if (!occupiesSeat(person, game)) game.ids.delete(person.id);
      }
    }
    publish(room);
  }

  function syncBoard(room, person) {
    const game = games(room).draw;
    if (game.ids.has(person.id) && game.round) {
      io.to(person.socketId).emit('party_board_reset', {
        roundId: game.round.id,
        strokes: game.round.strokes,
      });
    }
  }

  return { register, publish, disconnect, syncBoard };
}
