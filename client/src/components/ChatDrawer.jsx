import { memo, useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ChevronRight, Smile, GripHorizontal, Megaphone } from 'lucide-react';
import { EMOJIS } from '../data/emojis';

function ChatDrawer({
  messages,
  isHost,
  onSendMessage,
  inline = false,
  danmakuEnabled = true,
  onToggleDanmaku,
}) {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState('');
  const [asDanmaku, setAsDanmaku] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [lastSeenCount, setLastSeenCount] = useState(messages.length);
  const endRef = useRef(null);

  const [box, setBox] = useState(() => {
    if (typeof window === 'undefined') return { x: 8, y: 8, w: 320, h: 400 };
    const isMobile = window.innerWidth < 768;
    if (isMobile) {
      const w = Math.min(320, window.innerWidth - 16);
      const h = Math.min(260, Math.max(180, Math.round(window.innerHeight * 0.36)));
      const x = Math.max(8, window.innerWidth - w - 8);
      const y = Math.max(8, Math.round(window.innerHeight * 0.52) - Math.round(h / 2));
      return { x, y, w, h };
    }
    const w = Math.min(340, window.innerWidth - 16);
    const h = Math.min(Math.round(window.innerHeight * 0.68), window.innerHeight - 24);
    const x = Math.max(8, window.innerWidth - w - 8);
    return { x, y: 8, w, h };
  });

  const actionRef = useRef(null);

  useEffect(() => {
    const onPointerMove = (e) => {
      const act = actionRef.current;
      if (!act) return;
      const dx = e.clientX - act.startX;
      const dy = e.clientY - act.startY;
      const maxW = window.innerWidth - 16;
      const maxH = window.innerHeight - 16;

      if (act.type === 'drag') {
        const nextX = Math.min(Math.max(8, act.orig.x + dx), Math.max(8, window.innerWidth - act.orig.w - 8));
        const nextY = Math.min(Math.max(8, act.orig.y + dy), Math.max(8, window.innerHeight - act.orig.h - 8));
        setBox((prev) => ({ ...prev, x: nextX, y: nextY }));
      } else if (act.type === 'resize-br') {
        const nextW = Math.min(maxW - act.orig.x, Math.max(200, act.orig.w + dx));
        const nextH = Math.min(maxH - act.orig.y, Math.max(160, act.orig.h + dy));
        setBox((prev) => ({ ...prev, w: nextW, h: nextH }));
      } else if (act.type === 'resize-bl') {
        const rawW = act.orig.w - dx;
        const clampedW = Math.min(act.orig.x + act.orig.w - 8, Math.max(200, rawW));
        const nextX = act.orig.x + (act.orig.w - clampedW);
        const nextH = Math.min(maxH - act.orig.y, Math.max(160, act.orig.h + dy));
        setBox((prev) => ({ ...prev, x: nextX, w: clampedW, h: nextH }));
      }
    };

    const onPointerUp = () => {
      actionRef.current = null;
    };

    const onResize = () => {
      setBox((prev) => {
        const maxW = Math.max(200, window.innerWidth - 16);
        const maxH = Math.max(160, window.innerHeight - 16);
        const w = Math.min(prev.w, maxW);
        const h = Math.min(prev.h, maxH);
        const x = Math.min(Math.max(8, prev.x), Math.max(8, window.innerWidth - w - 8));
        const y = Math.min(Math.max(8, prev.y), Math.max(8, window.innerHeight - h - 8));
        return { x, y, w, h };
      });
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setLastSeenCount(messages.length);
      endRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages.length, open]);

  const unread = open ? 0 : Math.max(0, messages.length - lastSeenCount);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage({ text: text.trim(), asDanmaku: isHost && asDanmaku });
    setText('');
  };

  const handleSendEmoji = (emoji) => {
    onSendMessage({ text: '', imageUrl: emoji.url });
    setShowEmojis(false);
    setEmojiSearch('');
  };

  const filteredEmojis = emojiSearch.trim()
    ? EMOJIS.filter((e) => e.name.toLowerCase().includes(emojiSearch.trim().toLowerCase()))
    : EMOJIS;

  if (!inline && !open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed top-2 right-2 z-30 flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/85 backdrop-blur-md px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-lg hover:bg-slate-800 cursor-pointer"
      >
        <MessageSquare className="h-3.5 w-3.5 text-cyan-400" />
        <span>频道</span>
        {unread > 0 && (
          <span className="rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      style={
        inline
          ? undefined
          : {
              left: `${box.x}px`,
              top: `${box.y}px`,
              width: `${box.w}px`,
              height: `${box.h}px`,
            }
      }
      className={
        inline
          ? 'relative flex h-full w-full flex-col rounded-xl border border-cyan-500/30 bg-slate-950/95 shadow-lg overflow-hidden'
          : 'fixed z-30 flex flex-col rounded-2xl border border-slate-700/80 bg-slate-950/95 shadow-2xl'
      }
    >
      {/* 标题栏（悬浮模式可拖动，内嵌模式固定） */}
      <div
        onPointerDown={
          inline
            ? undefined
            : (e) => {
                actionRef.current = {
                  type: 'drag',
                  startX: e.clientX,
                  startY: e.clientY,
                  orig: { ...box },
                };
              }
        }
        className={`flex items-center justify-between border-b border-slate-800 ${
          inline ? 'px-2.5 py-1.5 bg-slate-900/70' : 'px-3 py-2 cursor-move touch-none select-none'
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-200">
          {!inline && <GripHorizontal className="h-4 w-4 text-slate-400" />}
          <MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-400" />
          <span>{inline ? '游戏日志 & 频道' : '公共频道 & 战报'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {onToggleDanmaku && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onToggleDanmaku}
              title={danmakuEnabled ? '点击关闭屏幕弹幕' : '点击开启屏幕弹幕'}
              className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                danmakuEnabled
                  ? 'border-cyan-500/40 bg-cyan-950/50 text-cyan-300 hover:bg-cyan-900/60'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Megaphone className="h-3 w-3" />
              <span>{danmakuEnabled ? '弹幕开' : '弹幕关'}</span>
            </button>
          )}
          {!inline && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
              title="收起聊天"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className={`flex-1 overflow-y-auto ${inline ? 'p-2 space-y-1.5' : 'p-2.5 space-y-2'} text-xs`}>
        {messages.map((m) => {
          if (m.type === 'alert') {
            return (
              <div
                key={m.id}
                className="rounded-lg border border-amber-500/30 bg-amber-950/40 px-2 py-1 text-amber-200 leading-relaxed"
              >
                {m.text}
              </div>
            );
          }
          if (m.type === 'system') {
            return (
              <div
                key={m.id}
                className="rounded-lg bg-slate-900/80 px-2 py-1 text-cyan-300/90 leading-relaxed"
              >
                {m.text}
              </div>
            );
          }
          const roleBadge =
            m.senderRole === 'host'
              ? 'text-indigo-300'
              : m.senderRole === 'spectator'
              ? 'text-slate-400'
              : 'text-emerald-300';
          return (
            <div key={m.id} className="leading-relaxed break-words">
              <span className={`font-bold ${roleBadge}`}>
                {m.senderRole === 'host' ? '[GM]' : m.senderRole === 'spectator' ? '[观众]' : ''}
                {m.senderName}:{' '}
              </span>
              {m.text && <span className="text-slate-200">{m.text}</span>}
              {m.imageUrl && (
                <div className="mt-1">
                  <img
                    src={m.imageUrl}
                    alt="表情包"
                    loading="lazy"
                    className="max-h-28 max-w-[140px] rounded-lg border border-slate-700/60 bg-slate-900 object-contain"
                  />
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* 表情包选择面板 */}
      {showEmojis && (
        <div className="border-t border-slate-800 bg-slate-900/95 p-2">
          <input
            type="text"
            placeholder="搜索表情包..."
            value={emojiSearch}
            onChange={(e) => setEmojiSearch(e.target.value)}
            className="mb-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <div className="grid grid-cols-4 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
            {filteredEmojis.map((em) => (
              <button
                key={em.url}
                type="button"
                onClick={() => handleSendEmoji(em)}
                title={em.name}
                className="flex flex-col items-center rounded-lg border border-slate-800 bg-slate-950/70 p-1 hover:border-cyan-500/60 hover:bg-slate-800 cursor-pointer"
              >
                <img
                  src={em.url}
                  alt={em.name}
                  loading="lazy"
                  className="h-10 w-10 object-contain rounded"
                />
                <span className="mt-0.5 w-full truncate text-center text-[10px] text-slate-300">
                  {em.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 border-t border-slate-800 p-2">
        <button
          type="button"
          onClick={() => setShowEmojis((v) => !v)}
          className={`rounded-lg p-1.5 transition cursor-pointer ${
            showEmojis ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
          title="表情包"
        >
          <Smile className="h-4 w-4" />
        </button>
        {isHost && (
          <button
            type="button"
            onClick={() => setAsDanmaku((v) => !v)}
            className={`rounded-lg p-1.5 transition cursor-pointer ${
              asDanmaku
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
            title={asDanmaku ? '弹幕模式已开启（发送全屏弹幕）' : '点击开启全屏弹幕发送'}
          >
            <Megaphone className="h-4 w-4" />
          </button>
        )}
        <input
          type="text"
          maxLength={300}
          placeholder={isHost && asDanmaku ? '发送全屏弹幕公告...' : '发送消息...'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-cyan-600 p-1.5 text-white hover:bg-cyan-500 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>

      {/* 左下角与右下角缩放手柄（仅悬浮模式） */}
      {!inline && (
        <>
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              actionRef.current = {
                type: 'resize-bl',
                startX: e.clientX,
                startY: e.clientY,
                orig: { ...box },
              };
            }}
            title="拖拽缩放"
            className="absolute bottom-0 left-0 h-7 w-7 md:h-5 md:w-5 cursor-nesw-resize touch-none flex items-end justify-start p-1"
          >
            <span className="h-2.5 w-2.5 border-b-2 border-l-2 border-slate-500/80 rounded-bl-sm" />
          </div>
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              actionRef.current = {
                type: 'resize-br',
                startX: e.clientX,
                startY: e.clientY,
                orig: { ...box },
              };
            }}
            title="拖拽缩放"
            className="absolute bottom-0 right-0 h-7 w-7 md:h-5 md:w-5 cursor-nwse-resize touch-none flex items-end justify-end p-1"
          >
            <span className="h-2.5 w-2.5 border-b-2 border-r-2 border-slate-500/80 rounded-br-sm" />
          </div>
        </>
      )}
    </div>
  );
}

export default memo(ChatDrawer);
