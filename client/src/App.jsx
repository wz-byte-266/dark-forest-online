import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Sparkles, BookOpen, WifiOff, Trophy } from 'lucide-react';
import {
  socket,
  getSessionId,
  migrateSessionId,
  saveJoinedCreds,
  loadJoinedCreds,
  clearJoinedCreds,
} from './socket';
import JoinScreen from './components/JoinScreen';
import StarMapSVG from './components/StarMapSVG';
import PlayerSeatCard from './components/PlayerSeatCard';
import HandArea from './components/HandArea';
import HostControlBar from './components/HostControlBar';
import ChatDrawer from './components/ChatDrawer';
import DanmakuLayer from './components/DanmakuLayer';
import MusicPlayer from './components/MusicPlayer';
import StatsModal from './components/StatsModal';
import NovelAI from './components/NovelAI';
import NsfwWallpaper from './components/NsfwWallpaper';
import { NSFW_WALLPAPER_BY_ID } from './data/nsfwWallpapers';
import PartyGames from './components/PartyGames';
import Roulette from './roulette/App';
import videoWallpaper from './assets/theme-backgrounds/video-test.mp4';
import videoWallpaperPoster from './assets/theme-backgrounds/video-test.jpg';
import portraitWallpaper from './assets/theme-backgrounds/video-test-portrait.mp4';
import portraitWallpaperPoster from './assets/theme-backgrounds/video-test-portrait.jpg';
import BlurSettings, { BLUR_AREAS, loadBlurSettings, saveBlurSettings } from './components/BlurSettings';
import { loadCosmetics, loadQianPortrait, normalizeCosmetics, saveCosmetics, saveQianPortrait } from './cosmetics';
import {
  BroadcastResponseModal,
  BroadcastSelectModal,
  DeterrenceModal,
  SwordholderModal,
  HostInspectHandModal,
  HostConsoleModal,
  BuildingDetailModal,
  RulesModal,
  GameOverModal,
  PlayerTargetModal,
  AllianceResponseModal,
  AllianceActionModal,
  PeaceResponseModal,
  AllianceManageModal,
} from './components/Modals';

function VideoWallpaper() {
  const [orientation, setOrientation] = useState(null);

  useEffect(() => {
    const portrait = window.matchMedia('(orientation: portrait)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setOrientation(reducedMotion.matches ? null : portrait.matches ? 'portrait' : 'landscape');
    portrait.addEventListener('change', update);
    reducedMotion.addEventListener('change', update);
    update();
    return () => {
      portrait.removeEventListener('change', update);
      reducedMotion.removeEventListener('change', update);
    };
  }, []);

  if (!orientation) return null;
  const isPortrait = orientation === 'portrait';

  return (
    <video
      key={orientation}
      className="df-video-wallpaper"
      src={isPortrait ? portraitWallpaper : videoWallpaper}
      poster={isPortrait ? portraitWallpaperPoster : videoWallpaperPoster}
      autoPlay
      muted
      loop
      playsInline
      aria-hidden="true"
      onError={(event) => { event.currentTarget.hidden = true; }}
    />
  );
}

export default function App() {
  const [gameState, setGameState] = useState(null);
  const [party, setParty] = useState(null);
  const [showClassic, setShowClassic] = useState(false);
  const [showRoulette, setShowRoulette] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [joinError, setJoinError] = useState('');
  const [pendingApproval, setPendingApproval] = useState(false);
  const [toast, setToast] = useState('');
  const [showSecretStar, setShowSecretStar] = useState(true);
  const [selectingTargetForCard, setSelectingTargetForCard] = useState(null);
  const [selectingPlayerForCard, setSelectingPlayerForCard] = useState(null);
  const [showAllianceModal, setShowAllianceModal] = useState(false);
  const [inspectPlayerId, setInspectPlayerId] = useState(null);
  const [showHostConsole, setShowHostConsole] = useState(false);
  const [showNovelAI, setShowNovelAI] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [statsInitialTab, setStatsInitialTab] = useState('leaderboard');

  const openStatsModal = (tab = 'leaderboard') => {
    setStatsInitialTab(tab);
    setShowStats(true);
  };
  const [cosmeticsProfile, setCosmeticsProfile] = useState(loadCosmetics);
  const [qianPortrait, setQianPortrait] = useState(loadQianPortrait);
  useEffect(() => {
    document.documentElement.dataset.qianPortrait = qianPortrait;
    saveQianPortrait(qianPortrait);
  }, [qianPortrait]);

  const cosmeticsRevision = useRef(0);
  const equippedCosmetics = cosmeticsProfile.equippedCosmetics;
  const [previewCosmetics, setPreviewCosmetics] = useState(null);
  const activeCosmetics = previewCosmetics || equippedCosmetics;
  const nsfwWallpaper = NSFW_WALLPAPER_BY_ID.get(activeCosmetics.theme);
  const playerNickname = gameState?.self?.nickname;
  const wallpaper = nsfwWallpaper ? (
    <NsfwWallpaper
      wallpaper={nsfwWallpaper}
      blurred={previewCosmetics?.blurNsfwWallpaper ?? Boolean(
        gameState?.self?.role !== 'host'
          && playerNickname
          && playerNickname.toLowerCase() !== cosmeticsProfile.nickname.toLowerCase()
      )}
      className="df-nsfw-wallpaper-fixed"
    />
  ) : activeCosmetics.theme === 'theme_video_test' && <VideoWallpaper />;
  const [showBlurSettings, setShowBlurSettings] = useState(false);
  const [blurSettings, setBlurSettings] = useState(loadBlurSettings);
  const blurValues = Object.fromEntries(BLUR_AREAS.map(({ id, defaultBlur, shatteredBlur }) => [
    id,
    blurSettings[id] ?? (activeCosmetics.theme === 'theme_shattered_night' ? shatteredBlur : defaultBlur),
  ]));

  useEffect(() => {
    saveBlurSettings(blurSettings);
  }, [blurSettings]);

  const handleCosmeticsChanged = useCallback((profile) => {
    if (!profile?.equippedCosmetics) return;
    const next = {
      nickname: profile.nickname || '',
      equippedCosmetics: normalizeCosmetics(profile.equippedCosmetics),
    };
    cosmeticsRevision.current += 1;
    setCosmeticsProfile(next);
    saveCosmetics(next);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeCosmetics.theme || 'theme_default');
  }, [activeCosmetics.theme]);

  useEffect(() => {
    const nick = gameState?.self?.nickname?.trim();
    if (!nick || gameState?.self?.role === 'host') return;
    let cancelled = false;
    const revision = cosmeticsRevision.current;
    fetch(`/api/shop?nickname=${encodeURIComponent(nick)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && revision === cosmeticsRevision.current && json?.ok && json.profile) {
          handleCosmeticsChanged(json.profile);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [gameState?.self?.nickname, gameState?.self?.role, handleCosmeticsChanged]);
  const [danmakuEnabled, setDanmakuEnabled] = useState(() => {
    try {
      return localStorage.getItem('dark_forest_danmaku_enabled') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleDanmaku = () => {
    setDanmakuEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('dark_forest_danmaku_enabled', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [inspectedBuilding, setInspectedBuilding] = useState(null);
  const joinedCredsRef = useRef(loadJoinedCreds());
  const wasDisconnectedRef = useRef(false);
  const hasGameStateRef = useRef(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    const attemptRejoin = (creds, isRefreshRestore = false) => {
      if (!creds) return;
      const sessionId =
        creds.sessionId || getSessionId(creds.roomId, creds.nickname, creds.role);
      socket.emit(
        'join_room',
        {
          ...creds,
          sessionId,
        },
        (res) => {
          if (res?.error) {
            if (isRefreshRestore) {
              joinedCredsRef.current = null;
              clearJoinedCreds();
              setJoinError(res.error);
            } else {
              showToast(`重连同步失败: ${res.error}`);
            }
          } else if (res?.pendingApproval) {
            setGameState(null);
            hasGameStateRef.current = false;
            setPendingApproval(true);
          } else if (res?.ok) {
            const nextCreds = {
              ...creds,
              role: res.role || creds.role,
              sessionId,
            };
            joinedCredsRef.current = nextCreds;
            saveJoinedCreds(nextCreds);
            if (!isRefreshRestore) {
              showToast('已恢复连接并同步最新战局');
            }
          }
        }
      );
    };

    const onState = (state) => {
      setPendingApproval(false);
      hasGameStateRef.current = Boolean(state);
      setGameState(state);
      if (state?.self && joinedCredsRef.current) {
        const cur = joinedCredsRef.current;
        if (cur.role !== state.self.role || cur.nickname !== state.self.nickname) {
          const updated = {
            ...cur,
            role: state.self.role,
            nickname: state.self.nickname,
          };
          joinedCredsRef.current = updated;
          saveJoinedCreds(updated);
        }
      }
      if (Array.isArray(state?.chatMessages)) {
        setChatMessages(state.chatMessages);
      }
    };
    const onChatHistory = (history) => {
      if (Array.isArray(history)) {
        setChatMessages(history.slice(-200));
      }
    };
    const onChatAppend = (incoming) => {
      const items = Array.isArray(incoming) ? incoming : [incoming];
      if (items.length === 0) return;
      setChatMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const next = [...prev];
        for (const item of items) {
          if (item && !seen.has(item.id)) {
            seen.add(item.id);
            next.push(item);
          }
        }
        return next.length > 200 ? next.slice(-200) : next;
      });
    };
    const onApprovalResult = (res) => {
      setPendingApproval(false);
      if (!res?.approved) {
        joinedCredsRef.current = null;
        clearJoinedCreds();
        setJoinError(res?.reason || '入房申请被拒绝');
      } else if (res?.forcedSpectator) {
        showToast('三体对局已开始或满员，仍可加入猜词游戏');
      }
    };
    const onConnect = () => {
      setIsConnected(true);
      const creds = joinedCredsRef.current;
      if (creds && (wasDisconnectedRef.current || !hasGameStateRef.current)) {
        const isRefreshRestore = !hasGameStateRef.current;
        wasDisconnectedRef.current = false;
        attemptRejoin(creds, isRefreshRestore);
      }
    };
    const onDisconnect = () => {
      setIsConnected(false);
      wasDisconnectedRef.current = true;
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible' || !joinedCredsRef.current) return;
      if (!socket.connected) {
        wasDisconnectedRef.current = true;
        socket.connect();
      } else {
        socket.emit('sync_state', (res) => {
          if (res?.error) {
            attemptRejoin(joinedCredsRef.current, !hasGameStateRef.current);
          }
        });
      }
    };

    socket.on('state_update', onState);
    const onPartyMessage = ({ roomId, mode, message }) => {
      setParty((current) => {
        if (!current || current.roomId !== roomId || current.mode !== mode) return current;
        const key = {
          bomb: 'bombMessages', stairs: 'stairsMessages', alarm: 'alarmMessages', blackjackTable: 'blackjackMessages',
        }[mode] ?? 'wordMessages';
        return { ...current, [key]: [...(current[key] ?? []), message].slice(-150) };
      });
    };

    socket.on('party_state', setParty);
    socket.on('party_message_append', onPartyMessage);
    socket.on('chat_history', onChatHistory);
    socket.on('chat_append', onChatAppend);
    socket.on('approval_result', onApprovalResult);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // 页面刷新或移动端重载后，若 socket 已连上且存在上次凭据，自动尝试恢复席位
    if (socket.connected && joinedCredsRef.current && !hasGameStateRef.current) {
      attemptRejoin(joinedCredsRef.current, true);
    }

    return () => {
      socket.off('state_update', onState);
      socket.off('party_state', setParty);
      socket.off('party_message_append', onPartyMessage);
      socket.off('chat_history', onChatHistory);
      socket.off('chat_append', onChatAppend);
      socket.off('approval_result', onApprovalResult);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleJoin = ({ roomId, nickname, role, password }) => {
    return new Promise((resolve) => {
      setJoinError('');
      const sessionId = getSessionId(roomId, nickname, role);
      socket.emit(
        'join_room',
        {
          roomId,
          sessionId,
          nickname,
          role,
          password,
        },
        (res) => {
          if (res?.error) {
            setJoinError(res.error);
          } else {
            const actualRole = res?.role || role;
            const creds = { roomId, nickname, role: actualRole, password, sessionId };
            joinedCredsRef.current = creds;
            saveJoinedCreds(creds);
            if (res?.pendingApproval) {
              setPendingApproval(true);
            } else if (res?.forcedSpectator) {
              showToast('三体对局已开始或满员，仍可加入猜词游戏');
            }
          }
          resolve(res);
        }
      );
    });
  };

  const emitAction = (event, payload = {}, onSuccess) => {
    socket.emit(event, payload, (res) => {
      if (res?.error) {
        showToast(res.error);
      } else if (onSuccess) {
        onSuccess(res);
      }
    });
  };

  if (!gameState) {
    return (
      <>
        {wallpaper}
        <JoinScreen
          initialNickname={joinedCredsRef.current?.nickname || cosmeticsProfile.nickname}
          onJoin={handleJoin}
          error={joinError}
          pendingApproval={pendingApproval}
          equippedCosmetics={equippedCosmetics}
          qianPortrait={qianPortrait}
          onQianPortraitChange={setQianPortrait}
          onPreviewCosmetics={setPreviewCosmetics}
          onCosmeticsChanged={handleCosmeticsChanged}
          onCancelApproval={() => {
            joinedCredsRef.current = null;
            clearJoinedCreds();
            socket.emit('cancel_join_request');
            setPendingApproval(false);
          }}
        />
      </>
    );
  }

  const isHost = gameState.self.role === 'host';
  const isPlayer = gameState.self.role === 'player';
  const isSpectator = gameState.self.role === 'spectator';
  const roomParty = party?.roomId === gameState.roomId ? party : null;
  const inClassic = showClassic && !roomParty?.mode;
  const settingsModal = showBlurSettings && (
    <BlurSettings
      party={!inClassic}
      values={blurValues}
      onChange={(id, value) => setBlurSettings((previous) => ({ ...previous, [id]: value }))}
      onReset={() => setBlurSettings({})}
      onClose={() => setShowBlurSettings(false)}
    />
  );
  const statsModal = (
    <StatsModal
      open={showStats}
      onClose={() => {
        setShowStats(false);
        if (!inClassic && socket.connected) socket.emit('party_refresh', {});
      }}
      currentNickname={gameState.self.nickname}
      initialTab={statsInitialTab}
      isHost={isHost}
      onDailyCheckIn={isConnected ? () => socket.timeout(5000).emitWithAck('daily_check_in') : undefined}
      equippedCosmetics={equippedCosmetics}
      qianPortrait={qianPortrait}
      onQianPortraitChange={setQianPortrait}
      onPreviewCosmetics={setPreviewCosmetics}
      onCosmeticsChanged={handleCosmeticsChanged}
    />
  );
  const toastView = toast && (
    <div role="status" className="fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-rose-400/50 bg-slate-900/95 px-4 py-2 text-xs font-semibold text-rose-200 shadow-xl">
      {toast}
    </div>
  );

  const renderRoom = (view) => (
    <>
      {wallpaper}
      <NovelAI key={JSON.stringify([gameState.roomId, playerNickname])}
        open={showNovelAI} onClose={() => setShowNovelAI(false)} host={isHost}
        previewing={!!previewCosmetics} connected={isConnected} />
      {view}
      <MusicPlayer
        key={gameState.roomId}
        music={gameState.music}
        selfId={gameState.self.id}
        isHost={isHost}
        onEmit={emitAction}
        onToast={showToast}
      />
    </>
  );

  if (showRoulette) {
    return renderRoom(
      <Roulette
        onDrawImage={() => setShowNovelAI(true)}
        key={`${gameState.roomId}:${gameState.self.id}`}
        onBack={() => {
          setShowRoulette(false);
          if (socket.connected) socket.emit('party_refresh', {});
        }}
      />
    );
  }

  if (!inClassic) {
    const send = (event, payload, onSuccess, onError = showToast) => {
      if (!socket.connected) return onError('正在重连，请稍后再试');
      socket.timeout(5000).emit(event, payload, (error, result) => {
        if (error || result?.error) return onError(result?.error || '操作超时，请重试');
        onSuccess?.(result);
      });
    };
    return renderRoom(
      <>
        <PartyGames
          party={roomParty}
          self={gameState.self}
          roomId={gameState.roomId}
          blur={blurValues}
          connected={isConnected}
          send={send}
          select={(mode) => {
            if (mode === 'roulette') {
              setShowRoulette(true);
            } else if (mode === 'classic') {
              setShowClassic(true);
            } else {
              setShowClassic(false);
              send('party_select', { mode });
            }
          }}
          onSettings={() => setShowBlurSettings(true)}
          onShop={() => openStatsModal('shop')}
          onDrawImage={() => setShowNovelAI(true)}
          approval={isHost ? {
            requests: gameState.pendingRequests ?? [],
            enabled: gameState.requireApproval,
            toggle: () => emitAction('gm_toggle_approval'),
            respond: (requestId, approve) => emitAction('gm_handle_approval', { requestId, approve }),
          } : null}
        />
        {settingsModal}
        {statsModal}
        {toastView}
      </>
    );
  }

  const selfPlayer = isPlayer
    ? gameState.players.find((p) => p.id === gameState.self.id)
    : null;

  // 环绕排列其他玩家（如果是玩家视角，把自己放在底部，其余玩家环绕左/上/右）
  const surroundPlayers = isPlayer
    ? gameState.players.filter((p) => p.id !== gameState.self.id)
    : gameState.players;

  // 将环绕玩家分配到 左 / 上 / 右 三个边缘区域
  const leftPlayers = [];
  const topPlayers = [];
  const rightPlayers = [];
  surroundPlayers.forEach((p, idx) => {
    if (surroundPlayers.length <= 2) {
      if (idx === 0) leftPlayers.push(p);
      else rightPlayers.push(p);
    } else if (idx % 3 === 0) {
      leftPlayers.push(p);
    } else if (idx % 3 === 1) {
      topPlayers.push(p);
    } else {
      rightPlayers.push(p);
    }
  });

  const handlePlayCard = (card) => {
    if (card.templateId === 'str_eternal_alliance') {
      emitAction('player_play_card', { cardId: card.id });
    } else if (card.templateId === 'str_years_civilization' || card.strikeType === 'tech_lock') {
      setSelectingPlayerForCard(card);
    } else if (card.category === 'broadcast' || card.category === 'strike' || card.category === 'strategy') {
      setSelectingTargetForCard(card);
    } else {
      emitAction('player_play_card', { cardId: card.id });
    }
  };

  const handleSelectPlayerTarget = (targetPlayerId) => {
    if (!selectingPlayerForCard) return;
    emitAction('player_play_card', {
      cardId: selectingPlayerForCard.id,
      targetPlayerId,
    });
    setSelectingPlayerForCard(null);
  };

  const handleSelectStar = (starId) => {
    if (!selectingTargetForCard) return;
    emitAction('player_play_card', {
      cardId: selectingTargetForCard.id,
      targetStar: starId,
    });
    setSelectingTargetForCard(null);
  };

  const currentTurnPlayer = gameState.players.find((p) => p.id === gameState.currentPlayerId);

  const renderSeatCard = (p) => (
    <PlayerSeatCard
      key={p.id}
      player={p}
      isCurrentTurn={gameState.status === 'playing' && gameState.currentPlayerId === p.id && p.alive}
      isHost={isHost}
      onGmAdjustEnergy={(pid, delta) => emitAction('gm_adjust_energy', { playerId: pid, delta })}
      onGmForceDraw={(pid) => emitAction('gm_force_draw', { playerId: pid, count: 1 })}
      onGmForceDiscard={(pid) => emitAction('gm_force_discard', { playerId: pid })}
      onGmToggleEliminate={(pid) => emitAction('gm_toggle_eliminate', { playerId: pid })}
      onGmInspectHand={(pl) => setInspectPlayerId(pl.id)}
      onInspectBuilding={(building, ownerName) => setInspectedBuilding({ building, ownerName })}
    />
  );

  return renderRoom(
    <div
      className="df-app-bg df-game-board relative flex h-[100dvh] w-screen flex-col justify-between p-1.5 md:p-2 gap-1 md:gap-1.5 overflow-hidden"
      data-map-clear={blurValues.map === 0}
      data-hand-clear={blurValues.hand === 0}
      data-seat-clear={blurValues.seat === 0}
      data-chat-clear={blurValues.chat === 0}
      style={{
        '--df-map-blur': `${blurValues.map}px`,
        '--df-hand-blur': `${blurValues.hand}px`,
        '--df-seat-blur': `${blurValues.seat}px`,
        '--df-droplet-seat-blur': `${blurSettings.seat ?? 0}px`,
        '--df-chat-blur': `${blurValues.chat}px`,
      }}
    >
      {settingsModal}
      <nav aria-label="返回聚会大厅" className="relative z-[45] shrink-0 self-start flex gap-2">
        <button
          type="button"
          className="df-game-header flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:text-white cursor-pointer"
          onClick={() => setShowClassic(false)}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> 返回大厅
        </button>
        <button className="df-game-header rounded-lg px-3 text-xs text-cyan-100 cursor-pointer"
          onClick={() => setShowNovelAI(true)}>文生图</button>
      </nav>
      {/* 移动端竖屏顶部：状态栏 + 全部其他玩家横向滑动条 */}
      <div className="flex md:hidden flex-col gap-1 shrink-0">
        <div className="df-game-header flex items-center justify-between gap-2 px-2.5 py-1 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span className="font-bold text-slate-100 truncate">
              {gameState.status === 'playing' && currentTurnPlayer
                ? currentTurnPlayer.id === gameState.self.id
                  ? '你的回合'
                  : `等待 ${currentTurnPlayer.nickname}`
                : '黑暗森林'}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-300 shrink-0">第{gameState.roundNumber}轮</span>
            <span className="text-cyan-300 shrink-0">牌堆{gameState.deckCount}</span>
          </div>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-cyan-200 hover:text-white hover:underline cursor-pointer"
          >
            <BookOpen className="h-3 w-3" /> 规则
          </button>
          <button
            type="button"
            onClick={() => openStatsModal('leaderboard')}
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:text-white hover:underline cursor-pointer"
          >
            <Trophy className="h-3 w-3" /> 战绩
          </button>
          {/* 占位避免被右上角悬浮聊天按钮遮挡 */}
          <div className="w-[68px] shrink-0" />
        </div>

        {gameState.currentEvent && (
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/70 px-2.5 py-1 text-[11px] text-amber-200">
            <span className="font-bold shrink-0">🌠 {gameState.currentEvent.name}：</span>
            <span className="truncate">{gameState.currentEvent.description}</span>
          </div>
        )}

        {surroundPlayers.length > 0 && (
          <div className="flex items-stretch gap-1.5 overflow-x-auto overflow-y-auto max-h-[28dvh] pb-0.5">
            {surroundPlayers.map(renderSeatCard)}
          </div>
        )}
      </div>

      {/* 桌面端顶部信息条 + 顶部环绕玩家 */}
      <div className="hidden md:flex items-start justify-between gap-2 shrink-0 min-h-[42px]">
        {/* 左上角房间信息 + 规则按钮 */}
        <div className="df-game-header flex items-center gap-2 px-3 py-1.5 text-xs shrink-0">
          <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-bold text-slate-100">黑暗森林</span>
          <span className="text-slate-500">|</span>
          <span className="text-slate-300">第 {gameState.roundNumber} 轮</span>
          <span className="text-slate-500 hidden sm:inline">|</span>
          <span className="text-cyan-300 hidden sm:inline">牌堆 {gameState.deckCount}</span>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="ml-1 flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-cyan-200 hover:text-white hover:underline cursor-pointer"
          >
            <BookOpen className="h-3 w-3" /> 规则
          </button>
          <button
            type="button"
            onClick={() => openStatsModal('leaderboard')}
            className="flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:text-white hover:underline cursor-pointer"
          >
            <Trophy className="h-3 w-3" /> 战绩
          </button>
          {gameState.currentEvent && (
            <span
              title={gameState.currentEvent.description}
              className="ml-1 flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/70 px-2 py-0.5 text-[11px] font-semibold text-amber-200 cursor-help"
            >
              🌠 {gameState.currentEvent.name}
            </span>
          )}
        </div>

        {/* 顶部环绕玩家座位 */}
        <div className="flex flex-1 items-start justify-center gap-2 overflow-x-auto px-2">
          {topPlayers.map(renderSeatCard)}
        </div>

        {/* 占位避免被右上角聊天按钮遮挡 */}
        <div className="w-20 shrink-0" />
      </div>

      {/* 移动端竖屏中间区：星图占满可用空间，聊天窗口改为悬浮 */}
      <div className="flex md:hidden flex-1 min-h-0 flex-col">
        <div className="flex-1 min-h-[160px] w-full">
          <StarMapSVG
            gameState={gameState}
            selfPlayer={selfPlayer}
            showSecretStar={showSecretStar}
            selectingTargetForCard={selectingTargetForCard}
            onSelectStar={handleSelectStar}
            onCancelTarget={() => setSelectingTargetForCard(null)}
            onOpenSettings={() => setShowBlurSettings(true)}
          />
        </div>
      </div>

      {/* 桌面端中间主体区：左玩家 + 中央 SVG 星图 + 右玩家 */}
      <div className="hidden md:flex flex-1 min-h-0 items-stretch gap-2">
        {/* 左侧玩家列 */}
        {leftPlayers.length > 0 && (
          <div className="flex flex-col justify-center gap-2 shrink-0 overflow-y-auto py-1">
            {leftPlayers.map(renderSeatCard)}
          </div>
        )}

        {/* 中央交互式 SVG 星图 */}
        <div className="flex-1 min-w-0 min-h-0">
          <StarMapSVG
            gameState={gameState}
            selfPlayer={selfPlayer}
            showSecretStar={showSecretStar}
            selectingTargetForCard={selectingTargetForCard}
            onSelectStar={handleSelectStar}
            onCancelTarget={() => setSelectingTargetForCard(null)}
            onOpenSettings={() => setShowBlurSettings(true)}
          />
        </div>

        {/* 右侧玩家列 */}
        {rightPlayers.length > 0 && (
          <div className="flex flex-col justify-center gap-2 shrink-0 overflow-y-auto py-1">
            {rightPlayers.map(renderSeatCard)}
          </div>
        )}
      </div>

      {/* 底部区域：按角色显示 */}
      <div className="shrink-0 md:h-[118px]">
        {isPlayer && (
          <HandArea
            gameState={gameState}
            selfPlayer={selfPlayer}
            cardSkin={activeCosmetics.card}
            showSecretStar={showSecretStar}
            onToggleSecretStar={() => setShowSecretStar((v) => !v)}
            onPlayCard={handlePlayCard}
            onDiscardCard={(cardId) => emitAction('player_discard_card', { cardId })}
            onSwapCards={(cardIds) => emitAction('player_swap_cards', { cardIds })}
            onDemolishBuilding={(buildingId) => emitAction('player_demolish_building', { buildingId })}
            onInspectBuilding={(building, ownerName) => setInspectedBuilding({ building, ownerName })}
            onRenameSelf={(newNickname) => {
              const oldName = selfPlayer.nickname;
              socket.emit('player_rename_self', { newNickname }, (res) => {
                if (res?.error) {
                  showToast(res.error);
                } else {
                  migrateSessionId(gameState.roomId, oldName, newNickname, 'player');
                  if (joinedCredsRef.current) {
                    joinedCredsRef.current = { ...joinedCredsRef.current, nickname: newNickname };
                  }
                }
              });
            }}
            onEndTurn={() => emitAction('player_end_turn')}
            onOpenAllianceModal={() => setShowAllianceModal(true)}
            onRequestPeace={() => emitAction('player_request_peace')}
            onSynthesizeStrike={(cardId) => emitAction('player_synthesize_strike', { cardId })}
          />
        )}

        {isHost && (
          <HostControlBar
            gameState={gameState}
            onStartGame={() => emitAction('gm_start_game')}
            onSetExcludeRevivalCards={(excludeRevivalCards) => emitAction('gm_set_exclude_revival_cards', { excludeRevivalCards })}
            onNextTurn={() => emitAction('gm_next_turn')}
            onResolveStrike={(strikeId) => emitAction('gm_resolve_strike', { strikeId })}
            onEndGame={() => emitAction('gm_end_game')}
            onResetGame={() => emitAction('gm_reset_game')}
            onOpenConsole={() => setShowHostConsole(true)}
            onOpenShop={() => openStatsModal('shop')}
          />
        )}

        {isSpectator && (
          <div className="flex h-full w-full items-center justify-center gap-2 rounded-2xl border border-slate-800/70 bg-slate-900/70 text-sm text-slate-400">
            <Eye className="h-4 w-4 text-cyan-400" />
            <span>观战中（只读视角 · 无法查看秘密坐标与手牌）</span>
          </div>
        )}
      </div>

      {gameState.status === 'playing' && (
        <>
          <DanmakuLayer messages={chatMessages} enabled={danmakuEnabled} />
          <ChatDrawer
            messages={chatMessages}
            isHost={isHost}
            onSendMessage={(payload) => emitAction('chat_message', payload)}
            danmakuEnabled={danmakuEnabled}
            onToggleDanmaku={toggleDanmaku}
          />
        </>
      )}

      {/* 断线重连提示 */}
      {!isConnected && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-950/95 px-3 py-1 text-xs font-semibold text-amber-200 shadow-lg">
          <WifiOff className="h-3.5 w-3.5 animate-pulse" />
          <span>网络重连中...</span>
        </div>
      )}

      {/* Toast 提示 */}
      {toastView}

      {/* 交互弹窗 */}
      <BroadcastResponseModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onRespond={(payload) => emitAction('player_respond_broadcast', payload)}
      />
      <BroadcastSelectModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onSelect={(responderId) => emitAction('player_select_broadcast_responder', { responderId })}
      />
      <DeterrenceModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onRespond={(payload) => emitAction('player_respond_deterrence', payload)}
      />
      <SwordholderModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onSelect={(targetAttackerId) => emitAction('player_select_swordholder', { targetAttackerId })}
      />
      <HostInspectHandModal
        player={(gameState.players || []).find((p) => p.id === inspectPlayerId) || null}
        onClose={() => setInspectPlayerId(null)}
        onForceDiscard={(pid, cid) => emitAction('gm_force_discard', { playerId: pid, cardId: cid })}
      />
      <HostConsoleModal
        onConfigureBotApi={(config, onSaved) => emitAction('gm_configure_ai_api', config, () => {
          onSaved();
          showToast('已保存 AI API 配置');
        })}
        onConfigureBot={(personality) => emitAction('gm_configure_ai_bot', { personality })}
        onRemoveBot={() => emitAction('gm_remove_ai_bot')}
        open={showHostConsole && isHost}
        gameState={gameState}
        onClose={() => setShowHostConsole(false)}
        onSwitchRole={(targetId, targetRole) => emitAction('gm_switch_role', { targetId, targetRole })}
        onRenameUser={(targetId, newNickname) => emitAction('gm_rename_user', { targetId, newNickname })}
        onAdjustPoints={(targetId, delta, onResult) => {
          if (!socket.connected) {
            onResult('连接已断开，请重连后再试');
            return;
          }
          socket.timeout(5000).emit('gm_adjust_points', { targetId, delta }, (err, res) => {
            onResult(err ? '未收到积分调整结果，请查看当前余额后再试' : res?.error);
          });
        }}
        onHandleApproval={(requestId, approve) => emitAction('gm_handle_approval', { requestId, approve })}
        onToggleApproval={() => emitAction('gm_toggle_approval')}
        onChangePassword={(newPassword) => {
          socket.emit('gm_change_password', { newPassword }, (res) => {
            if (res?.error) showToast(res.error);
            else showToast('主持人密码已更新');
          });
        }}
        onForceDiscard={(pid, cid) => emitAction('gm_force_discard', { playerId: pid, cardId: cid })}
        onScheduleEvent={(eventId) => emitAction('gm_schedule_event', { eventId })}
      />
      <BuildingDetailModal
        building={inspectedBuilding?.building}
        ownerName={inspectedBuilding?.ownerName}
        onClose={() => setInspectedBuilding(null)}
      />
      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
      {statsModal}
      <GameOverModal
        gameState={gameState}
        isHost={isHost}
        onReset={() => emitAction('gm_reset_game')}
        onOpenStats={() => openStatsModal('leaderboard')}
      />
      <PlayerTargetModal
        card={selectingPlayerForCard}
        players={gameState.players}
        selfPlayerId={selfPlayer?.id}
        onSelect={handleSelectPlayerTarget}
        onCancel={() => setSelectingPlayerForCard(null)}
      />
      <AllianceResponseModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onRespond={(accept) => emitAction('player_respond_alliance', { accept })}
      />
      <AllianceActionModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onRespond={(accept) => emitAction('player_respond_alliance_action', { accept })}
      />
      <PeaceResponseModal
        gameState={gameState}
        selfPlayer={selfPlayer}
        onRespond={(accept) => emitAction('player_respond_peace', { accept })}
      />
      <AllianceManageModal
        open={showAllianceModal}
        gameState={gameState}
        selfPlayer={selfPlayer}
        allyPlayer={(gameState.players || []).find((p) => p.id === selfPlayer?.allyId) || null}
        onClose={() => setShowAllianceModal(false)}
        onRequestSwap={(myCardId, targetCardId) =>
          emitAction('player_request_alliance_swap', { myCardId, targetCardId })
        }
        onRequestEnergy={(amount) => emitAction('player_request_alliance_energy', { amount })}
        onBreakAlliance={() => emitAction('player_break_alliance')}
      />
    </div>
  );
}
