import {
  GM_PASSWORD,
  STAR_METADATA,
  COSMIC_EVENTS,
  createFullDeck,
  shuffleArray,
} from './constants.js';
import { getShortestDistance, getStarsWithinRange } from './mapUtils.js';
import { getPointsBalance, getPublicProfileSkin, recordMatchResult } from './statsService.js';
import { loadMusicPlaylist, saveMusicPlaylist } from './musicPlaylistStore.js';

function createEmptyMatchStats() {
  return {
    eliminations: 0,
    buildingsBuilt: 0,
    dimensionalUsed: 0,
    coopPlayed: 0,
    disguisePlayed: 0,
    blackDomainActivated: 0,
  };
}

const rooms = new Map();
export function getRoomsForPlayer(nickname) {
  const key = nickname.trim().toLowerCase();
  return [...rooms.values()].filter((room) =>
    room.players.some((player) => player.nickname.trim().toLowerCase() === key)
  );
}

export const MAX_DISCARD_PER_TURN = 2;
export const INITIAL_ENERGY = 4;
export const INITIAL_HAND_SIZE = 5;
export const MAX_HAND_SIZE = 5;

function getOccupiedHandCount(player) {
  return (player?.hand || []).filter((c) => c.category !== 'basic').length;
}

export function getOrCreateRoom(roomId = 'default') {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, {
      roomId,
      status: 'waiting', // 'waiting' | 'playing' | 'ended'
      phase: 'action', // 'action' | 'broadcast_response' | 'broadcast_select' | 'deterrence_defender' | 'deterrence_attacker'
      host: null, // { id, sessionId, nickname, socketId, connected }
      players: [], // [{ id, sessionId, nickname, socketId, connected, starId, energy, hand, buildings, revealedBroadcasts, alive }]
      spectators: [], // [{ id, sessionId, nickname, socketId, connected }]
      deck: [],
      excludeRevivalCards: false,
      discardPile: [],
      destroyedStars: [], // 恒星被毁灭的星系 ID
      revivedStars: [], // 恒星复苏的星系 ID（造物上限为 2）
      clearedStars: [], // 降维打击彻底清除的星系 ID
      inTransitStrikes: [], // [{ id, attackerId, attackerName, cardName, levelValue, strikeType, targetStar, totalDistance, remainingRounds }]
      currentTurnIndex: 0,
      roundNumber: 1,
      turnActionMode: null, // null | 'swap' | 'play'
      cardsPlayedThisTurn: 0,
      discardsThisTurn: 0,
      pendingBroadcast: null,
      pendingDeterrence: null,
      pendingSwordholder: null,
      pendingAlliance: null,
      pendingAllianceAction: null,
      pendingPeace: null,
      blackDomainDemolishedThisTurn: false,
      currentEvent: null,
      nextRoundEventId: null,
      winnerInfo: null,
      matchId: null,
      statsRecorded: false,
      eliminationSeq: 0,
      gmPassword: GM_PASSWORD,
      requireApproval: true,
      pendingRequests: [], // [{ id, sessionId, nickname, role, socketId, requestedAt }]
      chatMessages: [], // [{ id, senderName, senderRole, text, type, timestamp }]
      _unsentChats: [],
      music: {
        ...loadMusicPlaylist(roomId),
        currentIndex: 0,
        isPlaying: false,
        position: 0,
        updatedAt: Date.now(),
      },
    });
  }
  return rooms.get(roomId);
}

export function addChatMessage(room, { senderName, senderRole, text = '', imageUrl = null, type = 'chat' }) {
  const msg = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    senderName,
    senderRole,
    text,
    imageUrl,
    type, // 'chat' | 'system' | 'alert'
    timestamp: Date.now(),
  };
  room.chatMessages.push(msg);
  if (room.chatMessages.length > 200) {
    room.chatMessages.shift();
  }
  if (!room._unsentChats) room._unsentChats = [];
  room._unsentChats.push(msg);
  if (room._unsentChats.length > 200) {
    room._unsentChats.shift();
  }
  return msg;
}

export function flushUnsentChats(room) {
  if (!room._unsentChats || room._unsentChats.length === 0) return [];
  const batch = room._unsentChats;
  room._unsentChats = [];
  return batch;
}

export function findClientBySocket(room, socketId) {
  if (room.host && room.host.socketId === socketId) {
    return { role: 'host', entity: room.host };
  }
  const p = room.players.find((x) => x.socketId === socketId);
  if (p) return { role: 'player', entity: p };
  const s = room.spectators.find((x) => x.socketId === socketId);
  if (s) return { role: 'spectator', entity: s };
  return null;
}

export function findClientBySession(room, sessionId) {
  if (!sessionId) return null;
  if (room.host && room.host.sessionId === sessionId) {
    return { role: 'host', entity: room.host };
  }
  const p = room.players.find((x) => x.sessionId === sessionId);
  if (p) return { role: 'player', entity: p };
  const s = room.spectators.find((x) => x.sessionId === sessionId);
  if (s) return { role: 'spectator', entity: s };
  return null;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-\u4e00-\u9fa5]{1,16}$/;

export function validateUserId(rawName) {
  if (typeof rawName !== 'string' || rawName.length === 0) {
    return { error: '请输入用户 ID（昵称）' };
  }
  if (/\s/.test(rawName)) {
    return { error: '用户 ID 不可包含空格或空白字符' };
  }
  if (rawName.length > 16) {
    return { error: '用户 ID 长度不能超过 16 个字符' };
  }
  if (!SAFE_ID_REGEX.test(rawName)) {
    return { error: '用户 ID 仅支持中文、字母、数字、下划线(_)和短横线(-)，禁止特殊/攻击字符' };
  }
  return { ok: true, id: rawName };
}

export function isUserIdTaken(
  room,
  candidateId,
  excludeSessionId = null,
  excludeEntityId = null,
  ignoreOffline = false
) {
  const lower = candidateId.toLowerCase();
  if (
    room.host &&
    room.host.sessionId !== excludeSessionId &&
    room.host.id !== excludeEntityId &&
    (!ignoreOffline || room.host.connected) &&
    room.host.nickname.toLowerCase() === lower
  ) {
    return true;
  }
  for (const p of room.players) {
    if (p.sessionId === excludeSessionId || p.id === excludeEntityId) continue;
    if (ignoreOffline && !p.connected) continue;
    if (p.nickname.toLowerCase() === lower) return true;
  }
  for (const s of room.spectators) {
    if (s.sessionId === excludeSessionId || s.id === excludeEntityId) continue;
    if (ignoreOffline && !s.connected) continue;
    if (s.nickname.toLowerCase() === lower) return true;
  }
  for (const r of room.pendingRequests) {
    if (r.sessionId === excludeSessionId || r.id === excludeEntityId) continue;
    if (r.nickname.toLowerCase() === lower) return true;
  }
  return false;
}

function findOfflineUserByNickname(room, nickname) {
  const lower = nickname.toLowerCase();
  const p = room.players.find((x) => !x.connected && x.nickname.toLowerCase() === lower);
  if (p) return { role: 'player', entity: p };
  const s = room.spectators.find((x) => !x.connected && x.nickname.toLowerCase() === lower);
  if (s) return { role: 'spectator', entity: s };
  return null;
}

export function joinRoom(room, { socketId, sessionId, nickname, role, password }) {
  const validation = validateUserId(nickname);
  if (validation.error) {
    return { error: validation.error };
  }
  const cleanName = validation.id;

  // 1. 检查断线重连（同 sessionId）
  const existing = findClientBySession(room, sessionId);
  if (existing) {
    // 非主持人允许跨 player/spectator 恢复真实角色（如开局后自动转观众或主持人切换身份）
    const isSameOrNonHostRole =
      existing.role === role || (existing.role !== 'host' && role !== 'host');
    if (
      isSameOrNonHostRole &&
      (existing.entity.nickname.toLowerCase() === cleanName.toLowerCase() || !existing.entity.connected)
    ) {
      if (existing.role === 'host' && password !== room.gmPassword) {
        return { error: '主持人密码错误' };
      }
      existing.entity.socketId = socketId;
      existing.entity.connected = true;
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `${existing.entity.nickname} 重新连接了房间`,
        type: 'system',
      });
      return { role: existing.role, entity: existing.entity, reconnected: true };
    }
  }

  // 检查是否与在线用户或待审批用户重名（允许接管已掉线的同名账号）
  if (isUserIdTaken(room, cleanName, sessionId, null, true)) {
    return { error: `用户 ID "${cleanName}" 当前在线或已被占用，请使用其他 ID` };
  }

  // 2. 主持人加入校验
  if (role === 'host') {
    if (password !== room.gmPassword) {
      return { error: '主持人密码错误' };
    }
    if (room.host && room.host.connected) {
      return { error: '当前房间已存在主持人（限1人）' };
    }
    const hostEntity = {
      id: room.host ? room.host.id : `host_${Date.now()}`,
      sessionId,
      nickname: cleanName,
      socketId,
      connected: true,
    };
    room.host = hostEntity;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `主持人【${cleanName}】进入房间`,
      type: 'system',
    });
    return { role: 'host', entity: hostEntity };
  }

  // 2.5 若存在同名且当前已掉线的玩家/观众，直接免审批接管原席位
  const offlineSameName = findOfflineUserByNickname(room, cleanName);
  if (offlineSameName) {
    offlineSameName.entity.socketId = socketId;
    if (sessionId) {
      offlineSameName.entity.sessionId = sessionId;
    }
    offlineSameName.entity.connected = true;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `${offlineSameName.entity.nickname} 断线重连（已接管原席位）`,
      type: 'system',
    });
    return { role: offlineSameName.role, entity: offlineSameName.entity, reconnected: true };
  }

  // 3. 若开启了入房审批制，非主持人需先提交申请由主持人同意
  if (room.requireApproval) {
    const existingReq = room.pendingRequests.find((r) => r.sessionId === sessionId);
    if (existingReq) {
      existingReq.socketId = socketId;
      existingReq.nickname = cleanName;
      existingReq.role = role === 'player' ? 'player' : 'spectator';
      return { pendingApproval: true, request: existingReq };
    }
    if (room.pendingRequests.length >= 30) {
      return { error: '当前待审批申请过多，请稍后再试' };
    }
    const reqObj = {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      nickname: cleanName,
      role: role === 'player' ? 'player' : 'spectator',
      socketId,
      requestedAt: Date.now(),
    };
    room.pendingRequests.push(reqObj);
    return { pendingApproval: true, request: reqObj };
  }

  return admitUserToRoom(room, { socketId, sessionId, nickname: cleanName, role });
}

export function admitUserToRoom(room, { socketId, sessionId, nickname, role }) {
  // 若存在同名已掉线用户，直接接管该座位（保留手牌、坐标、能量等状态）
  const offlineSameName = findOfflineUserByNickname(room, nickname);
  if (offlineSameName) {
    offlineSameName.entity.socketId = socketId;
    offlineSameName.entity.sessionId = sessionId;
    offlineSameName.entity.connected = true;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `${offlineSameName.entity.nickname} 断线重连（已接管原席位）`,
      type: 'system',
    });
    return { role: offlineSameName.role, entity: offlineSameName.entity, reconnected: true };
  }
  // 若游戏已开始或满员，新加入的玩家只能作为观众
  let actualRole = role;
  let forcedSpectator = false;
  if (actualRole === 'player' && room.status !== 'waiting') {
    actualRole = 'spectator';
    forcedSpectator = true;
  }
  if (actualRole === 'player' && room.players.length >= 9) {
    actualRole = 'spectator';
    forcedSpectator = true;
  }

  if (actualRole === 'player') {
    const playerEntity = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sessionId,
      nickname,
      socketId,
      connected: true,
      starId: null,
      energy: INITIAL_ENERGY,
      hand: [],
      buildings: [],
      revealedBroadcasts: [],
      techLockTurns: 0,
      wallfacerStacks: 0,
      pendingHiddenBuilding: false,
      alive: true,
      matchStats: createEmptyMatchStats(),
    };
    room.players.push(playerEntity);
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `玩家【${nickname}】加入了游戏（当前 ${room.players.length} 名玩家）`,
      type: 'system',
    });
    return { role: 'player', entity: playerEntity };
  }

  const specEntity = {
    id: `spec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sessionId,
    nickname,
    socketId,
    connected: true,
  };
  room.spectators.push(specEntity);
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: forcedSpectator
      ? `【${nickname}】进入房间（对局已开始或已满员，自动转为观众）`
      : `观众【${nickname}】进入房间`,
    type: 'system',
  });
  return { role: 'spectator', entity: specEntity, forcedSpectator };
}

export function disconnectSocket(room, socketId) {
  const reqIdx = room.pendingRequests.findIndex((r) => r.socketId === socketId);
  if (reqIdx !== -1) {
    room.pendingRequests.splice(reqIdx, 1);
  }
  const found = findClientBySocket(room, socketId);
  if (!found) return;
  found.entity.connected = false;
  // 游戏未开始时，断线的观众或玩家可以直接保留或清理，这里保留以支持断线重连
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `${found.entity.nickname} 暂时断开连接`,
    type: 'system',
  });
}

// 补牌逻辑（含牌堆不足时重洗弃牌堆与玩家面前已翻开的广播牌）
export function drawCards(room, player, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (room.deck.length === 0) {
      const recycled = [...room.discardPile];
      room.discardPile = [];
      for (const p of room.players) {
        if (p.revealedBroadcasts.length > 0) {
          recycled.push(...p.revealedBroadcasts);
          p.revealedBroadcasts = [];
        }
      }
      if (recycled.length === 0) {
        break;
      }
      room.deck = shuffleArray(recycled);
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `牌堆已空，已将弃牌堆与桌面广播牌共 ${room.deck.length} 张重新洗入牌堆。`,
        type: 'system',
      });
    }
    const card = room.deck.pop();
    if (card) {
      player.hand.push(card);
      drawn.push(card);
    }
  }
  return drawn;
}

export function gmSetExcludeRevivalCards(room, excludeRevivalCards) {
  if (room.status !== 'waiting') return { error: '只能在开局前设置复活牌' };
  if (typeof excludeRevivalCards !== 'boolean') return { error: '无效的复活牌设置' };
  room.excludeRevivalCards = excludeRevivalCards;
  return { ok: true };
}

export function startGame(room) {
  if (room.players.length < 3 || room.players.length > 9) {
    return { error: `需要 3~9 名玩家才能开始游戏（当前 ${room.players.length} 人）` };
  }

  const stars = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  room.deck = shuffleArray(createFullDeck({ excludeRevivalCards: room.excludeRevivalCards }));
  room.discardPile = [];
  room.destroyedStars = [];
  room.revivedStars = [];
  room.clearedStars = [];
  room.inTransitStrikes = [];
  room.pendingBroadcast = null;
  room.pendingDeterrence = null;
  room.pendingSwordholder = null;
  room.pendingAlliance = null;
  room.pendingAllianceAction = null;
  room.pendingPeace = null;
  room.blackDomainDemolishedThisTurn = false;
  room.currentEvent = null;
  room.nextRoundEventId = null;
  room.winnerInfo = null;
  room.matchId = `match_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  room.statsRecorded = false;
  room.eliminationSeq = 0;
  room.status = 'playing';
  room.phase = 'action';
  room.roundNumber = 1;
  room.currentTurnIndex = 0;
  room.turnActionMode = null;
  room.cardsPlayedThisTurn = 0;
  room.discardsThisTurn = 0;

  room.players.forEach((p, idx) => {
    p.starId = stars[idx];
    p.energy = INITIAL_ENERGY;
    p.hand = [];
    p.buildings = [];
    p.revealedBroadcasts = [];
    p.techLockTurns = 0;
    p.wallfacerStacks = 0;
    p.pendingHiddenBuilding = false;
    p.allyId = null;
    p.allianceActionUsedThisTurn = false;
    p.strikeSynthesisUsedThisTurn = false;
    p.alive = true;
    p.eliminationBatch = 0;
    p.matchStats = createEmptyMatchStats();
    drawCards(room, p, INITIAL_HAND_SIZE);
  });

  const firstPlayer = room.players[0];
  firstPlayer.energy += 1;
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🌌 游戏开始！每位玩家初始 ${INITIAL_HAND_SIZE} 张手牌、${INITIAL_ENERGY} 点能量。第 1 轮：轮到【${firstPlayer.nickname}】行动（能量 +1，当前 ${firstPlayer.energy}）！`,
    type: 'alert',
  });
  return { ok: true };
}

export function resetGame(room) {
  room.status = 'waiting';
  room.phase = 'action';
  room.deck = [];
  room.discardPile = [];
  room.destroyedStars = [];
  room.revivedStars = [];
  room.clearedStars = [];
  room.inTransitStrikes = [];
  room.pendingBroadcast = null;
  room.pendingDeterrence = null;
  room.pendingSwordholder = null;
  room.pendingAlliance = null;
  room.pendingAllianceAction = null;
  room.pendingPeace = null;
  room.blackDomainDemolishedThisTurn = false;
  room.currentEvent = null;
  room.nextRoundEventId = null;
  room.winnerInfo = null;
  room.matchId = null;
  room.statsRecorded = false;
  room.eliminationSeq = 0;
  room.currentTurnIndex = 0;
  room.roundNumber = 1;
  room.turnActionMode = null;
  room.cardsPlayedThisTurn = 0;
  room.discardsThisTurn = 0;

  for (const p of room.players) {
    p.starId = null;
    p.energy = INITIAL_ENERGY;
    p.hand = [];
    p.buildings = [];
    p.revealedBroadcasts = [];
    p.techLockTurns = 0;
    p.wallfacerStacks = 0;
    p.pendingHiddenBuilding = false;
    p.allyId = null;
    p.allianceActionUsedThisTurn = false;
    p.strikeSynthesisUsedThisTurn = false;
    p.alive = true;
    p.eliminationBatch = 0;
    p.matchStats = createEmptyMatchStats();
  }

  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: '主持人重置了对局，回到等待大厅。',
    type: 'system',
  });
  return { ok: true };
}

function getCurrentPlayer(room) {
  return room.players[room.currentTurnIndex] || null;
}

function finalizeGameEnd(room, endingType, winnerInfo) {
  room.status = 'ended';
  room.phase = 'action';
  room.winnerInfo = {
    ...winnerInfo,
    endingType,
  };

  let unlockedAchievements = [];
  let pointsAwarded = [];
  if (!room.statsRecorded) {
    room.statsRecorded = true;
    const statsResult = recordMatchResult(room, endingType);
    unlockedAchievements = statsResult?.unlockedByPlayer || [];
    pointsAwarded = statsResult?.pointsAwarded || [];
  }
  room.winnerInfo.unlockedAchievements = unlockedAchievements;
  room.winnerInfo.pointsAwarded = pointsAwarded;

  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: room.winnerInfo.message,
    type: 'alert',
  });

  if (unlockedAchievements.length > 0) {
    const summary = unlockedAchievements
      .map((item) => `【${item.nickname}】解锁 ${item.unlocked.map((a) => `${a.icon}${a.name}`).join('、')}`)
      .join('；');
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🎖️ 成就解锁：${summary}`,
      type: 'system',
    });
  }
}

function checkVictoryCondition(room) {
  const alivePlayers = room.players.filter((p) => p.alive);
  if (room.status === 'playing' && alivePlayers.length === 1) {
    const winner = alivePlayers[0];
    // 若仍有飞向最后幸存者母星的在途打击未结算，则暂缓终局判定（等待是否同归于尽）
    const hasIncomingOnSurvivor = room.inTransitStrikes.some(
      (s) => s.targetStar === winner.starId
    );
    if (hasIncomingOnSurvivor) {
      return false;
    }

    finalizeGameEnd(room, 'solo', {
      type: 'solo',
      winners: [{ id: winner.id, nickname: winner.nickname, starId: winner.starId }],
      message: `🏆 黑暗森林法则最终幸存者：【${winner.nickname}】获胜！`,
    });
    return true;
  }
  if (room.status === 'playing' && alivePlayers.length === 0) {
    finalizeGameEnd(room, 'eternal_darkness', {
      type: 'eternal_darkness',
      winners: [],
      message: '🌌 达成结局【永恒黑暗】：所有文明均已覆灭，无玩家存活！',
    });
    return true;
  }
  return false;
}

function hasActiveBlackDomain(player) {
  return player.buildings.some(
    (b) => b.templateId === 'bld_black_domain' && b.blackDomainStatus === 'active'
  );
}

function isImmuneInBlackDomain(player) {
  return player.buildings.some((b) => b.templateId === 'bld_black_domain');
}

function isBuildingEffective(player, building) {
  if ((player.techLockTurns || 0) > 0 && building.templateId !== 'bld_wallfacer') {
    return false;
  }
  return true;
}

function stripHidden(cards) {
  return cards.map((c) => {
    if (!c || !c.hidden) return c;
    const copy = { ...c };
    delete copy.hidden;
    return copy;
  });
}

function applyTechLock(room, attackerName, cardName, target) {
  const logParts = [
    `💥 【${attackerName}】向玩家【${target.nickname}】发动【${cardName}】（立即生效）！`,
  ];

  if (isImmuneInBlackDomain(target)) {
    logParts.push(`🕳️ 【${target.nickname}】处于【低光速黑洞】中，免疫了【${cardName}】！`);
  } else {
    const duration = Math.max(0, 3 - (target.wallfacerStacks || 0));
    if (duration === 0) {
      logParts.push(`🛡️ 【${target.nickname}】受【面壁者计划】永久减免，免疫了本次【${cardName}】！`);
    } else {
      target.techLockTurns = Math.max(target.techLockTurns || 0, duration);
      logParts.push(
        `🔒 【${target.nickname}】遭到科技锁死，接下来 ${target.techLockTurns} 个回合已打出的所有建设造物失效（面壁者计划除外），且无法打出手中建设牌！`
      );
    }
  }
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: logParts.join(' '),
    type: 'alert',
  });
}

export function resolveStrike(room, strikeId) {
  const result = settleStrike(room, strikeId);
  if (result.ok) resumeAfterEliminatedTurn(room);
  return result;
}

function settleStrike(room, strikeId) {
  const idx = room.inTransitStrikes.findIndex((s) => s.id === strikeId);
  if (idx === -1) return { error: '未找到该在途打击' };
  const strike = room.inTransitStrikes[idx];
  room.inTransitStrikes.splice(idx, 1);

  const targetStar = strike.targetStar;
  const attacker = room.players.find((p) => p.id === strike.attackerId);
  const victims = room.players.filter((p) => p.alive && p.starId === targetStar);

  if (strike.strikeType === 'tech_lock') {
    const target = room.players.find((p) => p.alive && p.id === strike.targetPlayerId);
    if (target) applyTechLock(room, strike.attackerName, strike.cardName, target);
    checkVictoryCondition(room);
    return { ok: true };
  }

  const logParts = [
    `💥 【${strike.cardName}】（${strike.attackerName} 发射）已到达 ${targetStar} 号星系！`,
  ];
  const publishArrival = () => addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: logParts.join(' '),
    type: 'alert',
  });

  if (room.clearedStars.includes(targetStar)) {
    publishArrival();
    checkVictoryCondition(room);
    return { ok: true };
  }

  // 降维打击：彻底清除星系，无法防御（但低光速黑洞免疫）
  if (strike.strikeType === 'dimensional') {
    const nonImmuneVictims = victims.filter((v) => !isImmuneInBlackDomain(v));
    const immuneVictims = victims.filter((v) => isImmuneInBlackDomain(v));

    if (immuneVictims.length === 0) {
      if (!room.clearedStars.includes(targetStar)) {
        room.clearedStars.push(targetStar);
      }
      if (!room.destroyedStars.includes(targetStar)) {
        room.destroyedStars.push(targetStar);
      }
      if (victims.length > 0) {
        logParts.push(`${targetStar} 号星系已被降维彻底清除！`);
      }
    }
    for (const v of nonImmuneVictims) {
      eliminatePlayer(room, v, attacker, logParts);
    }
    publishArrival();
    checkVictoryCondition(room);
    return { ok: true };
  }

  // 非降维打击：先检查哪些受害者拥有有效的【执剑人】（未被科技锁死且不在黑洞中）
  const swordholderVictims = [];
  for (const v of victims) {
    if (isImmuneInBlackDomain(v) || (v.techLockTurns || 0) > 0) continue;
    const shIdx = v.buildings.findIndex((b) => b.templateId === 'bld_swordholder');
    if (shIdx !== -1) {
      const [shCard] = v.buildings.splice(shIdx, 1);
      room.discardPile.push(...stripHidden([shCard]));
      swordholderVictims.push(v);
    }
  }

  // 水滴突袭（2级，速度2）：按优先级摧毁1张已打出建设牌（防御类优先），无则随机摧毁1张建造手牌，均无则失效，不淘汰玩家
  if (strike.strikeType === 'droplet') {
    for (const v of victims) {
      if (isImmuneInBlackDomain(v)) continue;
      if (v.buildings.length > 0) {
        let bestIdx = 0;
        let bestScore = -1;
        v.buildings.forEach((b, bIdx) => {
          const score = (b.survivalLevel || 0) * 1000 + (b.swordholder ? 500 : 0) + (b.cost || 0);
          if (score > bestScore) {
            bestScore = score;
            bestIdx = bIdx;
          }
        });
        const [destroyedBld] = v.buildings.splice(bestIdx, 1);
        room.discardPile.push(...stripHidden([destroyedBld]));
        logParts.push(`💧 ${targetStar} 号星系的建设造物【${destroyedBld.name}】被摧毁！`);
      } else {
        const handBuildings = v.hand.filter((c) => c.category === 'building');
        if (handBuildings.length > 0) {
          const picked = handBuildings[Math.floor(Math.random() * handBuildings.length)];
          const hIdx = v.hand.findIndex((c) => c.id === picked.id);
          if (hIdx !== -1) v.hand.splice(hIdx, 1);
          room.discardPile.push(picked);
          logParts.push(`💧 ${targetStar} 号星系损失了 1 张手中的建造牌【${picked.name}】！`);
        }
      }
    }
    publishArrival();
    triggerSwordholderAfterStrike(room, swordholderVictims, strike, targetStar);
    checkVictoryCondition(room);
    return { ok: true };
  }

  // 光粒打击(2级) & 湮灭打击(3级) 均毁灭目标恒星
  if (strike.levelValue >= 2) {
    if (!room.destroyedStars.includes(targetStar)) {
      room.destroyedStars.push(targetStar);
      if (victims.length > 0) logParts.push(`${targetStar} 号星系的恒星已被毁灭！`);
    }
  }

  // 湮灭打击(3级) 毁灭所有建造牌，但量子幽灵仍可保命，因此先记录各受害者的最高有效防御等级
  const victimDefense = new Map();
  for (const v of victims) {
    if (isImmuneInBlackDomain(v)) {
      victimDefense.set(v.id, Infinity);
      continue;
    }
    const maxDef = v.buildings.reduce(
      (max, b) => (isBuildingEffective(v, b) ? Math.max(max, b.survivalLevel || 0) : max),
      0
    );
    victimDefense.set(v.id, maxDef);
  }

  if (strike.levelValue >= 3) {
    for (const v of victims) {
      if (isImmuneInBlackDomain(v)) continue;
      if (v.buildings.length > 0) {
        room.discardPile.push(...stripHidden(v.buildings));
        v.buildings = [];
        logParts.push(`${targetStar} 号星系的已建造物全部被摧毁！`);
      }
    }
  }

  // 判定是否幸存
  for (const v of victims) {
    if (isImmuneInBlackDomain(v)) continue;
    const maxDef = victimDefense.get(v.id) || 0;
    if (maxDef < strike.levelValue) {
      eliminatePlayer(room, v, attacker, logParts);
    } else if (strike.strikeType === 'thermonuclear' && v.buildings.length > 0) {
      const randIdx = Math.floor(Math.random() * v.buildings.length);
      const [destroyedBld] = v.buildings.splice(randIdx, 1);
      room.discardPile.push(...stripHidden([destroyedBld]));
      logParts.push(`💥 热核打击余波摧毁了 ${targetStar} 号星系的建设造物【${destroyedBld.name}】！`);
    }
  }

  publishArrival();
  triggerSwordholderAfterStrike(room, swordholderVictims, strike, targetStar);
  checkVictoryCondition(room);
  return { ok: true };
}

function triggerSwordholderAfterStrike(room, swordholderVictims, strike, targetStar) {
  if (!swordholderVictims || swordholderVictims.length === 0) return;
  const candidateMap = new Map();
  if (strike.attackerId) {
    const atk = room.players.find((p) => p.id === strike.attackerId);
    if (atk) candidateMap.set(atk.id, atk);
  }
  for (const s of room.inTransitStrikes) {
    if (s.targetStar === targetStar && s.attackerId && !candidateMap.has(s.attackerId)) {
      const otherAtk = room.players.find((p) => p.id === s.attackerId);
      if (otherAtk) candidateMap.set(otherAtk.id, otherAtk);
    }
  }
  const candidates = Array.from(candidateMap.values());
  if (candidates.length === 0) return;

  const defender = swordholderVictims[0];
  if (candidates.length === 1) {
    const targetAtk = candidates[0];
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `⚔️ 【执剑人】威慑触发！向全宇宙公开了攻击者【${targetAtk.nickname}】的真实星系坐标：${targetAtk.starId} 号星系！`,
      type: 'alert',
    });
  } else {
    room.phase = 'swordholder_select';
    room.pendingSwordholder = {
      defenderId: defender.id,
      defenderName: defender.nickname,
      targetStar,
      candidates: candidates.map((a) => ({
        id: a.id,
        nickname: a.nickname,
        starId: a.starId,
      })),
    };
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `⚔️ 【执剑人】威慑触发！请执剑人选择公开 1 位攻击者的真实坐标！`,
      type: 'alert',
    });
  }
}

export function selectSwordholderTarget(room, playerId, targetAttackerId) {
  if (room.status !== 'playing' || room.phase !== 'swordholder_select' || !room.pendingSwordholder) {
    return { error: '当前不在执剑人选择阶段' };
  }
  const ps = room.pendingSwordholder;
  if (ps.defenderId !== playerId) {
    return { error: '只有执剑人触发者可以选择公开目标' };
  }
  const chosen = ps.candidates.find((c) => c.id === targetAttackerId);
  if (!chosen) {
    return { error: '无效的攻击者目标' };
  }

  room.pendingSwordholder = null;
  room.phase = 'action';
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `⚔️ 【执剑人】威慑公开！公布了攻击者【${chosen.nickname}】的真实星系坐标：${chosen.starId} 号星系！`,
    type: 'alert',
  });

  room.eliminationSeq = (room.eliminationSeq || 0) + 1;
  settleDueStrikes(room);
  if (!checkVictoryCondition(room)) resumeAfterEliminatedTurn(room);
  return { ok: true };
}

function settleDueStrikes(room) {
  while (room.status === 'playing' && room.phase === 'action') {
    const nextDue = room.inTransitStrikes.find((s) => s.remainingRounds <= 0);
    if (!nextDue) break;
    settleStrike(room, nextDue.id);
  }
}

function resumeAfterEliminatedTurn(room) {
  if (room.status !== 'playing' || room.phase === 'swordholder_select' || getCurrentPlayer(room)?.alive) return;
  // 结束已淘汰玩家回合中的交互；执剑人公开仍可按原规则完成。
  room.pendingBroadcast = null;
  room.pendingDeterrence = null;
  room.pendingAlliance = null;
  room.pendingAllianceAction = null;
  room.pendingPeace = null;
  room.phase = 'action';
  settleDueStrikes(room);
  if (room.status === 'playing' && room.phase === 'action') advanceTurn(room);
}

function eliminatePlayer(room, victim, attacker, logParts) {
  if (!victim.alive) return;
  victim.alive = false;
  victim.eliminationBatch = room.eliminationSeq || 1;
  if (victim.hand.length > 0) {
    room.discardPile.push(...victim.hand);
    victim.hand = [];
  }
  if (victim.buildings.length > 0) {
    room.discardPile.push(...stripHidden(victim.buildings));
    victim.buildings = [];
  }
  if (victim.revealedBroadcasts.length > 0) {
    room.discardPile.push(...victim.revealedBroadcasts);
    victim.revealedBroadcasts = [];
  }
  if (victim.allyId) {
    const ally = room.players.find((p) => p.id === victim.allyId);
    if (ally) {
      ally.allyId = null;
      logParts.push(`💔 【${victim.nickname}】与【${ally.nickname}】的同盟因淘汰自动解除。`);
    }
    victim.allyId = null;
  }

  const remainingAlive = room.players.filter((p) => p.alive).length;
  logParts.push(`💀 ${victim.starId} 号星系的玩家【${victim.nickname}】被淘汰！`);

  if (attacker && attacker.id !== victim.id) {
    if (!attacker.matchStats) attacker.matchStats = createEmptyMatchStats();
    attacker.matchStats.eliminations += 1;
  }

  if (attacker && attacker.id !== victim.id && attacker.alive) {
    const reward = remainingAlive * 3;
    attacker.energy += reward;
    logParts.push(`⚡ 攻击者【${attacker.nickname}】获得 ${remainingAlive} × 3 = +${reward} 能量！`);
  }
}

export function getEffectiveCardCost(room, card) {
  let cost = Number(card.cost || 0);
  const evtId = room.currentEvent?.id;
  if (evtId === 'cost_plus_one') {
    cost += 1;
  } else if (evtId === 'building_discount' && card.category === 'building') {
    cost = Math.max(0, cost - 1);
  }
  return cost;
}

function triggerRoundEvent(room) {
  if (!room.nextRoundEventId) {
    room.currentEvent = null;
    return;
  }
  const picked = COSMIC_EVENTS.find((e) => e.id === room.nextRoundEventId);
  room.nextRoundEventId = null;
  if (!picked) {
    room.currentEvent = null;
    return;
  }
  room.currentEvent = { ...picked, roundNumber: room.roundNumber };

  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🌠 【突发事件 · 第 ${room.roundNumber} 轮】《${picked.name}》：${picked.description}`,
    type: 'alert',
  });

  if (picked.id === 'energy_gift') {
    for (const p of room.players) {
      if (p.alive && !hasActiveBlackDomain(p)) {
        p.energy += 1;
      }
    }
  } else if (picked.id === 'extra_draw') {
    for (const p of room.players) {
      if (p.alive) {
        drawCards(room, p, 1);
      }
    }
  } else if (picked.id === 'strike_delay') {
    for (const s of room.inTransitStrikes) {
      s.remainingRounds += 1;
    }
  }
}

export function gmScheduleEvent(room, eventId) {
  if (!eventId) {
    room.nextRoundEventId = null;
    return { ok: true };
  }
  const picked = COSMIC_EVENTS.find((e) => e.id === eventId);
  if (!picked) {
    return { error: '未找到该突发事件' };
  }
  room.nextRoundEventId = picked.id;
  return { ok: true };
}

export function advanceTurn(room) {
  if (room.status !== 'playing') return { error: '游戏未在进行中' };
  if (checkVictoryCondition(room)) return { ok: true };

  // 当前玩家回合结束时，将手牌补充至上限（特殊基础牌不占用手牌上限），并递减科技锁死剩余回合
  const endingPlayer = room.players[room.currentTurnIndex];
  if (endingPlayer && endingPlayer.alive) {
    if ((endingPlayer.techLockTurns || 0) > 0) {
      endingPlayer.techLockTurns = Math.max(0, endingPlayer.techLockTurns - 1);
      if (endingPlayer.techLockTurns === 0) {
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `🔓 【${endingPlayer.nickname}】的【科技锁死】效果已解除！`,
          type: 'system',
        });
      }
    }
    const occupiedCount = getOccupiedHandCount(endingPlayer);
    if (occupiedCount < MAX_HAND_SIZE) {
      const need = MAX_HAND_SIZE - occupiedCount;
      const drawn = drawCards(room, endingPlayer, need);
      if (drawn.length > 0) {
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `🃏 【${endingPlayer.nickname}】回合结束，补充了 ${drawn.length} 张手牌（当前共 ${endingPlayer.hand.length} 张，占用上限 ${getOccupiedHandCount(endingPlayer)}/${MAX_HAND_SIZE}）。`,
          type: 'system',
        });
      }
    }
  }

  // 若候选玩家在回合开始时被淘汰，则继续寻找下一个存活玩家。
  for (let guard = 0; guard < room.players.length; guard++) {
    const total = room.players.length;
    let nextIdx = room.currentTurnIndex;
    let wrapped = false;
    const passedPlayerIds = new Set();
    for (let step = 1; step <= total; step++) {
      const candidateIdx = (room.currentTurnIndex + step) % total;
      const candidate = room.players[candidateIdx];
      passedPlayerIds.add(candidate.id);
      if (candidateIdx <= room.currentTurnIndex) {
        wrapped = true;
      }
      if (candidate.alive) {
        nextIdx = candidateIdx;
        break;
      }
    }

    if (wrapped) {
      room.roundNumber += 1;
      triggerRoundEvent(room);
    }

    room.currentTurnIndex = nextIdx;
    room.turnActionMode = null;
    room.cardsPlayedThisTurn = 0;
    room.discardsThisTurn = 0;
    room.blackDomainDemolishedThisTurn = false;
    room.phase = 'action';

    const nextPlayer = room.players[nextIdx];
    if (!nextPlayer || !nextPlayer.alive) {
      checkVictoryCondition(room);
      return { ok: true };
    }
    nextPlayer.allianceActionUsedThisTurn = false;
    nextPlayer.strikeSynthesisUsedThisTurn = false;
    let turnMessage;

    // 轮转经过发射者的座次时倒计时减一，淘汰后仍按该座次推进。
    for (const strike of room.inTransitStrikes) {
      if (passedPlayerIds.has(strike.attackerId)) strike.remainingRounds -= 1;
    }

    // 检查低光速黑洞状态
    room.eliminationSeq = (room.eliminationSeq || 0) + 1;
    const bdIdx = nextPlayer.buildings.findIndex((b) => b.templateId === 'bld_black_domain');
    if (bdIdx !== -1) {
      const bd = nextPlayer.buildings[bdIdx];
      if (bd.blackDomainStatus === 'removing') {
        nextPlayer.buildings.splice(bdIdx, 1);
        room.discardPile.push(...stripHidden([bd]));
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `🕳️ 【${nextPlayer.nickname}】的【低光速黑洞】已正式解除！`,
          type: 'alert',
        });
      } else {
        bd.blackDomainStatus = 'active';
        if (!nextPlayer.matchStats) nextPlayer.matchStats = createEmptyMatchStats();
        nextPlayer.matchStats.blackDomainActivated += 1;
        if (nextPlayer.energy >= 1) {
          nextPlayer.energy -= 1;
          turnMessage = `🔄 第 ${room.roundNumber} 轮：轮到【${nextPlayer.nickname}】行动（🕳️ 低光速黑洞停止回合产能，支付 1 点维持能量，剩余 ${nextPlayer.energy}）。`;
        } else {
          const bdLogs = [`🕳️ 【${nextPlayer.nickname}】的【低光速黑洞】维持能量耗尽！`];
          eliminatePlayer(room, nextPlayer, null, bdLogs);
          addChatMessage(room, {
            senderName: '系统',
            senderRole: 'system',
            text: bdLogs.join(' '),
            type: 'alert',
          });
          if (checkVictoryCondition(room)) {
            return { ok: true };
          }
          room.eliminationSeq += 1;
          settleDueStrikes(room);
          if (room.status !== 'playing' || room.phase !== 'action') return { ok: true };
          continue;
        }
      }
    }

    // 未处于黑洞生效中：正常 +1 基础能量 + 有效建设牌产电
    if (!hasActiveBlackDomain(nextPlayer)) {
      let gained = 1;
      const starDestroyed = room.destroyedStars.includes(nextPlayer.starId);
      const prodMultiplier = room.currentEvent?.id === 'double_production' ? 2 : 1;
      for (const b of nextPlayer.buildings) {
        if ((b.energyPerTurn || b.destroyedStarEnergyPerTurn) && isBuildingEffective(nextPlayer, b)) {
          if (b.dependsOnStar && starDestroyed) continue;
          const perTurn =
            b.destroyedStarEnergyPerTurn && starDestroyed
              ? b.destroyedStarEnergyPerTurn
              : b.energyPerTurn || 0;
          gained += perTurn * prodMultiplier;
        }
      }
      nextPlayer.energy += gained;

      turnMessage = `🔄 第 ${room.roundNumber} 轮：轮到【${nextPlayer.nickname}】行动（能量 +${gained}，当前 ${nextPlayer.energy}）。`;
    }

    room.eliminationSeq = (room.eliminationSeq || 0) + 1;
    settleDueStrikes(room);
    if (room.status === 'playing' && room.phase === 'action' && !nextPlayer.alive) continue;

    if (room.status === 'playing' && nextPlayer.alive && turnMessage) {
      addChatMessage(room, { senderName: '系统', senderRole: 'system', text: turnMessage, type: 'system' });
    }
    return { ok: true };
  }

  return { ok: true };
}

export function swapCards(room, playerId, cardIds) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可换牌' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '不是你的回合' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动，请结束回合' };
  }
  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    return { error: '请选择至少 1 张要遗弃更换的手牌' };
  }

  const idSet = new Set(cardIds);
  const maxAllowed = room.roundNumber === 1 ? 1 : MAX_DISCARD_PER_TURN;
  const remainingQuota = maxAllowed - (room.discardsThisTurn || 0);
  if (idSet.size > remainingQuota) {
    return {
      error:
        room.roundNumber === 1
          ? `第 1 轮最多只能弃/换 1 张手牌（本回合剩余 ${Math.max(0, remainingQuota)} 张额度）`
          : `每回合最多遗弃 ${MAX_DISCARD_PER_TURN} 张手牌（本回合剩余 ${Math.max(0, remainingQuota)} 张额度）`,
    };
  }

  const toDiscard = current.hand.filter((c) => idSet.has(c.id));
  if (toDiscard.length !== idSet.size) {
    return { error: '包含无效的手牌' };
  }

  current.hand = current.hand.filter((c) => !idSet.has(c.id));
  room.discardPile.push(...toDiscard);
  room.discardsThisTurn = (room.discardsThisTurn || 0) + toDiscard.length;

  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🃏 【${current.nickname}】遗弃了 ${toDiscard.length} 张手牌。`,
    type: 'system',
  });
  return { ok: true };
}

export function discardCard(room, playerId, cardId) {
  return swapCards(room, playerId, [cardId]);
}

export function playCard(room, playerId, cardId, targetStar = null, targetPlayerId = null) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可出牌' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '不是你的回合' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动，请结束回合' };
  }
  if (room.roundNumber === 1) {
    return { error: '第 1 轮（第一回合）不能出牌，只能弃/换 1 张牌或直接结束回合' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动，请结束回合' };
  }

  const cardIdx = current.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return { error: '手牌中未找到该卡牌' };
  const card = current.hand[cardIdx];

  if (hasActiveBlackDomain(current) && (card.category === 'strike' || card.category === 'broadcast')) {
    return { error: '处于【低光速黑洞】生效期间，无法打出打击牌或广播牌' };
  }
  if (card.category === 'basic' && (card.gainEnergy || 0) > 0 && hasActiveBlackDomain(current)) {
    return { error: '处于【低光速黑洞】生效期间，无法打出获取能量的基础牌' };
  }
  if (card.category === 'building' && (current.techLockTurns || 0) > 0) {
    return { error: `你正处于【科技锁死】状态（剩余 ${current.techLockTurns} 回合），无法打出建设牌` };
  }

  const effectiveCost = getEffectiveCardCost(room, card);
  if (current.energy < effectiveCost) {
    return { error: `能量不足（需要 ${effectiveCost}，当前 ${current.energy}）` };
  }

  if (card.templateId === 'bc_no_answer') {
    if (current.energy - effectiveCost <= 0 && current.hand.length - 1 <= 0) {
      return { error: '打出【不要回答！】后将没有能量和手牌来承担无人回应的惩罚，不允许打出' };
    }
  }

  const isAllianceCard = card.templateId === 'str_eternal_alliance';
  let allianceTarget;
  let techLockTarget;

  const getAvailableReviveStars = () => {
    const occupiedStars = new Set(
      room.players.filter((p) => p.alive && p.starId).map((p) => p.starId)
    );
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
      (s) =>
        !occupiedStars.has(s) &&
        !room.clearedStars.includes(s) &&
        !room.destroyedStars.includes(s)
    );
  };

  if (card.templateId === 'str_years_civilization') {
    const targetPlayer = room.players.find((p) => p.id === targetPlayerId && !p.alive);
    if (!targetPlayer) {
      return { error: '请选择一名已淘汰的玩家进行复活' };
    }
    if (getAvailableReviveStars().length === 0) {
      return { error: '当前没有无玩家且恒星未毁灭的星系，复活失败' };
    }
  } else if (card.strikeType === 'tech_lock') {
    techLockTarget = room.players.find((p) => p.id === targetPlayerId && p.alive && p.id !== current.id);
    if (!techLockTarget) return { error: '请选择一名其他存活玩家作为科技锁死目标' };
  } else if (isAllianceCard) {
    if (current.allyId) {
      return { error: '你已经拥有盟友，每人至多拥有 1 个盟友' };
    }
    const candidates = room.players.filter((p) => p.alive && p.id !== current.id && !p.allyId);
    if (candidates.length === 0) {
      return { error: '当前没有可结盟的玩家' };
    }
    allianceTarget = candidates[Math.floor(Math.random() * candidates.length)];
  } else if (card.category === 'broadcast' || card.category === 'strike' || card.category === 'strategy') {
    const tStar = Number(targetStar);
    if (!STAR_METADATA[tStar] || room.clearedStars.includes(tStar)) {
      return { error: '请选择有效的未清除目标星系（1~9）' };
    }
    if (card.category === 'broadcast') {
      const allowedStars = getStarsWithinRange(current.starId, card.rangeValue, room.clearedStars);
      if (!allowedStars.has(tStar)) {
        return {
          error: `目标星系超出广播范围（只能指定距离 ${card.rangeValue >= 999 ? '∞' : card.rangeValue} 以内的星系）`,
        };
      }
    }
    if (card.templateId === 'str_civilization_years') {
      if (!room.destroyedStars.includes(tStar)) {
        return { error: '只能指定恒星已被毁灭（且未被降维清除）的星系使其复苏' };
      }
    }
  }

  // 复苏星系造物上限为 2 检查（光速飞船不占星系造物位）
  if (
    card.category === 'building' &&
    card.templateId !== 'bld_lightspeed' &&
    room.revivedStars.includes(current.starId) &&
    current.buildings.length >= 2
  ) {
    return { error: '所在星系为复苏星系，造物数量已达上限（最多 2 个），请先拆除后再建造' };
  }

  // 戴森球每星系限建1个检查
  if (card.templateId === 'bld_dyson') {
    const starHasDyson = room.players.some(
      (p) =>
        p.alive &&
        p.starId === current.starId &&
        p.buildings.some((b) => b.templateId === 'bld_dyson')
    );
    if (starHasDyson) {
      return { error: '你所在的星系已建有戴森球（每星系限建 1 个）' };
    }
  }

  // 光速飞船：必须存在无人占用且未毁灭/未清除的空星系
  const getAvailableLightspeedStars = () => {
    const occupiedStars = new Set(
      room.players.filter((p) => p.alive && p.starId).map((p) => p.starId)
    );
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
      (s) =>
        s !== current.starId &&
        !occupiedStars.has(s) &&
        !room.clearedStars.includes(s) &&
        !room.destroyedStars.includes(s)
    );
  };

  if (card.templateId === 'bld_lightspeed' && getAvailableLightspeedStars().length === 0) {
    return { error: '当前没有无人占用且未毁灭/未清除的空星系，无法使用光速飞船' };
  }

  // 扣除能量与手牌（回合结束时统一补至上限）
  current.energy -= effectiveCost;
  current.hand.splice(cardIdx, 1);
  room.turnActionMode = 'play';
  room.cardsPlayedThisTurn += 1;

  // 1. 广播牌处理
  if (card.category === 'broadcast') {
    if (!current.matchStats) current.matchStats = createEmptyMatchStats();
    if (card.intent === 'coop') current.matchStats.coopPlayed += 1;
    if (card.intent === 'disguise') current.matchStats.disguisePlayed += 1;
    const tStar = Number(targetStar);
    // 接收范围以发射者母星为中心计算，避免经由目标星系二次外扩
    const inRangeStars = getStarsWithinRange(current.starId, card.rangeValue, room.clearedStars);
    const eligiblePlayers = room.players.filter(
      (p) => p.alive && p.id !== current.id && inRangeStars.has(p.starId) && !isImmuneInBlackDomain(p)
    );
    const mustRespondIds = eligiblePlayers
      .filter(
        (p) =>
          p.starId === tStar &&
          !p.buildings.some((b) => b.templateId === 'bld_listener' && isBuildingEffective(p, b))
      )
      .map((p) => p.id);

    if (eligiblePlayers.length === 0) {
      room.discardPile.push(card);
      if (card.intent === 'no_answer') {
        applyNoAnswerPenalty(room, current);
      } else {
        // 无人处于接收范围，暗置弃牌，发布者 +1 能量
        current.energy += 1;
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `📡 【${current.nickname}】向 ${tStar} 号星系发起广播，但范围内无人回应，暗置弃牌并获得 +1 能量！`,
          type: 'system',
        });
      }
      return { ok: true };
    }

    room.phase = 'broadcast_response';
    room.pendingBroadcast = {
      broadcasterId: current.id,
      broadcasterName: current.nickname,
      card,
      targetStar: tStar,
      rangeValue: card.rangeValue,
      eligiblePlayerIds: eligiblePlayers.map((p) => p.id),
      mustRespondPlayerIds: mustRespondIds,
      responses: {}, // playerId -> { declined: boolean, card: cardObj | null, isEmptyResponse: boolean }
    };

    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 【${current.nickname}】向 ${tStar} 号星系发起广播！请接收范围内的玩家选择【回应】或【不回应】。`,
      type: 'alert',
    });
    return { ok: true };
  }

  // 2. 打击牌处理
  if (card.category === 'strike') {
    if (!current.matchStats) current.matchStats = createEmptyMatchStats();
    if (card.strikeType === 'dimensional') {
      current.matchStats.dimensionalUsed += 1;
    }
    const tStar = techLockTarget ? null : Number(targetStar);
    room.discardPile.push(card);

    const targetLabel = techLockTarget ? `玩家【${techLockTarget.nickname}】` : `${tStar} 号星系`;
    if (current.allyId) {
      const ally = room.players.find((p) => p.id === current.allyId);
      if (ally && (techLockTarget ? ally.id === techLockTarget.id : ally.starId === tStar)) {
        current.allyId = null;
        ally.allyId = null;
        current.energy += 2;
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `💔 【${current.nickname}】向${techLockTarget ? `盟友【${ally.nickname}】` : `盟友【${ally.nickname}】所在星系`}发动了【${card.name}】，同盟破裂，背刺方获得 2 点能量！`,
          type: 'alert',
        });
      }
    }

    const alivePlayers = room.players.filter((p) => p.alive);
    if (alivePlayers.length === 2) {
      const defender = alivePlayers.find((p) => p.id !== current.id);
      if (defender && (techLockTarget ? defender.id === techLockTarget.id : defender.starId === tStar)) {
        room.phase = 'deterrence_defender';
        room.pendingDeterrence = {
          attackerId: current.id,
          attackerName: current.nickname,
          defenderId: defender.id,
          defenderName: defender.nickname,
          strikeCard: card,
          targetStar: tStar,
          targetPlayerId: techLockTarget?.id,
          defenderDeclaredCard: null,
          defenderTargetStar: null,
        };
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `⚠️ 【威慑平衡】触发！仅剩 2 名玩家，【${current.nickname}】精准锁定 ${targetLabel}发动【${card.name}】！等待【${defender.nickname}】选择是否亮牌威慑反击。`,
          type: 'alert',
        });
        return { ok: true };
      }
    }

    enqueueStrike(room, current, card, tStar, false, techLockTarget?.id);
    return { ok: true };
  }

  // 3. 建设牌处理
  if (card.category === 'building') {
    if (!current.matchStats) current.matchStats = createEmptyMatchStats();
    current.matchStats.buildingsBuilt += 1;
    if (card.templateId === 'bld_lightspeed') {
      // 光速飞船：立即跃迁至随机其他无人占用且未毁灭/未清除的星系，不带能量和建造牌，限1次
      const availableStars = getAvailableLightspeedStars();
      if (availableStars.length > 0) {
        const newStar =
          availableStars[Math.floor(Math.random() * availableStars.length)];
        current.starId = newStar;
      }
      current.energy = 0;
      const handBuildingCards = current.hand.filter((c) => c.category === 'building');
      current.hand = current.hand.filter((c) => c.category !== 'building');
      const tableBuildings = [...current.buildings];
      current.buildings = [];
      const totalDiscarded = handBuildingCards.length + tableBuildings.length;
      if (totalDiscarded > 0) {
        room.discardPile.push(...handBuildingCards, ...stripHidden(tableBuildings));
      }
      room.discardPile.push(card);
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🚀 【${current.nickname}】启动【光速飞船】进行星际跃迁！已脱离原星系，清空所有能量、手中 ${handBuildingCards.length} 张与面前 ${tableBuildings.length} 座建造牌。`,
        type: 'alert',
      });
      return { ok: true };
    }

    if (card.templateId === 'bld_wallfacer') {
      current.wallfacerStacks = (current.wallfacerStacks || 0) + 1;
      current.pendingHiddenBuilding = true;
      current.buildings.push(card);
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🏗️ 【${current.nickname}】启动了【${card.name}】（科技锁死回合永久-1，下 1 张建设牌将暗置）。`,
        type: 'system',
      });
      return { ok: true };
    }

    const builtCard = { ...card };
    if (builtCard.templateId === 'bld_black_domain') {
      builtCard.blackDomainStatus = 'activating';
    }
    if (current.pendingHiddenBuilding) {
      builtCard.hidden = true;
      current.pendingHiddenBuilding = false;
      current.buildings.push(builtCard);
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🏗️ 【${current.nickname}】在【面壁者计划】掩护下暗置建造了 1 座【未知造物】。`,
        type: 'system',
      });
      return { ok: true };
    }

    current.buildings.push(builtCard);
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🏗️ 【${current.nickname}】建造了【${builtCard.name}】。`,
      type: 'system',
    });
    return { ok: true };
  }

  // 4. 策略牌处理
  if (card.category === 'strategy') {
    if (card.templateId === 'str_years_civilization') {
      room.discardPile.push(card);
      const targetPlayer = room.players.find((p) => p.id === targetPlayerId && !p.alive);
      const availStars = getAvailableReviveStars();
      const newStar = availStars[Math.floor(Math.random() * availStars.length)];

      targetPlayer.alive = true;
      targetPlayer.starId = newStar;
      targetPlayer.energy = 4;
      targetPlayer.hand = [];
      targetPlayer.buildings = [];
      targetPlayer.revealedBroadcasts = [];
      targetPlayer.techLockTurns = 0;
      targetPlayer.wallfacerStacks = 0;
      targetPlayer.pendingHiddenBuilding = false;
      targetPlayer.allyId = null;
      targetPlayer.allianceActionUsedThisTurn = false;
      targetPlayer.strikeSynthesisUsedThisTurn = false;
      drawCards(room, targetPlayer, 5);

      // 位次移至本轮最后，当轮参与出牌
      const oldIdx = room.players.findIndex((p) => p.id === targetPlayer.id);
      if (oldIdx !== -1) {
        room.players.splice(oldIdx, 1);
        room.players.push(targetPlayer);
        room.currentTurnIndex = room.players.findIndex((p) => p.id === current.id);
      }

      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🕊️ 【${current.nickname}】打出了【${card.name}】，已淘汰的【${targetPlayer.nickname}】在随机星系成功复活（4 能量、5 张手牌，位次移至本轮最后）！`,
        type: 'alert',
      });
      return { ok: true };
    }

    if (isAllianceCard) {
      room.phase = 'alliance_response';
      room.pendingAlliance = {
        initiatorId: current.id,
        initiatorName: current.nickname,
        targetId: allianceTarget.id,
        targetName: allianceTarget.nickname,
        card,
        effectiveCost,
      };
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🤝 【${current.nickname}】打出了【${card.name}】，随机向【${allianceTarget.nickname}】发出结盟申请！`,
        type: 'alert',
      });
      return { ok: true };
    }

    const tStar = Number(targetStar);
    room.discardPile.push(card);
    if (card.templateId === 'str_civilization_years') {
      room.destroyedStars = room.destroyedStars.filter((s) => s !== tStar);
      if (!room.revivedStars.includes(tStar)) {
        room.revivedStars.push(tStar);
      }
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🌱 【${current.nickname}】打出了【${card.name}】，${tStar} 号星系的恒星成功复苏！（该星系内每位玩家造物上限锁定为 2）`,
        type: 'alert',
      });
      return { ok: true };
    }
    return { ok: true };
  }

  // 5. 特殊基础牌处理
  if (card.category === 'basic') {
    room.discardPile.push(card);
    const effects = [];
    if (card.gainEnergy) {
      current.energy += card.gainEnergy;
      effects.push(`能量 +${card.gainEnergy}`);
    }
    if (card.drawCount) {
      const drawn = drawCards(room, current, card.drawCount);
      effects.push(`抽取 ${drawn.length} 张手牌`);
    }
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `✨ 【${current.nickname}】打出了基础牌【${card.name}】（${effects.join('，')}）。`,
      type: 'system',
    });
    return { ok: true };
  }

  return { error: '未知卡牌类型' };
}

function enqueueStrike(room, attacker, card, targetStar, secretCounter = false, targetPlayerId = null) {
  if (card.strikeType === 'tech_lock') {
    const target = room.players.find((p) => p.alive && p.id === targetPlayerId);
    if (target) applyTechLock(room, attacker.nickname, card.name, target);
    return;
  }
  const dist = getShortestDistance(attacker.starId, targetStar, room.clearedStars);
  const speed = card.speed || 1;
  const effectiveDist = dist <= 0 ? 1 : Math.ceil(dist / speed);
  const strikeObj = {
    id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    attackerId: attacker.id,
    attackerName: attacker.nickname,
    cardName: card.name,
    levelValue: card.levelValue,
    strikeType: card.strikeType,
    targetStar,
    secretCounter,
    totalDistance: effectiveDist,
    remainingRounds: effectiveDist,
  };
  room.inTransitStrikes.push(strikeObj);
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: secretCounter
      ? `🚀 【${attacker.nickname}】已发射秘密反击打击（卡牌与抵达时间保密）！`
      : `🚀 【${attacker.nickname}】向 ${targetStar} 号星系发射了【${card.name}】（飞行中，抵达时间保密）！`,
    type: 'alert',
  });
}

function applyNoAnswerPenalty(room, broadcaster) {
  for (const p of room.players) {
    if (p.alive && p.id !== broadcaster.id && !hasActiveBlackDomain(p)) {
      p.energy += 1;
    }
  }
  let penaltyText = '';
  if (broadcaster.energy >= 1) {
    broadcaster.energy -= 1;
    penaltyText = '自身 -1 能量';
  } else if (broadcaster.hand.length > 0) {
    const randIdx = Math.floor(Math.random() * broadcaster.hand.length);
    const [discarded] = broadcaster.hand.splice(randIdx, 1);
    room.discardPile.push(discarded);
    penaltyText = `能量不足，随机弃置 1 张手牌【${discarded.name}】`;
  } else {
    penaltyText = '无能量与手牌可扣除';
  }
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `📡 【不要回答！】无人回应，其他所有存活玩家 +1 能量，【${broadcaster.nickname}】${penaltyText}！`,
    type: 'alert',
  });
}

export function respondBroadcast(room, playerId, { decline, cardId, isEmptyResponse }) {
  if (room.phase !== 'broadcast_response' || !room.pendingBroadcast) {
    return { error: '当前没有待回应的广播' };
  }
  const pb = room.pendingBroadcast;
  if (!pb.eligiblePlayerIds.includes(playerId)) {
    return { error: '你不在本次广播的接收范围内' };
  }
  if (pb.responses[playerId]) {
    return { error: '你已经回应过了' };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { error: '玩家不存在' };
  if (isImmuneInBlackDomain(player)) {
    return { error: '处于【低光速黑洞】状态中，无法接收或回应广播' };
  }

  const mustRespond = pb.mustRespondPlayerIds.includes(playerId);
  const hasBroadcastCard = player.hand.some(
    (c) => c.category === 'broadcast' && c.templateId !== 'bc_no_answer'
  );
  if (decline) {
    if (mustRespond && hasBroadcastCard) {
      return { error: '你的母星正是目标星系且无监听基地，且手中有可用于回应的广播牌，必须强制回应！' };
    }
    pb.responses[playerId] = { declined: true, card: null, isEmptyResponse: false };
    // 保持无线电静默：不在公屏播报“某玩家不回应”，防止暴露其处于广播范围内！
  } else if (isEmptyResponse) {
    if (hasBroadcastCard) {
      return { error: '你手中有可用于回应的广播牌，请使用广播牌回应' };
    }
    pb.responses[playerId] = { declined: false, card: null, isEmptyResponse: true };
    // 不在回应阶段暴露为空牌，等被选择亮牌结算时再公布
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 【${player.nickname}】已背面打出广播牌进行回应！`,
      type: 'system',
    });
  } else {
    const rawCard = player.hand.find((c) => c.id === cardId && c.category === 'broadcast');
    if (!rawCard) {
      return { error: '请选择手中有效的广播牌进行回应' };
    }
    if (rawCard.templateId === 'bc_no_answer') {
      return { error: '【不要回答！】只能主动打出，不能用来回应别人的广播' };
    }
    const card = rawCard;
    pb.responses[playerId] = { declined: false, card, isEmptyResponse: false };
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 【${player.nickname}】已背面打出广播牌进行回应！`,
      type: 'system',
    });
  }

  // 检查是否所有在范围内的人都已表态
  const allAnswered = pb.eligiblePlayerIds.every((id) => Boolean(pb.responses[id]));
  if (allAnswered) {
    const responders = pb.eligiblePlayerIds.filter((id) => !pb.responses[id].declined);
    if (responders.length === 0) {
      room.discardPile.push(pb.card);
      const broadcaster = room.players.find((p) => p.id === pb.broadcasterId);
      if (pb.card.intent === 'no_answer' && broadcaster) {
        applyNoAnswerPenalty(room, broadcaster);
      } else {
        // 无人回应：暗置弃牌，发布者 +1 能量
        if (broadcaster) broadcaster.energy += 1;
        addChatMessage(room, {
          senderName: '系统',
          senderRole: 'system',
          text: `📡 所有范围内玩家均未回应，【${pb.broadcasterName}】暗置弃牌并获得 +1 能量。`,
          type: 'system',
        });
      }
      room.pendingBroadcast = null;
      room.phase = 'action';
    } else if (responders.length === 1) {
      // 仅1人回应，直接进入结算
      settleBroadcastPair(room, responders[0]);
    } else {
      // 多人回应，发布者选1人
      room.phase = 'broadcast_select';
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `📡 共有 ${responders.length} 名玩家回应，请【${pb.broadcasterName}】选择其中 1 人进行亮牌结算！`,
        type: 'alert',
      });
    }
  }
  return { ok: true };
}

export function selectBroadcastResponder(room, broadcasterId, responderId) {
  if (room.phase !== 'broadcast_select' || !room.pendingBroadcast) {
    return { error: '当前不是选择广播回应者阶段' };
  }
  if (room.pendingBroadcast.broadcasterId !== broadcasterId) {
    return { error: '只有广播发起者可以选择回应者' };
  }
  const resp = room.pendingBroadcast.responses[responderId];
  if (!resp || resp.declined) {
    return { error: '无效的回应者' };
  }
  settleBroadcastPair(room, responderId);
  return { ok: true };
}

function settleBroadcastPair(room, responderId) {
  const pb = room.pendingBroadcast;
  const broadcaster = room.players.find((p) => p.id === pb.broadcasterId);
  const responder = room.players.find((p) => p.id === responderId);
  const respInfo = pb.responses[responderId];

  // 广播牌明置在各自面前（可被牌堆重洗）
  broadcaster.revealedBroadcasts.push(pb.card);

  if (pb.card.intent === 'no_answer') {
    if (!respInfo.isEmptyResponse && respInfo.card) {
      const rCardIdx = responder.hand.findIndex((c) => c.id === respInfo.card.id);
      if (rCardIdx !== -1) {
        responder.hand.splice(rCardIdx, 1);
      }
      responder.revealedBroadcasts.push(respInfo.card);
    }
    const rawTag = STAR_METADATA[responder.starId]?.tag || '未知';
    const vagueZone = rawTag.replace('星系', '');
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 【不要回答！】结算！【${broadcaster.nickname}】亮出【${pb.card.name}】，回应者【${responder.nickname}】的模糊坐标暴露：【${vagueZone}】！`,
      type: 'alert',
    });
    room.pendingBroadcast = null;
    room.phase = 'action';
    return;
  }

  if (respInfo.isEmptyResponse) {
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 广播结算：【${broadcaster.nickname}】亮出【${pb.card.name}】，【${responder.nickname}】为空牌回应（双方能量 +0，不补牌）。`,
      type: 'alert',
    });
  } else {
    // 从回应者手牌移除该牌并明置
    const rCardIdx = responder.hand.findIndex((c) => c.id === respInfo.card.id);
    if (rCardIdx !== -1) {
      responder.hand.splice(rCardIdx, 1);
    }
    responder.revealedBroadcasts.push(respInfo.card);

    const bIntent = pb.card.intent; // 'coop' | 'disguise'
    const rIntent = respInfo.card.intent;

    let bGain = 0;
    let rGain = 0;
    if (bIntent === 'coop' && rIntent === 'coop') {
      bGain = 3;
      rGain = 3;
    } else if (bIntent === 'disguise' && rIntent === 'coop') {
      bGain = 6;
      rGain = 0;
    } else if (bIntent === 'coop' && rIntent === 'disguise') {
      bGain = 0;
      rGain = 6;
    }

    broadcaster.energy += bGain;
    responder.energy += rGain;

    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `📡 广播亮牌结算！【${broadcaster.nickname}】(${pb.card.name}, +${bGain}能量) vs 【${responder.nickname}】(${respInfo.card.name}, +${rGain}能量)！`,
      type: 'alert',
    });

    // 当玩家面前明置的伪装广播牌达到 3 张时，向全宇宙公布其模糊坐标
    for (const [p, intent] of [
      [broadcaster, bIntent],
      [responder, rIntent],
    ]) {
      if (intent === 'disguise') {
        const disguiseCount = p.revealedBroadcasts.filter((c) => c.intent === 'disguise').length;
        if (disguiseCount >= 3) {
          const rawTag = STAR_METADATA[p.starId]?.tag || '未知';
          const vagueZone = rawTag.replace('星系', '');
          addChatMessage(room, {
            senderName: '系统',
            senderRole: 'system',
            text: `🚨 【猜疑链反噬】【${p.nickname}】面前已累计亮出 ${disguiseCount} 张伪装广播牌，信号特征暴露，模糊坐标公布：【${vagueZone}】！`,
            type: 'alert',
          });
        }
      }
    }
  }

  room.pendingBroadcast = null;
  room.phase = 'action';
}

export function respondDeterrence(room, playerId, { action, cardId, targetStar }) {
  const pd = room.pendingDeterrence;
  if (!pd) return { error: '当前没有威慑平衡事件' };

  if (room.phase === 'deterrence_defender') {
    if (playerId !== pd.defenderId) return { error: '只有被打击方可以回应威慑平衡' };
    const defender = room.players.find((p) => p.id === pd.defenderId);

    if (action === 'decline') {
      // 不反击，直接发射原打击
      const attacker = room.players.find((p) => p.id === pd.attackerId);
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `⚠️ 【${defender.nickname}】放弃威慑反击，原打击继续发射！`,
        type: 'system',
      });
      room.pendingDeterrence = null;
      room.phase = 'action';
      enqueueStrike(room, attacker, pd.strikeCard, pd.targetStar, false, pd.targetPlayerId);
      return { ok: true };
    }

    if (action === 'counter') {
      const card = defender.hand.find((c) => c.id === cardId && c.category === 'strike');
      if (!card) return { error: '请选择手中有效的打击牌进行威慑亮牌' };
      const tStar = card.strikeType === 'tech_lock' ? null : Number(targetStar);
      if (tStar !== null && (!STAR_METADATA[tStar] || room.clearedStars.includes(tStar))) {
        return { error: '请选择有效的未清除反击目标星系（1~9）' };
      }
      const counterEffectiveCost = getEffectiveCardCost(room, card);
      if (defender.energy < counterEffectiveCost) {
        return { error: `能量不足以启动该反击牌（需要 ${counterEffectiveCost}，当前 ${defender.energy}）` };
      }
      pd.defenderDeclaredCard = card;
      pd.defenderTargetStar = tStar;
      room.phase = 'deterrence_attacker';
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `⚡ 【${defender.nickname}】已宣告反击打击（反击牌与目标保密）！请【${pd.attackerName}】决定是否妥协！`,
        type: 'alert',
      });
      return { ok: true };
    }
  }

  if (room.phase === 'deterrence_attacker') {
    if (playerId !== pd.attackerId) return { error: '只有打击发起方可以决定是否妥协' };
    const attacker = room.players.find((p) => p.id === pd.attackerId);
    const defender = room.players.find((p) => p.id === pd.defenderId);

    if (action === 'compromise') {
      room.pendingDeterrence = null;
      finalizeGameEnd(room, 'deterrence', {
        type: 'joint',
        winners: [
          { id: attacker.id, nickname: attacker.nickname, starId: attacker.starId },
          { id: defender.id, nickname: defender.nickname, starId: defender.starId },
        ],
        message: `🕊️ 威慑平衡达成！【${attacker.nickname}】与【${defender.nickname}】选择妥协，达成共同胜利！`,
      });
      return { ok: true };
    }

    if (action === 'proceed') {
      const counterCard = pd.defenderDeclaredCard;
      room.pendingDeterrence = null;
      room.phase = 'action';
      addChatMessage(room, {
        senderName: '系统',
        senderRole: 'system',
        text: `🔥 【${attacker.nickname}】拒绝妥协，双方进入相互毁灭打击流程！`,
        type: 'alert',
      });
      enqueueStrike(room, attacker, pd.strikeCard, pd.targetStar, false, pd.targetPlayerId);
      const counterCost = counterCard ? getEffectiveCardCost(room, counterCard) : 0;
      if (counterCard && defender.energy >= counterCost) {
        const cIdx = defender.hand.findIndex((c) => c.id === counterCard.id);
        if (cIdx !== -1) {
          defender.hand.splice(cIdx, 1);
          room.discardPile.push(counterCard);
        }
        defender.energy -= counterCost;
        if (counterCard.strikeType === 'tech_lock') {
          enqueueStrike(room, defender, counterCard, null, true, attacker.id);
        } else {
          enqueueStrike(room, defender, counterCard, pd.defenderTargetStar || attacker.starId, true);
        }
      }
      return { ok: true };
    }
  }

  return { error: '无效的威慑平衡操作' };
}

export function respondAlliance(room, playerId, accept) {
  const pa = room.pendingAlliance;
  if (room.phase !== 'alliance_response' || !pa) {
    return { error: '当前没有待回应的结盟申请' };
  }
  if (playerId !== pa.targetId) {
    return { error: '只有被申请结盟的玩家才能回应' };
  }
  const initiator = room.players.find((p) => p.id === pa.initiatorId);
  const target = room.players.find((p) => p.id === pa.targetId);
  room.pendingAlliance = null;
  room.phase = 'action';

  if (!accept) {
    if (initiator) {
      initiator.energy += pa.effectiveCost;
      initiator.hand.push(pa.card);
    }
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🙅 【${target?.nickname || pa.targetName}】拒绝了【${initiator?.nickname || pa.initiatorName}】的结盟申请，卡牌与能量已退回。`,
      type: 'system',
    });
    return { ok: true };
  }

  if (!target || !target.alive || !initiator || !initiator.alive) {
    return { error: '玩家状态异常，结盟失败' };
  }
  if (target.energy < 2) {
    initiator.energy += pa.effectiveCost;
    initiator.hand.push(pa.card);
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `⚠️ 【${target.nickname}】同意结盟但能量不足 2 点，结盟失败！已退回【${initiator.nickname}】的卡牌与能量。`,
      type: 'system',
    });
    return { error: '你的能量不足 2 点，结盟失败' };
  }

  target.energy -= 2;
  room.discardPile.push(pa.card);
  initiator.allyId = target.id;
  target.allyId = initiator.id;
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🤝 【${initiator.nickname}】与【${target.nickname}】正式永结同盟！双方互相公开坐标与手牌。`,
    type: 'alert',
  });
  return { ok: true };
}

export function breakAlliance(room, playerId) {
  if (room.status !== 'playing') {
    return { error: '游戏未在进行中' };
  }
  const player = room.players.find((p) => p.id === playerId && p.alive);
  if (!player || !player.allyId) {
    return { error: '你当前没有盟友' };
  }
  const ally = room.players.find((p) => p.id === player.allyId);
  player.allyId = null;
  if (ally) {
    ally.allyId = null;
  }
  player.energy += 2;
  if (
    room.pendingAllianceAction &&
    (room.pendingAllianceAction.initiatorId === player.id ||
      room.pendingAllianceAction.targetId === player.id)
  ) {
    room.pendingAllianceAction = null;
    if (room.phase === 'alliance_action_response') {
      room.phase = 'action';
    }
  }
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `💔 【${player.nickname}】单方面解除了与【${ally ? ally.nickname : '未知'}】的同盟关系，获得 2 点能量！`,
    type: 'alert',
  });
  return { ok: true };
}

export function requestAllianceSwap(room, playerId, myCardId, targetCardId) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可发起盟友换牌' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '只能在自己回合内向盟友发起换牌' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动' };
  }
  if (!current.allyId) {
    return { error: '你当前没有盟友' };
  }
  if (current.allianceActionUsedThisTurn) {
    return { error: '本回合已使用过盟友交互（换牌或转移能量）' };
  }
  const ally = room.players.find((p) => p.id === current.allyId && p.alive);
  if (!ally) {
    return { error: '盟友不存在或已淘汰' };
  }
  const myCard = current.hand.find((c) => c.id === myCardId);
  const targetCard = ally.hand.find((c) => c.id === targetCardId);
  if (!myCard || !targetCard) {
    return { error: '请选择双方手牌中有效的卡牌进行交换' };
  }

  room.phase = 'alliance_action_response';
  room.pendingAllianceAction = {
    type: 'swap',
    initiatorId: current.id,
    initiatorName: current.nickname,
    targetId: ally.id,
    targetName: ally.nickname,
    initiatorCardId: myCard.id,
    initiatorCardName: myCard.name,
    targetCardId: targetCard.id,
    targetCardName: targetCard.name,
  };
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🔄 【${current.nickname}】请求与盟友【${ally.nickname}】交换手牌，等待对方确认。`,
    type: 'system',
  });
  return { ok: true };
}

export function requestAllianceEnergy(room, playerId, amount) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可请求盟友转移能量' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '只能在自己回合内请求盟友转移能量' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动' };
  }
  if (!current.allyId) {
    return { error: '你当前没有盟友' };
  }
  if (current.allianceActionUsedThisTurn) {
    return { error: '本回合已使用过盟友交互（换牌或转移能量）' };
  }
  const qty = Number(amount);
  if (qty !== 1 && qty !== 2) {
    return { error: '只能请求转移 1 或 2 点能量' };
  }
  const ally = room.players.find((p) => p.id === current.allyId && p.alive);
  if (!ally) {
    return { error: '盟友不存在或已淘汰' };
  }
  if (hasActiveBlackDomain(current) || hasActiveBlackDomain(ally)) {
    return { error: '处于低光速黑洞状态的一方不能参与能量转移' };
  }
  if (ally.energy < qty) {
    return { error: `盟友能量不足 ${qty} 点` };
  }

  room.phase = 'alliance_action_response';
  room.pendingAllianceAction = {
    type: 'energy',
    initiatorId: current.id,
    initiatorName: current.nickname,
    targetId: ally.id,
    targetName: ally.nickname,
    amount: qty,
  };
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `⚡ 【${current.nickname}】请求盟友【${ally.nickname}】向自己转移 ${qty} 点能量，等待对方确认。`,
    type: 'system',
  });
  return { ok: true };
}

export function respondAllianceAction(room, playerId, accept) {
  const paa = room.pendingAllianceAction;
  if (room.phase !== 'alliance_action_response' || !paa) {
    return { error: '当前没有待回应的盟友交互请求' };
  }
  if (playerId !== paa.targetId) {
    return { error: '只有被请求的盟友可以回应' };
  }
  const initiator = room.players.find((p) => p.id === paa.initiatorId);
  const target = room.players.find((p) => p.id === paa.targetId);
  room.pendingAllianceAction = null;
  room.phase = 'action';

  if (!accept) {
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🙅 【${target?.nickname || paa.targetName}】拒绝了盟友【${initiator?.nickname || paa.initiatorName}】的${paa.type === 'swap' ? '换牌' : '转移能量'}请求。`,
      type: 'system',
    });
    return { ok: true };
  }

  if (!initiator || !initiator.alive || !target || !target.alive || initiator.allyId !== target.id) {
    return { error: '同盟状态已失效' };
  }

  if (paa.type === 'swap') {
    const iIdx = initiator.hand.findIndex((c) => c.id === paa.initiatorCardId);
    const tIdx = target.hand.findIndex((c) => c.id === paa.targetCardId);
    if (iIdx === -1 || tIdx === -1) {
      return { error: '待交换的卡牌已不存在' };
    }
    const iCard = initiator.hand[iIdx];
    const tCard = target.hand[tIdx];
    initiator.hand[iIdx] = tCard;
    target.hand[tIdx] = iCard;
    initiator.allianceActionUsedThisTurn = true;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🔄 【${initiator.nickname}】与盟友【${target.nickname}】完成了一次手牌交换！`,
      type: 'system',
    });
    return { ok: true };
  }

  if (paa.type === 'energy') {
    if (hasActiveBlackDomain(initiator) || hasActiveBlackDomain(target)) {
      return { error: '处于低光速黑洞状态的一方不能参与能量转移' };
    }
    if (target.energy < paa.amount) {
      return { error: '你的能量不足，无法转移' };
    }
    target.energy -= paa.amount;
    initiator.energy += paa.amount;
    initiator.allianceActionUsedThisTurn = true;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `⚡ 【${target.nickname}】同意向盟友【${initiator.nickname}】转移了 ${paa.amount} 点能量！`,
      type: 'system',
    });
    return { ok: true };
  }

  return { error: '未知盟友交互类型' };
}

export function requestPeace(room, playerId) {
  if (room.status !== 'playing' || room.phase !== 'action' || room.pendingDeterrence) {
    return { error: '当前阶段不可发起和谈' };
  }
  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length !== 2) {
    return { error: '仅剩 2 名存活玩家且未触发威慑平衡时才可发起和谈' };
  }
  const initiator = alivePlayers.find((p) => p.id === playerId);
  if (!initiator) {
    return { error: '只有存活玩家可以发起和谈' };
  }
  const target = alivePlayers.find((p) => p.id !== playerId);
  room.phase = 'peace_response';
  room.pendingPeace = {
    initiatorId: initiator.id,
    initiatorName: initiator.nickname,
    targetId: target.id,
    targetName: target.nickname,
  };
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🕊️ 【${initiator.nickname}】向【${target.nickname}】发起了和谈请求，等待对方回应！`,
    type: 'alert',
  });
  return { ok: true };
}

export function synthesizeStrike(room, playerId, discardCardId) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可进行残局武器研发' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '只能在自己回合内使用' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动' };
  }
  if (room.roundNumber === 1) {
    return { error: '第 1 轮不可使用' };
  }
  const alivePlayers = room.players.filter((p) => p.alive);
  if (alivePlayers.length !== 2) {
    return { error: '仅剩 2 名存活玩家时才可使用残局武器研发' };
  }
  if (current.strikeSynthesisUsedThisTurn) {
    return { error: '本回合已使用过残局武器研发' };
  }
  if (current.energy < 2) {
    return { error: '能量不足 2 点' };
  }
  const dIdx = current.hand.findIndex((c) => c.id === discardCardId);
  if (dIdx === -1) {
    return { error: '请选择手中 1 张有效的卡牌作为弃置代价' };
  }

  let sourcePile = room.deck;
  let strikeIndices = [];
  for (let i = 0; i < room.deck.length; i++) {
    if (room.deck[i].category === 'strike') strikeIndices.push(i);
  }
  if (strikeIndices.length === 0) {
    sourcePile = room.discardPile;
    for (let i = 0; i < room.discardPile.length; i++) {
      if (room.discardPile[i].category === 'strike') strikeIndices.push(i);
    }
  }
  if (strikeIndices.length === 0) {
    return { error: '牌库与弃牌堆中当前没有可用的打击牌' };
  }

  const pickedIdx = strikeIndices[Math.floor(Math.random() * strikeIndices.length)];
  const [drawnStrike] = sourcePile.splice(pickedIdx, 1);

  current.energy -= 2;
  const [discarded] = current.hand.splice(dIdx, 1);
  room.discardPile.push(discarded);
  current.hand.push(drawnStrike);
  current.strikeSynthesisUsedThisTurn = true;

  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `⚔️ 【${current.nickname}】触发 2 人残局【武器研发】（消耗 2⚡ + 弃 1 牌），随机抽取了 1 张打击牌！`,
    type: 'alert',
  });
  return { ok: true };
}

export function respondPeace(room, playerId, accept) {
  const pp = room.pendingPeace;
  if (room.phase !== 'peace_response' || !pp) {
    return { error: '当前没有待回应的和谈请求' };
  }
  if (playerId !== pp.targetId) {
    return { error: '只有被邀请方可以回应和谈' };
  }
  const initiator = room.players.find((p) => p.id === pp.initiatorId);
  const target = room.players.find((p) => p.id === pp.targetId);
  room.pendingPeace = null;

  if (!accept) {
    room.phase = 'action';
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `⚔️ 【${target?.nickname || pp.targetName}】拒绝了和谈，黑暗森林战争继续！`,
      type: 'alert',
    });
    return { ok: true };
  }

  finalizeGameEnd(room, 'peace', {
    type: 'joint',
    winners: [
      { id: initiator.id, nickname: initiator.nickname, starId: initiator.starId },
      { id: target.id, nickname: target.nickname, starId: target.starId },
    ],
    message: `🕊️ 和谈达成！【${initiator.nickname}】与【${target.nickname}】握手言和，达成共同胜利！`,
  });
  return { ok: true };
}

export function demolishBuilding(room, playerId, buildingId) {
  if (room.status !== 'playing' || room.phase !== 'action') {
    return { error: '当前阶段不可拆除建筑' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { error: '只能在自己回合内拆除建筑' };
  }
  if (room.blackDomainDemolishedThisTurn) {
    return { error: '本回合已主动拆除低光速黑洞，不能进行其他行动，请结束回合' };
  }
  const bIdx = current.buildings.findIndex((b) => b.id === buildingId);
  if (bIdx === -1) return { error: '未找到该建筑' };
  const targetBld = current.buildings[bIdx];

  if (targetBld.templateId === 'bld_black_domain') {
    if (targetBld.blackDomainStatus === 'removing') {
      return { error: '低光速黑洞已经在拆除中，将在下回合初正式解除' };
    }
    if (room.cardsPlayedThisTurn > 0 || (room.discardsThisTurn || 0) > 0) {
      return { error: '拆除【低光速黑洞】的当回合不能进行其他行动，请下回合再拆除' };
    }
    targetBld.blackDomainStatus = 'removing';
    room.blackDomainDemolishedThisTurn = true;
    addChatMessage(room, {
      senderName: '系统',
      senderRole: 'system',
      text: `🔧 【${current.nickname}】开始拆除【低光速黑洞】（不返还能量，本回合不可进行其他行动，下一回合初正式解除）。`,
      type: 'alert',
    });
    return { ok: true };
  }

  const [removed] = current.buildings.splice(bIdx, 1);
  room.discardPile.push(...stripHidden([removed]));
  const refund = Math.floor(removed.cost / 2);
  current.energy += refund;
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `🔧 【${current.nickname}】主动拆除了【${removed.name}】，回收 ${refund} 能量。`,
    type: 'system',
  });
  return { ok: true };
}

// 主持人上帝视角纠错操作
export function gmAdjustEnergy(room, targetPlayerId, delta) {
  const p = room.players.find((x) => x.id === targetPlayerId);
  if (!p) return { error: '玩家不存在' };
  p.energy = Math.max(0, p.energy + Number(delta));
  addChatMessage(room, {
    senderName: '主持人纠错',
    senderRole: 'system',
    text: `🛠️ 主持人调整了【${p.nickname}】的能量（${delta >= 0 ? '+' : ''}${delta}，当前 ${p.energy}）。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmForceDraw(room, targetPlayerId, count = 1) {
  const p = room.players.find((x) => x.id === targetPlayerId);
  if (!p) return { error: '玩家不存在' };
  const drawn = drawCards(room, p, count);
  addChatMessage(room, {
    senderName: '主持人纠错',
    senderRole: 'system',
    text: `🛠️ 主持人令【${p.nickname}】强制摸了 ${drawn.length} 张牌。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmForceDiscard(room, targetPlayerId, cardId = null) {
  const p = room.players.find((x) => x.id === targetPlayerId);
  if (!p) return { error: '玩家不存在' };
  if (p.hand.length === 0) return { error: '该玩家手牌为空' };
  let idx = cardId ? p.hand.findIndex((c) => c.id === cardId) : p.hand.length - 1;
  if (idx === -1) idx = 0;
  const [discarded] = p.hand.splice(idx, 1);
  room.discardPile.push(discarded);
  addChatMessage(room, {
    senderName: '主持人纠错',
    senderRole: 'system',
    text: `🛠️ 主持人强制弃置了【${p.nickname}】的 1 张手牌。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmToggleEliminate(room, targetPlayerId) {
  const p = room.players.find((x) => x.id === targetPlayerId);
  if (!p) return { error: '玩家不存在' };
  p.alive = !p.alive;
  addChatMessage(room, {
    senderName: '主持人纠错',
    senderRole: 'system',
    text: `🛠️ 主持人将【${p.nickname}】标记为 ${p.alive ? '存活' : '淘汰'}。`,
    type: 'alert',
  });
  if (!p.alive && !checkVictoryCondition(room)) resumeAfterEliminatedTurn(room);
  return { ok: true };
}

export function gmSwitchRole(room, targetId, targetRole) {
  if (room.status === 'playing') {
    return { error: '游戏进行中不可更改用户身份（请先结束或重置对局）' };
  }
  if (targetRole !== 'player' && targetRole !== 'spectator') {
    return { error: '无效的目标身份' };
  }

  if (targetRole === 'spectator') {
    const pIdx = room.players.findIndex((p) => p.id === targetId);
    if (pIdx === -1) return { error: '未找到该玩家' };
    if (room.players[pIdx].isBot) return { error: '请从 AI 玩家面板移除 Bot' };
    const [p] = room.players.splice(pIdx, 1);
    room.spectators.push({
      id: p.id,
      sessionId: p.sessionId,
      nickname: p.nickname,
      socketId: p.socketId,
      connected: p.connected,
    });
    addChatMessage(room, {
      senderName: '主持人控制台',
      senderRole: 'system',
      text: `🛠️ 主持人将【${p.nickname}】的身份更改为【观众】。`,
      type: 'system',
    });
    return { ok: true };
  }

  // targetRole === 'player'
  const sIdx = room.spectators.findIndex((s) => s.id === targetId);
  if (sIdx === -1) return { error: '未找到该观众' };
  if (room.players.length >= 9) {
    return { error: '玩家席位已满（最多 9 人）' };
  }
  const [s] = room.spectators.splice(sIdx, 1);
  room.players.push({
    id: s.id,
    sessionId: s.sessionId,
    nickname: s.nickname,
    socketId: s.socketId,
    connected: s.connected,
    starId: null,
    energy: INITIAL_ENERGY,
    hand: [],
    buildings: [],
    revealedBroadcasts: [],
    alive: true,
  });
  addChatMessage(room, {
    senderName: '主持人控制台',
    senderRole: 'system',
    text: `🛠️ 主持人将【${s.nickname}】的身份更改为【玩家】。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmRenameUser(room, targetId, newNickname) {
  const validation = validateUserId(newNickname);
  if (validation.error) return { error: validation.error };
  const cleanName = validation.id;

  if (isUserIdTaken(room, cleanName, null, targetId)) {
    return { error: `用户 ID "${cleanName}" 已被占用，请使用其他 ID` };
  }

  let target = null;
  if (room.host && room.host.id === targetId) target = room.host;
  if (!target) target = room.players.find((p) => p.id === targetId);
  if (!target) target = room.spectators.find((s) => s.id === targetId);
  if (!target) return { error: '未找到目标用户' };

  const oldName = target.nickname;
  target.nickname = cleanName;
  addChatMessage(room, {
    senderName: '主持人控制台',
    senderRole: 'system',
    text: `🛠️ 主持人将用户 ID【${oldName}】修改为【${cleanName}】。`,
    type: 'system',
  });
  return { ok: true };
}

export function playerRenameSelf(room, playerId, newNickname) {
  const validation = validateUserId(newNickname);
  if (validation.error) return { error: validation.error };
  const cleanName = validation.id;

  if (isUserIdTaken(room, cleanName, null, playerId)) {
    return { error: `用户 ID "${cleanName}" 已被占用，请使用其他 ID` };
  }

  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { error: '玩家不存在' };

  const oldName = player.nickname;
  if (oldName === cleanName) return { ok: true };
  player.nickname = cleanName;
  addChatMessage(room, {
    senderName: '系统',
    senderRole: 'system',
    text: `✏️ 玩家【${oldName}】将代号更改为【${cleanName}】。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmHandleApproval(room, requestId, approve) {
  const idx = room.pendingRequests.findIndex((r) => r.id === requestId);
  if (idx === -1) return { error: '该申请已失效或已处理' };
  const [req] = room.pendingRequests.splice(idx, 1);

  if (!approve) {
    return { ok: true, approved: false, targetSocketId: req.socketId, nickname: req.nickname };
  }

  const admitRes = admitUserToRoom(room, {
    socketId: req.socketId,
    sessionId: req.sessionId,
    nickname: req.nickname,
    role: req.role,
  });
  return {
    ok: true,
    approved: true,
    targetSocketId: req.socketId,
    forcedSpectator: admitRes.forcedSpectator,
    role: admitRes.role,
  };
}

export function gmToggleApproval(room) {
  room.requireApproval = !room.requireApproval;
  addChatMessage(room, {
    senderName: '主持人控制台',
    senderRole: 'system',
    text: `🛡️ 主持人已${room.requireApproval ? '开启' : '关闭'}入房审批验证。`,
    type: 'system',
  });
  return { ok: true };
}

export function gmChangePassword(room, newPassword) {
  if (typeof newPassword !== 'string' || newPassword.length < 4 || newPassword.length > 32) {
    return { error: '新密码长度需在 4~32 个字符之间' };
  }
  if (/\s/.test(newPassword)) {
    return { error: '密码不可包含空格或空白字符' };
  }
  room.gmPassword = newPassword;
  addChatMessage(room, {
    senderName: '主持人控制台',
    senderRole: 'system',
    text: '🔐 主持人已更新房间主持人密码。',
    type: 'system',
  });
  return { ok: true };
}

export function gmEndGame(room) {
  if (room.status !== 'playing') {
    return { error: '当前没有正在进行的对局' };
  }
  room.pendingBroadcast = null;
  room.pendingDeterrence = null;
  finalizeGameEnd(room, 'manual', {
    type: 'manual',
    winners: [],
    message: '🏁 主持人已手动结束本局游戏，进入复盘阶段！所有星系坐标与剩余手牌已公开，大家可在公共频道复盘交流。',
  });
  return { ok: true };
}

/**
 * 核心安全过滤：严格按角色分发状态，绝不向非主持人泄露他人秘密坐标或手牌！
 */
export function getClientView(room, client, { includeChat = false } = {}) {
  const isHost = client.role === 'host';
  const isEnded = room.status === 'ended';
  const currentPlayer = getCurrentPlayer(room);

  const filteredPlayers = room.players.map((p) => {
    const isSelf = client.role === 'player' && client.id === p.id;
    const isAlly = client.role === 'player' && Boolean(p.allyId && p.allyId === client.id);
    const canSeeSecret = isHost || isSelf || isEnded;
    const canSeeAllySecret = canSeeSecret || isAlly;

    const visibleBuildings = (p.buildings || []).map((b) => {
      if (!canSeeSecret && b.hidden) {
        return {
          id: b.id,
          name: '暗置造物',
          cost: '?',
          hidden: true,
          dependsOnStar: false,
          description: '受面壁者计划掩护的未知建造牌，直到被毁灭前对其他玩家保密。',
        };
      }
      return b;
    });

    return {
      id: p.id,
      nickname: p.nickname,
      connected: p.connected,
      alive: p.alive,
      energy: p.energy,
      handCount: p.hand.length,
      isBot: Boolean(p.isBot),
      points: isHost && !p.isBot ? getPointsBalance(p.nickname) : undefined,
      profileSkin: p.isBot ? null : getPublicProfileSkin(p.nickname),
      buildings: visibleBuildings,
      revealedBroadcasts: p.revealedBroadcasts,
      techLockTurns: p.techLockTurns || 0,
      wallfacerStacks: p.wallfacerStacks || 0,
      pendingHiddenBuilding: canSeeSecret ? Boolean(p.pendingHiddenBuilding) : false,
      blackDomainActive: hasActiveBlackDomain(p),
      allyId: p.allyId || null,
      allianceActionUsedThisTurn: isSelf ? Boolean(p.allianceActionUsedThisTurn) : false,
      strikeSynthesisUsedThisTurn: isSelf ? Boolean(p.strikeSynthesisUsedThisTurn) : false,
      // 秘密信息严格过滤（盟友之间互相公开坐标和所有手牌）
      starId: canSeeAllySecret ? p.starId : null,
      hand: canSeeAllySecret ? p.hand : undefined,
    };
  });

  const filteredStrikes = room.inTransitStrikes.map((s) => {
    const hideCounterDetails = s.secretCounter && !isHost && !isEnded && client.id !== s.attackerId;
    const base = {
      id: s.id,
      attackerId: s.attackerId,
      attackerName: s.attackerName,
      cardName: hideCounterDetails ? '秘密反击' : s.cardName,
      levelValue: hideCounterDetails ? null : s.levelValue,
      strikeType: hideCounterDetails ? 'secret' : s.strikeType,
      targetStar: hideCounterDetails ? null : s.targetStar,
    };
    if (isHost || isEnded) {
      base.totalDistance = s.totalDistance;
      base.remainingRounds = s.remainingRounds;
    }
    return base;
  });

  let filteredBroadcast = null;
  if (room.pendingBroadcast) {
    const pb = room.pendingBroadcast;
    const isBroadcaster = client.id === pb.broadcasterId;
    const isEligibleSelf = pb.eligiblePlayerIds.includes(client.id);
    const mustRespondSelf = pb.mustRespondPlayerIds.includes(client.id);
    const selfResp = pb.responses[client.id];

    // 只向发起者暴露“实际回应了”的玩家；仅主持人可见全部范围内玩家状态
    const visibleResponders = pb.eligiblePlayerIds
      .filter((pid) => {
        if (isHost) return true;
        if (isBroadcaster && room.phase === 'broadcast_select') {
          const resp = pb.responses[pid];
          return resp && !resp.declined;
        }
        return false;
      })
      .map((pid) => {
        const pObj = room.players.find((x) => x.id === pid);
        const resp = pb.responses[pid];
        return {
          playerId: pid,
          nickname: pObj ? pObj.nickname : '未知',
          answered: Boolean(resp),
          declined: resp ? resp.declined : false,
          isEmptyResponse: isHost && resp ? resp.isEmptyResponse : false,
        };
      });

    filteredBroadcast = {
      broadcasterId: pb.broadcasterId,
      broadcasterName: pb.broadcasterName,
      targetStar: pb.targetStar,
      rangeValue: pb.rangeValue,
      isEligibleSelf,
      mustRespondSelf,
      selfAnswered: Boolean(selfResp),
      // 只有发起者或主持人能看到发起广播牌详情
      card: isHost || isBroadcaster ? pb.card : null,
      respondersStatus: visibleResponders,
    };
  }

  let filteredDeterrence = null;
  if (room.pendingDeterrence) {
    const pd = room.pendingDeterrence;
    filteredDeterrence = {
      attackerId: pd.attackerId,
      attackerName: pd.attackerName,
      defenderId: pd.defenderId,
      defenderName: pd.defenderName,
      targetStar: pd.targetStar,
      targetPlayerId: pd.targetPlayerId,
      strikeCardName: pd.strikeCard.name,
      strikeLevel: pd.strikeCard.levelValue,
      defenderCountered: Boolean(pd.defenderDeclaredCard),
      defenderDeclaredCardName: isHost && pd.defenderDeclaredCard ? pd.defenderDeclaredCard.name : null,
      defenderDeclaredCost: isHost && pd.defenderDeclaredCard ? pd.defenderDeclaredCard.cost : null,
    };
  }

  let filteredSwordholder = null;
  if (room.pendingSwordholder) {
    const ps = room.pendingSwordholder;
    filteredSwordholder = {
      defenderId: ps.defenderId,
      defenderName: ps.defenderName,
      targetStar: ps.targetStar,
      candidates: ps.candidates.map((c) => ({
        id: c.id,
        nickname: c.nickname,
      })),
    };
  }

  return {
    roomId: room.roomId,
    self: {
      role: client.role,
      id: client.id,
      nickname: client.nickname,
    },
    status: room.status,
    phase: room.phase,
    roundNumber: room.roundNumber,
    currentPlayerId: currentPlayer ? currentPlayer.id : null,
    turnActionMode: room.turnActionMode,
    cardsPlayedThisTurn: room.cardsPlayedThisTurn,
    discardsThisTurn: room.discardsThisTurn || 0,
    maxDiscardsPerTurn: room.roundNumber === 1 ? 1 : MAX_DISCARD_PER_TURN,
    blackDomainDemolishedThisTurn: Boolean(room.blackDomainDemolishedThisTurn),
    currentEvent: room.currentEvent,
    nextRoundEventId: isHost ? room.nextRoundEventId : null,
    cosmicEvents: isHost ? COSMIC_EVENTS : [],
    deckCount: room.deck.length,
    excludeRevivalCards: room.excludeRevivalCards,
    discardCount: room.discardPile.length,
    destroyedStars: room.destroyedStars,
    revivedStars: room.revivedStars || [],
    clearedStars: room.clearedStars,
    host: room.host
      ? { nickname: room.host.nickname, connected: room.host.connected }
      : null,
    players: filteredPlayers,
    spectatorCount: room.spectators.filter((s) => s.connected).length,
    spectators: isHost
      ? room.spectators.map((s) => ({
          id: s.id,
          nickname: s.nickname,
          connected: s.connected,
          points: getPointsBalance(s.nickname),
        }))
      : [],
    requireApproval: room.requireApproval,
    pendingRequests: isHost ? room.pendingRequests : [],
    inTransitStrikes: filteredStrikes,
    pendingBroadcast: filteredBroadcast,
    pendingDeterrence: filteredDeterrence,
    pendingSwordholder: filteredSwordholder,
    pendingAlliance: room.pendingAlliance
      ? {
          initiatorId: room.pendingAlliance.initiatorId,
          initiatorName: room.pendingAlliance.initiatorName,
          targetId: room.pendingAlliance.targetId,
          targetName: room.pendingAlliance.targetName,
        }
      : null,
    pendingAllianceAction: room.pendingAllianceAction
      ? {
          type: room.pendingAllianceAction.type,
          initiatorId: room.pendingAllianceAction.initiatorId,
          initiatorName: room.pendingAllianceAction.initiatorName,
          targetId: room.pendingAllianceAction.targetId,
          targetName: room.pendingAllianceAction.targetName,
          initiatorCardId: room.pendingAllianceAction.initiatorCardId,
          initiatorCardName: room.pendingAllianceAction.initiatorCardName,
          targetCardId: room.pendingAllianceAction.targetCardId,
          targetCardName: room.pendingAllianceAction.targetCardName,
          amount: room.pendingAllianceAction.amount,
        }
      : null,
    pendingPeace: room.pendingPeace,
    winnerInfo: room.winnerInfo,
    music: room.music,
    ...(includeChat ? { chatMessages: room.chatMessages } : {}),
  };
}

// ===== 公共音乐播放器逻辑 =====
function getCurrentMusicPosition(music) {
  if (!music.isPlaying) return music.position || 0;
  return (music.position || 0) + Math.max(0, (Date.now() - (music.updatedAt || Date.now())) / 1000);
}

export function musicAddTrack(room, client, track) {
  const songId = String(track?.songId || '').trim();
  if (!/^\d{1,32}$/.test(songId)) {
    return { error: '无效的网易云歌曲 ID' };
  }
  const m = room.music;
  if (m.queue.some((t) => t.songId === songId)) {
    return { error: '队列中已存在该歌曲，不可重复添加' };
  }
  const item = {
    id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    songId,
    title: String(track.title || `网易云歌曲 #${songId}`).trim().slice(0, 120) || `网易云歌曲 #${songId}`,
    artist: String(track.artist || '未知歌手').trim().slice(0, 80) || '未知歌手',
    album: String(track.album || '').trim().slice(0, 80),
    duration: Math.max(0, Number(track.duration) || 0),
    cover: typeof track.cover === 'string' && /^https?:\/\//i.test(track.cover) ? track.cover : '',
    src: typeof track.src === 'string' && /^https?:\/\//i.test(track.src) ? track.src : '',
    addedById: client.id,
    addedByName: client.nickname,
    addedByRole: client.role,
    addedAt: Date.now(),
  };
  const queue = [...m.queue, item];
  if (!saveMusicPlaylist(room.roomId, queue, m.mode)) return { error: '无法保存房间歌单' };
  m.queue = queue;
  if (m.queue.length === 1) {
    m.currentIndex = 0;
    m.position = 0;
    m.updatedAt = Date.now();
  }
  return { ok: true, track: item };
}

export function musicRemoveTrack(room, client, trackId) {
  const m = room.music;
  const idx = m.queue.findIndex((t) => t.id === trackId);
  if (idx === -1) {
    return { error: '歌曲不存在或已被删除' };
  }
  const target = m.queue[idx];
  if (client.role !== 'host' && target.addedById !== client.id) {
    return { error: '只能删除自己添加的歌曲' };
  }
  const queue = m.queue.filter((_, index) => index !== idx);
  if (!saveMusicPlaylist(room.roomId, queue, m.mode)) return { error: '无法保存房间歌单' };
  m.queue = queue;
  if (m.queue.length === 0) {
    m.currentIndex = 0;
    m.isPlaying = false;
    m.position = 0;
    m.updatedAt = Date.now();
  } else if (idx < m.currentIndex) {
    m.currentIndex -= 1;
  } else if (idx === m.currentIndex) {
    if (m.currentIndex >= m.queue.length) {
      m.currentIndex = 0;
    }
    m.position = 0;
    m.updatedAt = Date.now();
  }
  return { ok: true };
}

export function musicTogglePlay(room, isPlaying) {
  const m = room.music;
  if (m.queue.length === 0) {
    m.isPlaying = false;
    m.position = 0;
    m.updatedAt = Date.now();
    return { error: '当前播放队列为空' };
  }
  m.position = getCurrentMusicPosition(m);
  m.isPlaying = typeof isPlaying === 'boolean' ? isPlaying : !m.isPlaying;
  m.updatedAt = Date.now();
  return { ok: true };
}

export function musicSeek(room, position) {
  const m = room.music;
  m.position = Math.max(0, Number(position) || 0);
  m.updatedAt = Date.now();
  return { ok: true };
}

export function musicPlayIndex(room, index) {
  const m = room.music;
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= m.queue.length) {
    return { error: '无效的歌曲索引' };
  }
  m.currentIndex = idx;
  m.position = 0;
  m.isPlaying = true;
  m.updatedAt = Date.now();
  return { ok: true };
}

export function musicStepTrack(room, dir) {
  const m = room.music;
  if (m.queue.length === 0) return { error: '当前播放队列为空' };
  if (m.mode === 'shuffle' && m.queue.length > 1) {
    let next = m.currentIndex;
    while (next === m.currentIndex) {
      next = Math.floor(Math.random() * m.queue.length);
    }
    m.currentIndex = next;
  } else {
    m.currentIndex = (m.currentIndex + dir + m.queue.length) % m.queue.length;
  }
  m.position = 0;
  m.isPlaying = true;
  m.updatedAt = Date.now();
  return { ok: true };
}

export function musicSetMode(room, mode) {
  if (!['all', 'one', 'shuffle'].includes(mode)) {
    return { error: '无效的播放模式' };
  }
  if (!saveMusicPlaylist(room.roomId, room.music.queue, mode)) return { error: '无法保存房间歌单' };
  room.music.mode = mode;
  return { ok: true };
}

export function musicMoveTrack(room, trackId, direction) {
  const m = room.music;
  const idx = m.queue.findIndex((t) => t.id === trackId);
  if (idx === -1) return { error: '歌曲不存在' };
  const targetIdx = idx + (direction < 0 ? -1 : 1);
  if (targetIdx < 0 || targetIdx >= m.queue.length) return { ok: true };
  const curId = m.queue[m.currentIndex]?.id;
  const queue = [...m.queue];
  const [moved] = queue.splice(idx, 1);
  queue.splice(targetIdx, 0, moved);
  if (!saveMusicPlaylist(room.roomId, queue, m.mode)) return { error: '无法保存房间歌单' };
  m.queue = queue;
  if (curId) {
    const newCur = m.queue.findIndex((t) => t.id === curId);
    if (newCur !== -1) m.currentIndex = newCur;
  }
  return { ok: true };
}

export function musicClearQueue(room) {
  const m = room.music;
  if (!saveMusicPlaylist(room.roomId, [], m.mode)) return { error: '无法保存房间歌单' };
  m.queue = [];
  m.currentIndex = 0;
  m.isPlaying = false;
  m.position = 0;
  m.updatedAt = Date.now();
  return { ok: true };
}

export function musicTrackEnded(room, trackId) {
  const m = room.music;
  const cur = m.queue[m.currentIndex];
  if (!cur || cur.id !== trackId || !m.isPlaying) {
    return { ignored: true };
  }
  if (m.mode === 'one') {
    m.position = 0;
    m.updatedAt = Date.now();
  } else if (m.mode === 'shuffle' && m.queue.length > 1) {
    let next = m.currentIndex;
    while (next === m.currentIndex) {
      next = Math.floor(Math.random() * m.queue.length);
    }
    m.currentIndex = next;
    m.position = 0;
    m.updatedAt = Date.now();
  } else {
    m.currentIndex = (m.currentIndex + 1) % m.queue.length;
    m.position = 0;
    m.updatedAt = Date.now();
  }
  return { ok: true };
}


