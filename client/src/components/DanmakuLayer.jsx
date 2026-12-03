import { memo, useEffect, useRef, useState } from 'react';

const TRACKS = [48, 82, 116, 150];

function DanmakuLayer({ messages, enabled = true }) {
  const [items, setItems] = useState([]);
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);
  const trackIdxRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
    }
  }, [enabled]);

  useEffect(() => {
    if (!initializedRef.current) {
      // 首次加载时记录已有历史消息，只对后续新产生的系统公告发射弹幕
      for (const m of messages) {
        seenIdsRef.current.add(m.id);
      }
      initializedRef.current = true;
      return;
    }

    const newlyAdded = [];
    for (const m of messages) {
      if (seenIdsRef.current.has(m.id)) continue;
      seenIdsRef.current.add(m.id);
      if (!enabled) continue;
      if (m.type === 'system' || m.type === 'alert') {
        const lane = TRACKS[trackIdxRef.current % TRACKS.length];
        trackIdxRef.current += 1;
        newlyAdded.push({
          id: m.id,
          text: m.text,
          type: m.type,
          top: lane,
        });
      }
    }

    if (enabled && newlyAdded.length > 0) {
      setItems((prev) => [...prev, ...newlyAdded].slice(-20));
    }
  }, [messages, enabled]);

  const removeItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  if (!enabled || items.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {items.map((item) => (
        <div
          key={item.id}
          onAnimationEnd={() => removeItem(item.id)}
          style={{ top: `${item.top}px`, left: 0 }}
          className={`animate-danmaku absolute whitespace-nowrap rounded-full border px-3.5 py-1 text-xs sm:text-sm font-bold shadow-lg ${
            item.type === 'alert'
              ? 'border-amber-400/60 bg-rose-950/90 text-amber-200 shadow-rose-950/40'
              : 'border-cyan-400/40 bg-slate-900/90 text-cyan-200 shadow-slate-950/40'
          }`}
        >
          {item.text}
        </div>
      ))}
    </div>
  );
}

export default memo(DanmakuLayer);
