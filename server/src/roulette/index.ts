import type { Server, Socket } from 'socket.io';
import { RoomManager, type AwardPoints, type RoomMember } from './roomManager.js';
import { BotLLMConfig, RoomSettings, SkillKey, ViewMode } from './types.js';
import { BidSubmissionOptions, SpecialDecisionPayload } from './gameEngine.js';

function safeHandler<T extends unknown[]>(
  fn: (...args: T) => void | Promise<void>
) {
  return async (...args: T) => {
    const maybeAck = args[args.length - 1];
    const ack = typeof maybeAck === 'function' ? maybeAck : null;
    try {
      await fn(...args);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '操作失败';
      if (ack) {
        ack({ ok: false, error: msg });
      }
    }
  };
}

export function registerRoulette(
  io: Server,
  awardPoints: AwardPoints,
  getMember: (socket: Socket) => RoomMember | null
) {
  const roomManager = new RoomManager(io, awardPoints);

  io.on('connection', (socket) => {
    socket.on('roulette:join', safeHandler((ack?: (res: unknown) => void) => {
      const member = getMember(socket);
      if (!member) throw new Error('请先加入游戏室');
      roomManager.joinRoom(socket.id, member);
      ack?.({ ok: true });
    }));
    socket.on('roulette:leave', () => roomManager.handleDisconnect(socket.id, true));

    function on<T extends unknown[]>(event: string, handler: (...args: T) => void | Promise<void>) {
      socket.on(event, safeHandler((...args: T) => {
        const member = getMember(socket);
        const seat = roomManager.getUserContext(socket.id);
        if (!member || member.userId !== seat.userId || member.roomCode !== seat.roomCode) {
          throw new Error('请重新进入轮盘');
        }
        if (event.startsWith('host:') && member.role !== 'host') {
          throw new Error('仅房主可操作');
        }
        return handler(...args);
      }));
    }

    // Host actions
    on(
      'host:updateSettings',
      (
        payload: { patch: Partial<RoomSettings>; hostNickname?: string },
        ack?: (res: unknown) => void
      ) => {
        roomManager.updateSettings(socket.id, payload.patch, payload.hostNickname);
        ack?.({ ok: true });
      }
    );

    on(
      'host:fillBots',
      (ack?: (res: unknown) => void) => {
        roomManager.fillBots(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:removeBots',
      (ack?: (res: unknown) => void) => {
        roomManager.removeBots(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:updateBotConfig',
      (
        payload: { botId: string; patch: Partial<BotLLMConfig> },
        ack?: (res: unknown) => void
      ) => {
        roomManager.updateBotConfig(socket.id, payload.botId, payload.patch);
        ack?.({ ok: true });
      }
    );

    on(
      'host:updateGlobalBotPrompt',
      (payload: { prompt: string }, ack?: (res: unknown) => void) => {
        roomManager.updateGlobalBotPrompt(socket.id, payload.prompt ?? '');
        ack?.({ ok: true });
      }
    );

    on(
      'host:testBotConfig',
      async (
        payload: { botId: string; patch?: Partial<BotLLMConfig> },
        ack?: (res: unknown) => void
      ) => {
        const result = await roomManager.testBotConfig(
          socket.id,
          payload.botId,
          payload.patch
        );
        ack?.(result);
      }
    );

    on(
      'host:removeUser',
      (payload: { targetId: string }, ack?: (res: unknown) => void) => {
        roomManager.hostRemoveUser(socket.id, payload.targetId);
        ack?.({ ok: true });
      }
    );

    on(
      'host:switchUserRole',
      (
        payload: { targetId: string; targetMode: 'player' | 'spectator' },
        ack?: (res: unknown) => void
      ) => {
        roomManager.hostSwitchUserRole(socket.id, payload.targetId, payload.targetMode);
        ack?.({ ok: true });
      }
    );

    on(
      'host:startGame',
      (ack?: (res: unknown) => void) => {
        roomManager.hostStartGame(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:togglePause',
      (ack?: (res: unknown) => void) => {
        roomManager.hostTogglePause(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:extendTime',
      (payload: { seconds?: number }, ack?: (res: unknown) => void) => {
        roomManager.hostExtendTime(socket.id, payload?.seconds ?? 30);
        ack?.({ ok: true });
      }
    );

    on(
      'host:endPhaseEarly',
      (ack?: (res: unknown) => void) => {
        roomManager.hostEndPhaseEarly(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:forceNextRound',
      (ack?: (res: unknown) => void) => {
        roomManager.hostForceNextRound(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:endGame',
      (ack?: (res: unknown) => void) => {
        roomManager.hostEndGame(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:resetToLobby',
      (ack?: (res: unknown) => void) => {
        roomManager.hostResetToLobby(socket.id);
        ack?.({ ok: true });
      }
    );

    on(
      'host:adjustPlayer',
      (
        payload: {
          targetId: string;
          chipDelta: number;
          skillKey?: SkillKey;
          skillDelta?: number;
        },
        ack?: (res: unknown) => void
      ) => {
        roomManager.hostAdjustPlayer(
          socket.id,
          payload.targetId,
          payload.chipDelta,
          payload.skillKey,
          payload.skillDelta
        );
        ack?.({ ok: true });
      }
    );

    // Player actions
    on(
      'game:peek',
      (ack?: (res: unknown) => void) => {
        const card = roomManager.playerPeek(socket.id);
        ack?.({ ok: true, card });
      }
    );

    on(
      'game:probe',
      (payload: { targetId: string }, ack?: (res: unknown) => void) => {
        const target = roomManager.playerProbe(socket.id, payload.targetId);
        ack?.({ ok: true, chips: target.chips, targetId: target.id });
      }
    );

    on(
      'game:setSteal',
      (payload: { targetId: string | null }, ack?: (res: unknown) => void) => {
        roomManager.playerSetSteal(socket.id, payload.targetId);
        ack?.({ ok: true });
      }
    );

    on(
      'game:setGuard',
      (payload: { targetId: string | null }, ack?: (res: unknown) => void) => {
        roomManager.playerSetGuard(socket.id, payload.targetId);
        ack?.({ ok: true });
      }
    );

    on(
      'game:submitBid',
      (
        payload: { amount: number; options?: BidSubmissionOptions },
        ack?: (res: unknown) => void
      ) => {
        roomManager.playerSubmitBid(socket.id, payload.amount, payload.options ?? {});
        ack?.({ ok: true });
      }
    );

    on(
      'game:resolveSpecial',
      (payload: SpecialDecisionPayload, ack?: (res: unknown) => void) => {
        roomManager.playerResolveSpecial(socket.id, payload);
        ack?.({ ok: true });
      }
    );

    // Chat
    on(
      'chat:public',
      (payload: { text: string }, ack?: (res: unknown) => void) => {
        roomManager.sendPublicChat(socket.id, payload.text);
        ack?.({ ok: true });
      }
    );

    on(
      'chat:private',
      (payload: { targetId: string; text: string }, ack?: (res: unknown) => void) => {
        roomManager.sendPrivateMessage(socket.id, payload.targetId, payload.text);
        ack?.({ ok: true });
      }
    );

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });
}
