import { memo, useEffect, useId, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, StickyNote, Eraser, Settings } from 'lucide-react';

const STAR_NODES = {
  1: { id: 1, label: '1', tag: '边缘', x: 120, y: 280 },
  2: { id: 2, label: '2', tag: '外环', x: 290, y: 120 },
  3: { id: 3, label: '3', tag: '外环', x: 290, y: 440 },
  4: { id: 4, label: '4', tag: '中央', x: 380, y: 280 },
  5: { id: 5, label: '5', tag: '中央', x: 580, y: 280 },
  6: { id: 6, label: '6', tag: '外环', x: 640, y: 110 },
  7: { id: 7, label: '7', tag: '外环', x: 640, y: 450 },
  8: { id: 8, label: '8', tag: '外环', x: 790, y: 190 },
  9: { id: 9, label: '9', tag: '边缘', x: 880, y: 340 },
};

const STAR_EDGES = [
  [1, 2], [1, 3], [1, 4],
  [2, 4], [2, 6],
  [3, 4], [3, 7],
  [4, 5],
  [5, 6], [5, 7], [5, 8],
  [6, 8],
  [7, 9],
  [8, 9],
];

function animatePlanetClick(node) {
  if (!node.closest('[data-theme="theme_macaron_day"]')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const planet = node.querySelector('.df-star-face');
  const ripple = node.querySelector('.df-star-click-ripple');
  for (const element of [planet, ripple]) {
    for (const animation of element.getAnimations()) animation.cancel();
  }

  planet.animate(
    [{ scale: 1 }, { scale: 0.93, offset: 0.24 }, { scale: 1.055, offset: 0.62 }, { scale: 1 }],
    { duration: 340, easing: 'ease-out' },
  );
  ripple.animate(
    [{ scale: 0.9, opacity: 0.85 }, { scale: 1.48, opacity: 0 }],
    { duration: 450, easing: 'ease-out' },
  );
}

function getStarsWithinRangeClient(originStar, range, clearedSet) {
  const result = new Set();
  if (!originStar) return result;
  if (!clearedSet.has(originStar)) result.add(originStar);
  if (range >= 999) {
    for (let s = 1; s <= 9; s++) {
      if (!clearedSet.has(s)) result.add(s);
    }
    return result;
  }
  const adj = {};
  for (let s = 1; s <= 9; s++) adj[s] = [];
  for (const [a, b] of STAR_EDGES) {
    adj[a].push(b);
    adj[b].push(a);
  }
  const visited = new Set([originStar]);
  const queue = [{ star: originStar, dist: 0 }];
  while (queue.length > 0) {
    const { star, dist } = queue.shift();
    if (dist >= range) continue;
    for (const next of adj[star] || []) {
      if (visited.has(next) || clearedSet.has(next)) continue;
      visited.add(next);
      result.add(next);
      queue.push({ star: next, dist: dist + 1 });
    }
  }
  return result;
}

function StarMapSVG({
  gameState,
  selfPlayer,
  showSecretStar,
  selectingTargetForCard,
  onSelectStar,
  onCancelTarget,
  onOpenSettings,
}) {
  const planetLightingId = useId();
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const notesKey = `dark_forest_notes_${gameState.roomId}_${gameState.self.id}`;
  const [starNotes, setStarNotes] = useState(() => {
    try {
      const saved = localStorage.getItem(notesKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [editingStarId, setEditingStarId] = useState(null);
  const [noteInput, setNoteInput] = useState('');
  const notePopupRef = useRef(null);

  useEffect(() => {
    if (!editingStarId) return;
    const handleOutside = (e) => {
      if (notePopupRef.current && notePopupRef.current.contains(e.target)) return;
      if (e.target.closest && e.target.closest('[data-star-node="true"]')) return;
      setEditingStarId(null);
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [editingStarId]);

  useEffect(() => {
    try {
      localStorage.setItem(notesKey, JSON.stringify(starNotes));
    } catch {
      // ignore storage quota errors
    }
  }, [notesKey, starNotes]);

  const isHost = gameState.self.role === 'host';
  const isEnded = gameState.status === 'ended';
  const destroyedSet = new Set(gameState.destroyedStars || []);
  const clearedSet = new Set(gameState.clearedStars || []);

  // 按星系统计在途打击
  const strikesByStar = {};
  for (const s of gameState.inTransitStrikes || []) {
    if (!strikesByStar[s.targetStar]) strikesByStar[s.targetStar] = [];
    strikesByStar[s.targetStar].push(s);
  }

  // 按星系统计玩家（主持人或复盘阶段可见全部，游戏中玩家仅可见自己且未隐藏时）
  const playersByStar = {};
  if (isHost || isEnded) {
    for (const p of gameState.players || []) {
      if (p.starId) {
        if (!playersByStar[p.starId]) playersByStar[p.starId] = [];
        playersByStar[p.starId].push(p);
      }
    }
  } else if (selfPlayer?.starId && showSecretStar) {
    playersByStar[selfPlayer.starId] = [selfPlayer];
  }

  const broadcastTarget = gameState.pendingBroadcast?.targetStar || null;
  const allowedBroadcastStars =
    selectingTargetForCard?.category === 'broadcast' && selfPlayer?.starId
      ? getStarsWithinRangeClient(selfPlayer.starId, selectingTargetForCard.rangeValue, clearedSet)
      : null;

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setScale((s) => Math.min(2.6, Math.max(0.75, +(s + delta).toFixed(2))));
  };

  const handlePointerDown = (e) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setPan({
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="df-themed-starmap relative flex h-full w-full items-center justify-center overflow-hidden touch-none cursor-grab active:cursor-grabbing"
    >
      {/* 右下角手动缩放控制条 */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="df-map-tools absolute bottom-2 right-2 z-20 flex items-center gap-1 rounded-xl bg-slate-950/50 backdrop-blur-sm p-1"
      >
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(2.6, +(s + 0.25).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
          title="放大星图"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <span className="px-1 text-[10px] font-semibold text-slate-300 min-w-[36px] text-center">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.75, +(s - 0.25).toFixed(2)))}
          className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
          title="缩小星图"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setScale(1);
            setPan({ x: 0, y: 0 });
          }}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
          title="重置视图"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        {Object.keys(starNotes).length > 0 && (
          <button
            type="button"
            onClick={() => setStarNotes({})}
            className="rounded-lg p-1.5 text-amber-300 hover:bg-slate-800 cursor-pointer"
            title="清空我的所有星图备注"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="背景模糊度设置"
          title="背景模糊度设置"
          className="rounded-lg p-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 左下角提示：可点击星系写私人备注 */}
      {!selectingTargetForCard && !editingStarId && (
        <div className="pointer-events-none absolute bottom-2 left-2 z-10 hidden sm:flex items-center gap-1 rounded-lg bg-slate-900/75 border border-slate-800 px-2 py-1 text-[10px] text-slate-400">
          <StickyNote className="h-3 w-3 text-amber-400" />
          <span>点击任意星系可添加/编辑私人备注</span>
        </div>
      )}

      {/* 星系备注编辑浮窗 */}
      {editingStarId && (
        <div
          ref={notePopupRef}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-slate-900/95 backdrop-blur-md px-3 py-2 shadow-2xl"
        >
          <StickyNote className="h-4 w-4 text-amber-400 shrink-0" />
          <span className="text-xs font-bold text-amber-200 shrink-0">
            {editingStarId}号备注:
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = noteInput.trim().slice(0, 20);
              setStarNotes((prev) => {
                const next = { ...prev };
                if (clean) next[editingStarId] = clean;
                else delete next[editingStarId];
                return next;
              });
              setEditingStarId(null);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              autoFocus
              maxLength={20}
              placeholder="如：疑似Bob / 有监听"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="w-36 sm:w-44 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              保存
            </button>
            {starNotes[editingStarId] && (
              <button
                type="button"
                onClick={() => {
                  setStarNotes((prev) => {
                    const next = { ...prev };
                    delete next[editingStarId];
                    return next;
                  });
                  setEditingStarId(null);
                }}
                className="rounded-lg bg-rose-600/80 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                清除
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingStarId(null)}
              className="rounded-lg bg-slate-700 px-2 py-1 text-xs text-slate-200 hover:bg-slate-600 cursor-pointer"
            >
              取消
            </button>
          </form>
        </div>
      )}

      {/* 选目标提示条 */}
      {selectingTargetForCard && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border border-cyan-400/50 bg-slate-900/95 px-3 py-1 text-xs text-cyan-200 shadow-lg">
          <span>
            正在为 <strong className="text-amber-300">【{selectingTargetForCard.name}】</strong> 选择目标星系
            {selectingTargetForCard.category === 'broadcast'
              ? `（仅限范围 ≤ ${selectingTargetForCard.rangeValue >= 999 ? '∞' : selectingTargetForCard.rangeValue}）`
              : '（点击星图节点）'}
          </span>
          <button
            onClick={onCancelTarget}
            className="rounded-full bg-slate-700 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            取消
          </button>
        </div>
      )}

      <svg
        viewBox="0 0 1000 560"
        className="h-full w-full max-h-full max-w-full select-none transition-transform duration-75"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          transformOrigin: 'center center',
        }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <radialGradient id={planetLightingId} cx="29%" cy="24%" r="79%">
            <stop stopColor="white" stopOpacity=".8" />
            <stop offset=".64" stopColor="white" stopOpacity="0" />
            <stop offset="1" stopColor="#63587b" stopOpacity=".22" />
          </radialGradient>
          <radialGradient id="nebulaGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.14" />
            <stop offset="60%" stopColor="#312e81" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0" />
          </radialGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="4" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* 背景星云 */}
        <rect className="df-map-nebula" x="0" y="0" width="1000" height="560" fill="url(#nebulaGlow)" />

        {/* 星际连线 */}
        {STAR_EDGES.map(([a, b]) => {
          const nA = STAR_NODES[a];
          const nB = STAR_NODES[b];
          const cleared = clearedSet.has(a) || clearedSet.has(b);
          return (
            <line
              key={`${a}-${b}`}
              className="df-map-edge"
              x1={nA.x}
              y1={nA.y}
              x2={nB.x}
              y2={nB.y}
              stroke={cleared ? '#334155' : '#38bdf8'}
              strokeOpacity={cleared ? 0.25 : 0.35}
              strokeWidth={cleared ? 1.5 : 2.5}
              strokeDasharray={cleared ? '6 6' : undefined}
            />
          );
        })}

        {/* 星系节点 1~9 */}
        {Object.values(STAR_NODES).map((node) => {
          const isCleared = clearedSet.has(node.id);
          const isDestroyed = destroyedSet.has(node.id);
          const starStrikes = strikesByStar[node.id] || [];
          const hasStrike = starStrikes.length > 0;
          const isBroadcastTarget = broadcastTarget === node.id;
          const isMyStar = selfPlayer?.starId === node.id && showSecretStar;
          const occupants = playersByStar[node.id] || [];
          const inBroadcastRange = !allowedBroadcastStars || allowedBroadcastStars.has(node.id);
          const matchesStrategyRule =
            selectingTargetForCard?.templateId !== 'str_civilization_years' || isDestroyed;
          const canSelect = Boolean(
            selectingTargetForCard && !isCleared && inBroadcastRange && matchesStrategyRule
          );

          let fill = 'var(--df-planet-fill, #0f172a)';
          let stroke = 'var(--df-planet-border, #38bdf8)';
          if (isCleared) {
            fill = '#1e1b4b';
            stroke = '#475569';
          } else if (isDestroyed) {
            fill = '#450a0a';
            stroke = '#f87171';
          } else if (isMyStar) {
            fill = 'var(--df-home-planet-fill, #083344)';
            stroke = 'var(--df-home-planet-border, #22d3ee)';
          }

          return (
            <g
              key={node.id}
              data-star-node="true"
              data-star-state={isCleared ? 'cleared' : isDestroyed ? 'destroyed' : isMyStar ? 'home' : 'normal'}
              onClick={(e) => {
                e.stopPropagation();
                if (dragRef.current.moved || (selectingTargetForCard && !canSelect)) return;
                animatePlanetClick(e.currentTarget);
                if (selectingTargetForCard) {
                  onSelectStar(node.id);
                } else {
                  setEditingStarId(node.id);
                  setNoteInput(starNotes[node.id] || '');
                }
              }}
              className="cursor-pointer"
            >
              {/* 在途打击红色脉冲圈 */}
              {hasStrike && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={46}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="3.5"
                  className="animate-pulse"
                />
              )}

              {/* 广播目标琥珀色信号圈 */}
              {isBroadcastTarget && (
                <circle
                  className="df-star-broadcast"
                  cx={node.x}
                  cy={node.y}
                  r={50}
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="3"
                  strokeDasharray="6 4"
                />
              )}

              {/* 可点击选目标高亮圈 */}
              {canSelect && (
                <circle
                  className="df-star-target"
                  cx={node.x}
                  cy={node.y}
                  r={44}
                  fill="rgba(34,211,238,0.08)"
                  stroke="#22d3ee"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                />
              )}

              <circle
                className="df-star-click-ripple"
                cx={node.x}
                cy={node.y}
                r={35}
                aria-hidden="true"
              />

              <g className="df-star-face">
                <circle
                  className={!isCleared && !isDestroyed ? 'df-star-body df-star-ring' : 'df-star-body'}
                  cx={node.x}
                  cy={node.y}
                  r={33}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={isMyStar ? 4.5 : 3}
                  filter={!isCleared ? 'url(#glow)' : undefined}
                />
                <circle
                  className="df-star-lighting"
                  cx={node.x}
                  cy={node.y}
                  r={33}
                  fill={`url(#${planetLightingId})`}
                  aria-hidden="true"
                />
                {!isCleared && !isDestroyed && (
                  <circle
                    className="df-star-shimmer"
                    cx={node.x}
                    cy={node.y}
                    r={33}
                    pathLength={100}
                    aria-hidden="true"
                  />
                )}

                <text
                  className="df-star-number"
                  x={node.x}
                  y={node.y + 9}
                  textAnchor="middle"
                  fill={isCleared ? '#64748b' : '#f8fafc'}
                  fontSize="26"
                  fontWeight="bold"
                >
                  {node.label}
                </text>
              </g>

              {/* 星系标签 */}
              <text
                className="df-star-label"
                x={node.x}
                y={node.y + 54}
                textAnchor="middle"
                fill="#cbd5e1"
                fontSize="15"
                fontWeight="600"
              >
                {isCleared ? '已降维清除' : isDestroyed ? '恒星毁灭' : node.tag}
              </text>

              {/* 私人备注便签（仅自己可见） */}
              {starNotes[node.id] && (
                <g transform={`translate(${node.x}, ${node.y + 72})`}>
                  <rect
                    x={-68}
                    y={-12}
                    width={136}
                    height={20}
                    rx="6"
                    fill="rgba(120, 53, 15, 0.88)"
                    stroke="#f59e0b"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="2"
                    textAnchor="middle"
                    fill="#fde68a"
                    fontSize="12"
                    fontWeight="bold"
                  >
                    📝 {starNotes[node.id]}
                  </text>
                </g>
              )}

              {/* 在途打击角标 */}
              {hasStrike && (
                <g transform={`translate(${node.x + 22}, ${node.y - 38})`}>
                  <rect
                    x="0"
                    y="0"
                    width={isHost || isEnded ? 76 : 44}
                    height="24"
                    rx="12"
                    fill="#dc2626"
                  />
                  <text
                    x={isHost || isEnded ? 38 : 22}
                    y="16"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="13"
                    fontWeight="bold"
                  >
                    {isHost || isEnded
                      ? `🚀${starStrikes.map((s) => `${s.remainingRounds}轮`).join(',')}`
                      : `🚀×${starStrikes.length}`}
                  </text>
                </g>
              )}

              {/* 玩家/母星坐标徽章 */}
              {occupants.length > 0 && (
                <g transform={`translate(${node.x}, ${node.y - 46})`}>
                  <rect
                    x={-60}
                    y={-15}
                    width={120}
                    height={22}
                    rx="11"
                    fill={isHost ? '#312e81' : '#0e7490'}
                    stroke="#38bdf8"
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="0"
                    textAnchor="middle"
                    fill="#e0f2fe"
                    fontSize="13"
                    fontWeight="bold"
                  >
                    {isHost || isEnded
                      ? occupants.map((o) => `${o.nickname}${o.alive ? '' : '(亡)'}`).join(',')
                      : '★ 我的母星'}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default memo(StarMapSVG);
