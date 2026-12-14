import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import cors from 'cors';
import { createPartyGames } from './partyGames.js';
import { tsImport } from 'tsx/esm/api';
import { registerNovelAI } from './novelAI.js';
import { nsfwWallpaperCacheDir, populateNsfwWallpaperCache } from './nsfwWallpaperCache.js';

import { STAR_ADJACENCY, STAR_METADATA } from './constants.js';
import {
  getOrCreateRoom,
  getRoomsForPlayer,
  joinRoom,
  disconnectSocket,
  findClientBySocket,
  addChatMessage,
  flushUnsentChats,
  startGame,
  gmSetExcludeRevivalCards,
  resetGame,
  advanceTurn,
  resolveStrike,
  swapCards,
  discardCard,
  playCard,
  playerRenameSelf,
  demolishBuilding,
  respondBroadcast,
  selectBroadcastResponder,
  respondDeterrence,
  selectSwordholderTarget,
  respondAlliance,
  breakAlliance,
  requestAllianceSwap,
  requestAllianceEnergy,
  respondAllianceAction,
  requestPeace,
  respondPeace,
  synthesizeStrike,
  gmAdjustEnergy,
  gmForceDraw,
  gmForceDiscard,
  gmToggleEliminate,
  gmSwitchRole,
  gmRenameUser,
  gmHandleApproval,
  gmToggleApproval,
  gmChangePassword,
  gmScheduleEvent,
  gmEndGame,
  getClientView as getGameView,
  musicAddTrack,
  musicRemoveTrack,
  musicTogglePlay,
  musicSeek,
  musicPlayIndex,
  musicStepTrack,
  musicSetMode,
  musicMoveTrack,
  musicClearQueue,
  musicTrackEnded,
} from './gameState.js';
import { configureBot, configureBotApi, removeBot, scheduleBot, getBotConsole } from './aiBot.js';
import { searchNeteaseSongs, resolveNeteaseSong } from './musicService.js';
import {
  getStatsOverview,
  getShopData,
  buyCosmetic,
  drawTheme,
  equipCosmetic,
  adjustPlayerPoints,
  awardRoulettePoints,
  claimDailyCheckIn,
} from './statsService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const SERVICE_NAME = 'Dark Forest Online';
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: SERVICE_NAME });
});

app.get('/api/map', (_req, res) => {
  res.json({
    stars: STAR_METADATA,
    adjacency: STAR_ADJACENCY,
  });
});

app.get('/api/stats', (_req, res) => {
  try {
    res.json({ ok: true, ...getStatsOverview() });
  } catch (err) {
    res.status(500).json({ ok: false, error: '获取战绩统计失败' });
  }
});

app.get('/api/shop', (req, res) => {
  try {
    const nickname = String(req.query.nickname || '').trim();
    res.json({ ok: true, ...getShopData(nickname) });
  } catch (err) {
    res.status(500).json({ ok: false, error: '获取商城数据失败' });
  }
});

app.post('/api/shop/buy', (req, res) => {
  try {
    const { nickname, itemId } = req.body || {};
    const result = buyCosmetic(nickname, itemId);
    if (result.error) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    publishProfileSkin(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: '购买装扮失败' });
  }
});

app.post('/api/shop/theme-draw', (req, res) => {
  try {
    const { nickname, targetId, count, poolId, ageConfirmed } = req.body || {};
    const result = drawTheme(nickname, targetId, count, poolId, ageConfirmed);
    if (result.error) return res.status(400).json({ ok: false, error: result.error });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: '壁纸抽卡失败' });
  }
});

app.post('/api/shop/equip', (req, res) => {
  try {
    const { nickname, itemId } = req.body || {};
    const result = equipCosmetic(nickname, itemId);
    if (result.error) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    publishProfileSkin(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: '装备装扮失败' });
  }
});

app.get('/api/music/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ ok: true, songs: [] });
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 10));
    const songs = await searchNeteaseSongs(q, { page, limit });
    res.json({ ok: true, songs });
  } catch (err) {
    res.status(500).json({ ok: false, error: '搜歌服务暂时不可用' });
  }
});

app.get('/api/music/resolve', async (req, res) => {
  try {
    const input = String(req.query.input || '').trim();
    if (!input) return res.status(400).json({ ok: false, error: '请输入网易云歌曲链接或 ID' });
    const song = await resolveNeteaseSong(input);
    if (!song) {
      return res.status(400).json({ ok: false, error: '无法识别网易云歌曲链接或 ID' });
    }
    res.json({ ok: true, song });
  } catch (err) {
    res.status(500).json({ ok: false, error: '解析网易云链接失败' });
  }
});

app.use('/api/wallpapers/nsfw', express.static(nsfwWallpaperCacheDir, {
  maxAge: '7d',
  fallthrough: true,
}));
app.use('/api/wallpapers/nsfw', (_req, res) => {
  res.set('Cache-Control', 'no-store').status(404).end();
});

// 如果前端已构建，由 Express 直接托管静态资源（方便单端口一键启动与局域网手机访问）
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(
    express.static(clientDistPath, {
      maxAge: '7d',
      etag: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingInterval: 25000,
  pingTimeout: 60000,
  perMessageDeflate: {
    threshold: 1024,
  },
});

const { registerRoulette } = await tsImport('./roulette/index.ts', import.meta.url);

const socketToRoom = new Map();
registerRoulette(io, awardRoulettePoints, (socket) => {
  const roomCode = socketToRoom.get(socket.id);
  if (!roomCode) return null;
  const client = findClientBySocket(getOrCreateRoom(roomCode), socket.id);
  if (!client) return null;
  return { roomCode, userId: client.entity.id, nickname: client.entity.nickname, role: client.role };
});
const party = createPartyGames(io, (socket) => {
  const roomId = socketToRoom.get(socket.id);
  if (!roomId) return null;
  const room = getOrCreateRoom(roomId);
  const client = findClientBySocket(room, socket.id);
  return client ? { room, person: client.entity } : null;
});

function publishProfileSkin(result) {
  if (result.item.type !== 'profile') return;
  for (const room of getRoomsForPlayer(result.profile.nickname)) {
    broadcastRoomState(room);
  }
}

function getClientView(room, client) {
  const view = getGameView(room, client);
  if (client.role === 'host') view.aiBot = getBotConsole(room);
  return view;
}

function broadcastRoomState(room) {
  const unsentChats = flushUnsentChats(room);
  if (unsentChats.length > 0) {
    io.to(room.roomId).emit('chat_append', unsentChats);
  }
  if (room.host && room.host.connected && room.host.socketId) {
    io.sockets.sockets.get(room.host.socketId)?.emit(
      'state_update',
      getClientView(room, { role: 'host', id: room.host.id, nickname: room.host.nickname })
    );
  }
  for (const p of room.players) {
    if (p.connected && p.socketId) {
      io.to(p.socketId).emit(
        'state_update',
        getClientView(room, { role: 'player', id: p.id, nickname: p.nickname })
      );
    }
  }
  for (const s of room.spectators) {
    if (s.connected && s.socketId) {
      io.to(s.socketId).emit(
        'state_update',
        getClientView(room, { role: 'spectator', id: s.id, nickname: s.nickname })
      );
    }
  }
  scheduleBot(room, broadcastRoomState);
}

io.on('connection', (socket) => {
  party.register(socket);
  registerNovelAI(socket, () => {
    const id = socketToRoom.get(socket.id);
    if (!id) return null;
    const room = getOrCreateRoom(id);
    const client = findClientBySocket(room, socket.id);
    return client && { room, nickname: client.entity.nickname, role: client.role };
  }, party.publish);
  socket.on('join_room', (payload = {}, cb) => {
    const { roomId = 'default', sessionId, nickname, role, password } = payload || {};
    const cleanRoomId = (roomId || 'default').trim() || 'default';
    const room = getOrCreateRoom(cleanRoomId);
    const res = joinRoom(room, {
      socketId: socket.id,
      sessionId,
      nickname,
      role,
      password,
    });

    if (res.error) {
      if (cb) cb({ error: res.error });
      return;
    }

    socketToRoom.set(socket.id, cleanRoomId);
    socket.join(cleanRoomId);

    if (res.pendingApproval) {
      // 仅通知主持人更新待审批列表
      if (room.host && room.host.connected && room.host.socketId) {
        io.sockets.sockets.get(room.host.socketId)?.emit(
          'state_update',
          getClientView(room, { role: 'host', id: room.host.id, nickname: room.host.nickname })
        );
      }
      if (cb) {
        cb({
          ok: true,
          pendingApproval: true,
          requestId: res.request.id,
        });
      }
      return;
    }

    broadcastRoomState(room);
    party.publish(room);
    party.syncBoard(room, res.entity);
    socket.emit('chat_history', room.chatMessages);
    if (cb) {
      cb({
        ok: true,
        role: res.role,
        forcedSpectator: res.forcedSpectator,
        reconnected: res.reconnected,
      });
    }
  });

  socket.on('sync_state', (cb) => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return cb && cb({ error: '未加入房间' });
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client) return cb && cb({ error: '连接已失效' });
    socket.emit(
      'state_update',
      getClientView(room, { role: client.role, id: client.entity.id, nickname: client.entity.nickname })
    );
    party.publish(room);
    party.syncBoard(room, client.entity);
    socket.emit('chat_history', room.chatMessages);
    if (cb) cb({ ok: true });
  });

  socket.on('daily_check_in', (reply) => {
    if (typeof reply !== 'function') return;
    const roomId = socketToRoom.get(socket.id);
    const client = roomId && findClientBySocket(getOrCreateRoom(roomId), socket.id);
    if (!client) return reply({ error: '请先加入房间' });
    reply(claimDailyCheckIn(client.entity.nickname));
  });

  socket.on('cancel_join_request', () => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    const room = getOrCreateRoom(roomId);
    const idx = room.pendingRequests.findIndex((r) => r.socketId === socket.id);
    if (idx !== -1) {
      room.pendingRequests.splice(idx, 1);
      socketToRoom.delete(socket.id);
      if (room.host && room.host.connected && room.host.socketId) {
        io.sockets.sockets.get(room.host.socketId)?.emit(
          'state_update',
          getClientView(room, { role: 'host', id: room.host.id, nickname: room.host.nickname })
        );
      }
    }
  });

  socket.on('chat_message', (payload = {}, cb) => {
    const { text, imageUrl, asDanmaku } = payload || {};
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client) return;
    if (room.status !== 'playing') return cb?.({ error: '公屏仅在游戏进行中开放' });

    const cleanText = (text || '').trim().slice(0, 300);
    const safeImage =
      typeof imageUrl === 'string' && /^https:\/\/i\.postimg\.cc\/[a-zA-Z0-9_.\-/]+$/.test(imageUrl)
        ? imageUrl
        : null;

    if (!cleanText && !safeImage) {
      if (cb) cb({ error: '消息内容无效' });
      return;
    }

    const isHostDanmaku = client.role === 'host' && Boolean(asDanmaku) && Boolean(cleanText);
    const msg = addChatMessage(room, {
      senderName: client.entity.nickname,
      senderRole: client.role,
      text: isHostDanmaku ? `📢 [主持人] ${client.entity.nickname}: ${cleanText}` : cleanText,
      imageUrl: safeImage,
      type: isHostDanmaku ? 'alert' : 'chat',
    });
    flushUnsentChats(room);
    io.to(roomId).emit('chat_append', [msg]);
    if (cb) cb({ ok: true });
  });

  // ===== 主持人控制 =====
  const withHost = (handler) => (payload = {}, cb) => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return cb && cb({ error: '未加入房间' });
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client || client.role !== 'host') {
      return cb && cb({ error: '仅主持人可执行此操作' });
    }
    const res = handler(room, payload);
    if (res?.error) return cb && cb({ error: res.error });
    broadcastRoomState(room);
    if (cb) cb({ ok: true });
  };

  socket.on('gm_configure_ai_api', withHost(configureBotApi));
  socket.on('gm_configure_ai_bot', withHost(configureBot));
  socket.on('gm_remove_ai_bot', withHost(removeBot));
  socket.on('gm_start_game', withHost((room) => startGame(room)));
  socket.on('gm_set_exclude_revival_cards', withHost((room, { excludeRevivalCards }) =>
    gmSetExcludeRevivalCards(room, excludeRevivalCards)
  ));
  socket.on('gm_next_turn', withHost((room) => advanceTurn(room)));
  socket.on('gm_resolve_strike', withHost((room, { strikeId }) => resolveStrike(room, strikeId)));
  socket.on('gm_end_game', withHost((room) => gmEndGame(room)));
  socket.on('gm_reset_game', withHost((room) => resetGame(room)));
  socket.on('gm_adjust_energy', withHost((room, { playerId, delta }) => gmAdjustEnergy(room, playerId, delta)));
  socket.on('gm_adjust_points', withHost((room, payload) => {
    const { targetId, delta } = payload || {};
    const target = room.players.find((player) => player.id === targetId && !player.isBot)
      || room.spectators.find((spectator) => spectator.id === targetId);
    if (!target) return { error: '该用户不在本房间或无法调整积分' };
    return adjustPlayerPoints(target.nickname, delta);
  }));
  socket.on('gm_force_draw', withHost((room, { playerId, count }) => gmForceDraw(room, playerId, count)));
  socket.on('gm_force_discard', withHost((room, { playerId, cardId }) => gmForceDiscard(room, playerId, cardId)));
  socket.on('gm_toggle_eliminate', withHost((room, { playerId }) => gmToggleEliminate(room, playerId)));
  socket.on('gm_switch_role', withHost((room, { targetId, targetRole }) => gmSwitchRole(room, targetId, targetRole)));
  socket.on('gm_rename_user', withHost((room, { targetId, newNickname }) => gmRenameUser(room, targetId, newNickname)));
  socket.on('gm_toggle_approval', withHost((room) => gmToggleApproval(room)));
  socket.on('gm_change_password', withHost((room, { newPassword }) => gmChangePassword(room, newPassword)));
  socket.on('gm_schedule_event', withHost((room, { eventId }) => gmScheduleEvent(room, eventId)));
  socket.on('gm_handle_approval', ({ requestId, approve }, cb) => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return cb && cb({ error: '未加入房间' });
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client || client.role !== 'host') {
      return cb && cb({ error: '仅主持人可执行此操作' });
    }
    const res = gmHandleApproval(room, requestId, Boolean(approve));
    if (res?.error) return cb && cb({ error: res.error });

    if (res.targetSocketId) {
      io.to(res.targetSocketId).emit('approval_result', {
        approved: res.approved,
        forcedSpectator: res.forcedSpectator,
        reason: res.approved ? null : '主持人拒绝了你的入房申请',
      });
    }
    broadcastRoomState(room);
    party.publish(room);
    if (cb) cb({ ok: true });
  });

  // ===== 玩家操作 =====
  const withPlayer = (handler) => (payload = {}, cb) => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return cb && cb({ error: '未加入房间' });
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client || client.role !== 'player') {
      return cb && cb({ error: '仅玩家可执行此操作' });
    }
    const res = handler(room, client.entity, payload);
    if (res?.error) return cb && cb({ error: res.error });
    broadcastRoomState(room);
    if (cb) cb({ ok: true });
  };

  socket.on('player_swap_cards', withPlayer((room, p, { cardIds }) => swapCards(room, p.id, cardIds)));
  socket.on('player_discard_card', withPlayer((room, p, { cardId }) => discardCard(room, p.id, cardId)));
  socket.on('player_play_card', withPlayer((room, p, { cardId, targetStar, targetPlayerId }) => playCard(room, p.id, cardId, targetStar, targetPlayerId)));
  socket.on('player_rename_self', withPlayer((room, p, { newNickname }) => playerRenameSelf(room, p.id, newNickname)));
  socket.on('player_demolish_building', withPlayer((room, p, { buildingId }) => demolishBuilding(room, p.id, buildingId)));
  socket.on('player_end_turn', withPlayer((room, p) => {
    const current = room.players[room.currentTurnIndex];
    if (!current || current.id !== p.id) return { error: '不是你的回合' };
    if (room.phase !== 'action') return { error: '请先完成当前交互事件' };
    return advanceTurn(room);
  }));
  socket.on('player_respond_broadcast', withPlayer((room, p, payload) => respondBroadcast(room, p.id, payload)));
  socket.on('player_select_broadcast_responder', withPlayer((room, p, { responderId }) => selectBroadcastResponder(room, p.id, responderId)));
  socket.on('player_respond_deterrence', withPlayer((room, p, payload) => respondDeterrence(room, p.id, payload)));
  socket.on('player_select_swordholder', withPlayer((room, p, { targetAttackerId }) => selectSwordholderTarget(room, p.id, targetAttackerId)));
  socket.on('player_respond_alliance', withPlayer((room, p, { accept }) => respondAlliance(room, p.id, accept)));
  socket.on('player_break_alliance', withPlayer((room, p) => breakAlliance(room, p.id)));
  socket.on('player_request_alliance_swap', withPlayer((room, p, { myCardId, targetCardId }) => requestAllianceSwap(room, p.id, myCardId, targetCardId)));
  socket.on('player_request_alliance_energy', withPlayer((room, p, { amount }) => requestAllianceEnergy(room, p.id, amount)));
  socket.on('player_respond_alliance_action', withPlayer((room, p, { accept }) => respondAllianceAction(room, p.id, accept)));
  socket.on('player_request_peace', withPlayer((room, p) => requestPeace(room, p.id)));
  socket.on('player_respond_peace', withPlayer((room, p, { accept }) => respondPeace(room, p.id, accept)));
  socket.on('player_synthesize_strike', withPlayer((room, p, { cardId }) => synthesizeStrike(room, p.id, cardId)));

  // ===== 公共音乐播放器（所有房间成员可点歌/删自己点的歌；房主可管理播放与歌单） =====
  const withAnyMember = (handler) => (payload = {}, cb) => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return cb && cb({ error: '未加入房间' });
    const room = getOrCreateRoom(roomId);
    const client = findClientBySocket(room, socket.id);
    if (!client) return cb && cb({ error: '连接已失效' });
    const res = handler(room, { role: client.role, id: client.entity.id, nickname: client.entity.nickname }, payload);
    if (res?.error) return cb && cb({ error: res.error });
    if (!res?.ignored) {
      broadcastRoomState(room);
    }
    if (cb) cb({ ok: true });
  };

  socket.on('music_add', withAnyMember((room, client, { track }) => musicAddTrack(room, client, track)));
  socket.on('music_remove', withAnyMember((room, client, { trackId }) => musicRemoveTrack(room, client, trackId)));
  socket.on('music_track_ended', withAnyMember((room, _client, { trackId }) => musicTrackEnded(room, trackId)));

  socket.on('music_toggle_play', withHost((room, { isPlaying }) => musicTogglePlay(room, isPlaying)));
  socket.on('music_seek', withHost((room, { position }) => musicSeek(room, position)));
  socket.on('music_play_index', withHost((room, { index }) => musicPlayIndex(room, index)));
  socket.on('music_step_track', withHost((room, { dir }) => musicStepTrack(room, dir)));
  socket.on('music_set_mode', withHost((room, { mode }) => musicSetMode(room, mode)));
  socket.on('music_move_track', withHost((room, { trackId, direction }) => musicMoveTrack(room, trackId, direction)));
  socket.on('music_clear_queue', withHost((room) => musicClearQueue(room)));

  socket.on('disconnect', () => {
    const roomId = socketToRoom.get(socket.id);
    if (!roomId) return;
    const room = getOrCreateRoom(roomId);
    const person = findClientBySocket(room, socket.id)?.entity;
    disconnectSocket(room, socket.id);
    socketToRoom.delete(socket.id);
    party.disconnect(room, person);
    broadcastRoomState(room);
  });
});

const PORT = process.env.PORT || 3000;
server.once('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    const url = `http://localhost:${PORT}`;
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) {
        const health = await response.json();
        if (health.ok === true && health.name === SERVICE_NAME) {
          console.log(`🌌 游戏室已在运行，请打开 ${url}`);
          return;
        }
      }
    } catch {
      // The listener on this port did not identify itself as the game room.
    }
    console.error(`启动失败：端口 ${PORT} 已被其他服务占用，请设置 PORT 使用其他端口。`);
  } else {
    console.error(`启动失败：${error.message}`);
  }
  process.exitCode = 1;
});
async function warmNsfwWallpaperCache() {
  try {
    if (await populateNsfwWallpaperCache()) return;
  } catch (error) {
    console.warn(`无法初始化 NSFW 壁纸缓存: ${error.message}`);
  }
  setTimeout(warmNsfwWallpaperCache, 60000).unref();
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🌌 代号：黑暗森林 服务端已启动: http://localhost:${PORT}`);
  void warmNsfwWallpaperCache();
});
