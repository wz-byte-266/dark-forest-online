import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronUp, ChevronDown, MessageSquare, AlertCircle } from 'lucide-react';
import { emitAck, socket } from './socket';
import { ClientRoomState, LogEntry, PlayerView } from './types';
import './index.css';
import { TopBar } from './components/TopBar';
import { PlayerTable } from './components/PlayerTable';
import { ActionConsole } from './components/ActionConsole';
import { HostConsole } from './components/HostConsole';
import { ChatPanel, ChatTab } from './components/ChatPanel';
import { GameOverModal, RulesModal, SpecialChoiceModal } from './components/Modals';

export function App({ onBack, onDrawImage }: { onBack: () => void; onDrawImage: () => void }) {
  const [room, setRoom] = useState<ClientRoomState | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHostConsole, setShowHostConsole] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const prevPhaseRef = useRef<string | null>(null);

  const [chatTab, setChatTab] = useState<ChatTab>('public');
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [unreadByPeer, setUnreadByPeer] = useState<Record<string, number>>({});
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const prevThreadCountsRef = useRef<Record<string, number>>({});
  const chatTabRef = useRef(chatTab);
  const activePeerRef = useRef(activePeerId);
  chatTabRef.current = chatTab;
  activePeerRef.current = activePeerId;

  const showError = (msg: string) => {
    setError(msg);
    setTimeout(() => {
      setError((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  useEffect(() => {
    const onRoomState = (next: ClientRoomState) => {
      // Detect new incoming private messages for unread badge
      const prevCounts = prevThreadCountsRef.current;
      const newUnread: Record<string, number> = {};
      for (const [peerId, msgs] of Object.entries(next.privateThreads)) {
        const prevLen = prevCounts[peerId] ?? 0;
        if (msgs.length > prevLen) {
          const added = msgs.slice(prevLen).filter((m) => m.fromId !== next.viewerId).length;
          if (
            added > 0 &&
            !(chatTabRef.current === 'private' && activePeerRef.current === peerId)
          ) {
            newUnread[peerId] = added;
          }
        }
        prevCounts[peerId] = msgs.length;
      }
      if (Object.keys(newUnread).length > 0) {
        setUnreadByPeer((prev) => {
          const copy = { ...prev };
          for (const [pid, cnt] of Object.entries(newUnread)) {
            copy[pid] = (copy[pid] ?? 0) + cnt;
          }
          return copy;
        });
      }

      if (next.phase === 'finished' && prevPhaseRef.current !== 'finished') {
        setSummaryOpen(true);
      } else if (next.phase !== 'finished') {
        setSummaryOpen(false);
      }
      prevPhaseRef.current = next.phase;

      setRoom(next);

    };

    let active = true;
    let joinedSocketId: string | undefined;
    const join = () => {
      const socketId = socket.id;
      if (!socket.connected || joinedSocketId === socketId) return;
      joinedSocketId = socketId;
      setJoinError(null);
      void emitAck('roulette:join').catch((err: Error) => {
        if (active && socket.id === socketId) {
          joinedSocketId = undefined;
          setJoinError(err.message);
        }
      });
    };

    const onKicked = (payload?: { reason?: string }) => {
      setRoom(null);
      setShowHostConsole(false);
      setJoinError(payload?.reason || '你已被房主移出房间');
    };

    const onPublicChat = ({ roomCode, entry }: { roomCode: string; entry: LogEntry }) => {
      setRoom((current) => current?.roomCode === roomCode
        ? { ...current, logs: [...current.logs, entry].slice(-200) }
        : current);
    };

    socket.on('room:state', onRoomState);
    socket.on('chat:public_append', onPublicChat);
    socket.on('room:kicked', onKicked);
    // The main room sends state_update after it has restored membership.
    socket.on('state_update', join);
    join();

    return () => {
      active = false;
      socket.off('room:state', onRoomState);
      socket.off('chat:public_append', onPublicChat);
      socket.off('room:kicked', onKicked);
      socket.off('state_update', join);
      if (socket.connected) socket.emit('roulette:leave');
    };
  }, []);

  const handleSelectPrivateChat = (player: PlayerView) => {
    setActivePeerId(player.id);
    setChatTab('private');
    setMobileDrawerOpen(true);
    setUnreadByPeer((prev) => {
      const copy = { ...prev };
      delete copy[player.id];
      return copy;
    });
  };

  const handleSelectPeer = (peerId: string) => {
    setActivePeerId(peerId);
    setUnreadByPeer((prev) => {
      const copy = { ...prev };
      delete copy[peerId];
      return copy;
    });
  };

  const handleTabChange = (tab: ChatTab) => {
    setChatTab(tab);
    if (tab === 'private' && activePeerId) {
      setUnreadByPeer((prev) => {
        const copy = { ...prev };
        delete copy[activePeerId];
        return copy;
      });
    }
  };

  if (!room) {
    return (
      <section className="h-full bg-canvas text-slate-950 p-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
          <ArrowLeft size={16} /> 返回大厅
        </button>
        <p role="status" className="mt-4 text-sm">{joinError || '正在进入轮盘牌桌…'}</p>
      </section>
    );
  }

  const totalUnread = Object.values(unreadByPeer).reduce((a, b) => a + b, 0);

  return (
    <div className="roulette-table h-full overflow-y-auto bg-canvas text-slate-950 flex flex-col">
      <TopBar
        onDrawImage={onDrawImage}
        room={room}
        onBack={onBack}
        onOpenRules={() => setShowRules(true)}
        onToggleHostConsole={
          room.isHost ? () => setShowHostConsole((v) => !v) : undefined
        }
        showHostConsole={showHostConsole}
      />

      {/* Toast Error */}
      {error && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-[70] bg-red-50 border border-red-500/60 text-red-900 px-4 py-2 rounded-xl text-xs font-medium shadow-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-4 flex flex-col lg:flex-row gap-4 pb-20 lg:pb-4">
        {/* Left: Table + Host Console + Action Console */}
        <div className="flex-1 min-w-0 space-y-3 sm:space-y-4">
          {room.isHost && showHostConsole && (
            <HostConsole
              room={room}
              onClose={() => setShowHostConsole(false)}
              onError={showError}
            />
          )}

          <PlayerTable
            room={room}
            onSelectPrivateChat={handleSelectPrivateChat}
          />

          <ActionConsole
            room={room}
            onError={showError}
            onOpenSummary={() => setSummaryOpen(true)}
          />
        </div>

        {/* Right (Desktop): Chat & Battle Log */}
        <aside className="hidden lg:block w-[370px] xl:w-[400px] shrink-0 h-[calc(100vh-5.5rem)] sticky top-16">
          <ChatPanel
            room={room}
            activeTab={chatTab}
            onTabChange={handleTabChange}
            activePeerId={activePeerId}
            onSelectPeer={handleSelectPeer}
            unreadByPeer={unreadByPeer}
            onError={showError}
          />
        </aside>
      </main>

      {/* Mobile Pull-up Drawer for Chat & Battle Log */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40">
        {mobileDrawerOpen && (
          <div className="h-[62vh] bg-canvas border-t border-amber-500/40 shadow-2xl px-2 pt-2 pb-12">
            <ChatPanel
              room={room}
              activeTab={chatTab}
              onTabChange={handleTabChange}
              activePeerId={activePeerId}
              onSelectPeer={handleSelectPeer}
              unreadByPeer={unreadByPeer}
              onError={showError}
            />
          </div>
        )}

        <button
          onClick={() => setMobileDrawerOpen((v) => !v)}
          className="w-full bg-surface/95 backdrop-blur-md border-t border-amber-500/30 px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-amber-900"
        >
          <span className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-amber-700" />
            <span>公屏 / 私聊密谈 / 系统战报</span>
            {totalUnread > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-red-700 text-white text-[10px] font-bold">
                {totalUnread} 条新私聊
              </span>
            )}
          </span>
          {mobileDrawerOpen ? (
            <ChevronDown className="w-4 h-4 text-slate-600" />
          ) : (
            <ChevronUp className="w-4 h-4 text-slate-600" />
          )}
        </button>
      </div>

      {/* Modals */}
      <SpecialChoiceModal room={room} onError={showError} />
      <GameOverModal
        room={room}
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        onRestart={
          room.isHost
            ? () => {
                emitAck('host:startGame').catch((err) =>
                  showError(err instanceof Error ? err.message : '重启失败')
                );
              }
            : undefined
        }
        onResetToLobby={
          room.isHost
            ? () => {
                emitAck('host:resetToLobby').catch((err) =>
                  showError(err instanceof Error ? err.message : '重置失败')
                );
              }
            : undefined
        }
      />
      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
}

export default App;
