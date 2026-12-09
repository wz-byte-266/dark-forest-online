import { getProfileSkinClass } from '../cosmetics.js';
import ProfileMeteors from './ProfileMeteors.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, Zap, RefreshCw, CheckCircle2, Trash2, Play, Pencil } from 'lucide-react';

const CATEGORY_STYLE = {
  broadcast: {
    border: 'border-sky-500/60',
    bg: 'from-sky-950/90 to-slate-900',
    badge: 'bg-sky-500/20 text-sky-300',
    label: '广播',
  },
  strike: {
    border: 'border-rose-500/60',
    bg: 'from-rose-950/90 to-slate-900',
    badge: 'bg-rose-500/20 text-rose-300',
    label: '打击',
  },
  building: {
    border: 'border-emerald-500/60',
    bg: 'from-emerald-950/90 to-slate-900',
    badge: 'bg-emerald-500/20 text-emerald-300',
    label: '建设',
  },
  strategy: {
    border: 'border-amber-500/60',
    bg: 'from-amber-950/90 to-slate-900',
    badge: 'bg-amber-500/20 text-amber-300',
    label: '策略',
  },
  basic: {
    border: 'border-violet-500/60',
    bg: 'from-violet-950/90 to-slate-900',
    badge: 'bg-violet-500/20 text-violet-300',
    label: '基础',
  },
};

function PortraitCardDetails({ card, anchorRef, onDismiss }) {
  const popupRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      const popup = popupRef.current;
      const target = event.target;
      if (!popup?.getClientRects().length || !(target instanceof Element)) return;
      if (popup.contains(target) || target.closest('button')) return;
      onDismiss();
    };

    document.addEventListener('click', handleOutsideClick, true);
    return () => document.removeEventListener('click', handleOutsideClick, true);
  }, [onDismiss]);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const popup = popupRef.current;
    if (!anchor || !popup) return;

    const cardList = anchor.parentElement;
    const positionPopup = () => {
      const cardBounds = anchor.getBoundingClientRect();
      const listBounds = cardList.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      const visibleLeft = Math.max(0, cardBounds.left, listBounds.left);
      const visibleRight = Math.min(width, cardBounds.right, listBounds.right);
      const gap = 8;
      const bottom = height - cardBounds.top + gap;
      const maxHeight = height - bottom - gap;
      popup.style.visibility = visibleRight > visibleLeft && maxHeight > 0 ? 'visible' : 'hidden';
      popup.style.bottom = `${bottom}px`;
      popup.style.maxHeight = `${Math.max(0, maxHeight)}px`;
      const desiredLeft = (visibleLeft + visibleRight - popup.offsetWidth) / 2;
      popup.style.left = `${Math.max(gap, Math.min(desiredLeft, width - popup.offsetWidth - gap))}px`;
    };

    positionPopup();
    const observer = new ResizeObserver(positionPopup);
    observer.observe(cardList);
    observer.observe(popup);
    window.addEventListener('resize', positionPopup);
    cardList.addEventListener('scroll', positionPopup, { passive: true });
    anchor.addEventListener('transitionend', positionPopup);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', positionPopup);
      cardList.removeEventListener('scroll', positionPopup);
      anchor.removeEventListener('transitionend', positionPopup);
    };
  }, [anchorRef, card.id]);

  return createPortal(
    <div
      ref={popupRef}
      role="status"
      className="df-themed-panel invisible fixed z-40 hidden w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-200 shadow-xl max-md:portrait:block"
    >
      <div className="font-bold text-amber-300">{card.name}</div>
      <div>{card.description}</div>
    </div>,
    document.body,
  );
}

export default function HandArea({
  gameState,
  selfPlayer,
  cardSkin = 'card_default',
  showSecretStar,
  onToggleSecretStar,
  onPlayCard,
  onDiscardCard,
  onSwapCards,
  onDemolishBuilding,
  onInspectBuilding,
  onRenameSelf,
  onEndTurn,
  onOpenAllianceModal,
  onRequestPeace,
  onSynthesizeStrike,
}) {
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [swapMode, setSwapMode] = useState(false);
  const [swapIds, setSwapIds] = useState([]);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const selectedCardRef = useRef(null);

  if (!selfPlayer) return null;
  const profileSkinClass = getProfileSkinClass(selfPlayer.profileSkin);

  const isCurrentTurn =
    gameState.status === 'playing' &&
    gameState.currentPlayerId === selfPlayer.id &&
    selfPlayer.alive;
  const isMyTurn = isCurrentTurn && gameState.phase === 'action';

  const isFirstRound = gameState.roundNumber === 1;
  const canSwap = isMyTurn;
  const canPlay = isMyTurn && !isFirstRound;
  const maxDiscards = gameState.maxDiscardsPerTurn ?? (isFirstRound ? 1 : 2);
  const remainingDiscards = Math.max(0, maxDiscards - (gameState.discardsThisTurn || 0));
  const hasAlly = Boolean(selfPlayer.allyId);
  const aliveCount = (gameState.players || []).filter((p) => p.alive).length;
  const isTwoPlayerEndgame = gameState.status === 'playing' && aliveCount === 2;
  const canRequestPeace =
    isTwoPlayerEndgame &&
    gameState.phase === 'action' &&
    !gameState.pendingDeterrence &&
    selfPlayer.alive;

  const selectedCard = (selfPlayer.hand || []).find((c) => c.id === selectedCardId) || null;
  const getEffectiveCost = (card) => {
    if (!card) return 0;
    let c = Number(card.cost || 0);
    const evtId = gameState.currentEvent?.id;
    if (evtId === 'cost_plus_one') c += 1;
    else if (evtId === 'building_discount' && card.category === 'building') c = Math.max(0, c - 1);
    return c;
  };

  const toggleSwapCard = (id) => {
    setSwapIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= remainingDiscards) return prev;
      return [...prev, id];
    });
  };

  const handleConfirmSwap = () => {
    if (swapIds.length === 0) return;
    onSwapCards(swapIds);
    setSwapMode(false);
    setSwapIds([]);
    setSelectedCardId(null);
  };

  return (
    <div className="df-hand-area flex flex-col md:flex-row h-full w-full items-stretch gap-1.5 md:gap-2 rounded-2xl border border-slate-800/80 bg-slate-900/85 backdrop-blur-md p-1.5">
      {/* 左侧（移动端顶部）：自己名字、个人坐标、能量、建造牌 */}
      <div
        data-current-turn={isCurrentTurn || undefined}
        className={`df-self-seat relative rounded-xl flex w-full md:w-48 shrink-0 flex-col justify-between gap-1 border-b md:border-b-0 md:border-r border-slate-800 pb-1 md:pb-0 md:pr-1.5 ${profileSkinClass ? `p-1.5 md:pb-1.5 ${profileSkinClass}` : ''}`}
      >
        {selfPlayer.profileSkin === 'profile_orbit' && <ProfileMeteors />}
        <div className="flex items-center justify-between gap-1.5 md:flex-col md:items-stretch md:gap-1">
          {/* 自己的名字与改名 */}
          <div className="flex items-center justify-between gap-1 min-h-[20px] min-w-0">
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!nameInput) return;
                  onRenameSelf(nameInput);
                  setEditingName(false);
                }}
                className="flex w-full items-center gap-1"
              >
                <input
                  type="text"
                  autoFocus
                  maxLength={16}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="flex-1 min-w-0 rounded border border-cyan-500 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-100 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-cyan-600 px-1.5 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                >
                  存
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="rounded bg-slate-700 px-1 py-0.5 text-[10px] text-slate-200 cursor-pointer"
                >
                  ×
                </button>
              </form>
            ) : (
              <>
                <span className="truncate text-xs font-bold text-slate-100" title={selfPlayer.nickname}>
                  {selfPlayer.nickname}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(selfPlayer.nickname);
                    setEditingName(true);
                  }}
                  className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
                  title="修改自己的名字"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-1 shrink-0">
            <button
              onClick={onToggleSecretStar}
              className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-950/50 px-2 py-0.5 md:py-1 text-[11px] md:text-xs font-bold text-cyan-200 hover:bg-cyan-900/50 cursor-pointer"
              title="点击隐藏/显示秘密母星坐标"
            >
              {showSecretStar ? <Eye className="h-3 w-3 md:h-3.5 md:w-3.5" /> : <EyeOff className="h-3 w-3 md:h-3.5 md:w-3.5" />}
              <span>
                {showSecretStar
                  ? selfPlayer.starId
                    ? `母星: ${selfPlayer.starId}号`
                    : '待分配'
                  : '坐标已隐藏'}
              </span>
            </button>

            <span className="flex items-center gap-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 md:py-1 text-[11px] md:text-xs font-bold text-amber-300">
              <Zap className="h-3 w-3 md:h-3.5 md:w-3.5" /> {selfPlayer.energy}
            </span>
          </div>
        </div>

        {/* 自己面前的建设牌（可拆除） */}
        <div className="flex items-center gap-1.5 overflow-x-auto md:block md:flex-1 md:overflow-y-auto">
          <div className="shrink-0 text-[10px] text-slate-400 md:mb-0.5 flex flex-wrap items-center gap-1">
            <span>已建({selfPlayer.buildings.length})</span>
            {selfPlayer.techLockTurns > 0 && (
              <span className="rounded bg-rose-950/80 border border-rose-500/40 px-1 text-[9px] text-rose-300">
                🔒锁死{selfPlayer.techLockTurns}
              </span>
            )}
            {selfPlayer.blackDomainActive && (
              <span className="rounded bg-violet-950/80 border border-violet-500/40 px-1 text-[9px] text-violet-300">
                🕳️黑域
              </span>
            )}
            {selfPlayer.pendingHiddenBuilding && (
              <span className="rounded bg-purple-950/80 border border-purple-500/40 px-1 text-[9px] text-purple-300">
                🕵️下张暗置
              </span>
            )}
          </div>
          <div className="flex items-center md:flex-wrap gap-1">
            {selfPlayer.buildings.length === 0 && (
              <span className="text-[10px] text-slate-600 shrink-0">暂无建筑</span>
            )}
            {selfPlayer.buildings.map((b) => (
              <div
                key={b.id}
                onClick={() => onInspectBuilding && onInspectBuilding(b, selfPlayer.nickname)}
                className={`flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] cursor-pointer ${
                  b.hidden
                    ? 'bg-purple-950/60 border-purple-500/40 text-purple-200 hover:bg-purple-900/70'
                    : 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200 hover:bg-emerald-900/70'
                }`}
                title="点击查看建筑详情"
              >
                <span>
                  {b.name}
                  {b.hidden ? '(暗)' : ''}
                  {b.blackDomainStatus === 'removing' ? '(拆除中)' : ''}
                </span>
                {isMyTurn && b.blackDomainStatus !== 'removing' && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDemolishBuilding(b.id);
                    }}
                    className="text-rose-400 hover:text-rose-300 cursor-pointer"
                    title={
                      b.templateId === 'bld_black_domain'
                        ? '拆除黑洞（0⚡，当回合不可其他行动，下回合解除）'
                        : `拆除回收 ${Math.floor(b.cost / 2)} 能量`
                    }
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 右侧（移动端下方）：操作栏 + 横向手牌区 */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* 桌面端操作栏 + 选中卡牌详情 */}
        <div className="hidden md:flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
          <div className="flex items-center gap-1.5 min-w-0">
            {!selfPlayer.alive ? (
              <span className="rounded bg-rose-950/70 px-2 py-0.5 text-xs font-bold text-rose-400">
                已淘汰（观战中）
              </span>
            ) : isMyTurn ? (
              <>
                <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[11px] font-bold text-amber-300 animate-pulse">
                  你的回合{isFirstRound ? '（第1轮仅弃/换1张或结束）' : ''}
                </span>
                {!swapMode ? (
                  <>
                    {canSwap && (
                      <button
                        onClick={() => {
                          setSwapMode(true);
                          setSwapIds([]);
                          setSelectedCardId(null);
                        }}
                        disabled={remainingDiscards <= 0}
                        className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                        title={remainingDiscards > 0 ? `本回合还可弃牌 ${remainingDiscards} 张` : '本回合弃牌额度已用完'}
                      >
                        <RefreshCw className="h-3 w-3" /> 换牌 ({remainingDiscards}/{maxDiscards})
                      </button>
                    )}
                    <button
                      onClick={onEndTurn}
                      className="flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" /> 结束回合
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={handleConfirmSwap}
                      disabled={swapIds.length === 0}
                      className="rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500 disabled:opacity-40 cursor-pointer"
                    >
                      确认换牌 ({swapIds.length}张)
                    </button>
                    <button
                      onClick={() => {
                        setSwapMode(false);
                        setSwapIds([]);
                      }}
                      className="rounded-lg bg-slate-700 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-600 cursor-pointer"
                    >
                      取消
                    </button>
                  </>
                )}
              </>
            ) : (
              <span className="text-xs text-slate-400">
                {gameState.status === 'waiting' ? '等待主持人开始游戏...' : '等待其他玩家行动...'}
              </span>
            )}
            {hasAlly && selfPlayer.alive && (
              <button
                onClick={onOpenAllianceModal}
                className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/70 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-900/70 cursor-pointer shrink-0"
                title="查看盟友坐标手牌 / 换牌 / 转移能量 / 解除结盟"
              >
                🤝 盟友
              </button>
            )}
            {canRequestPeace && (
              <button
                onClick={onRequestPeace}
                className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/70 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-900/70 cursor-pointer shrink-0"
                title="仅剩 2 名玩家时可发起和谈，对方同意则直接双赢"
              >
                🕊️ 和谈
              </button>
            )}
          </div>

          {/* 选中卡牌详情与打出/弃置按钮 */}
          {selectedCard && !swapMode && (
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/80 border border-slate-700 px-2 py-0.5 max-w-[58%]">
              <span className="truncate text-[11px] text-slate-300" title={selectedCard.description}>
                {selectedCard.description}
              </span>
              {isMyTurn && (
                <>
                  <button
                    onClick={() => {
                      onPlayCard(selectedCard);
                      setSelectedCardId(null);
                    }}
                    disabled={!canPlay || selfPlayer.energy < getEffectiveCost(selectedCard)}
                    title={isFirstRound ? '第一回合不能出牌' : undefined}
                    className="flex shrink-0 items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Play className="h-3 w-3" /> {isFirstRound ? '首轮禁出' : `打出 (${getEffectiveCost(selectedCard)}⚡)`}
                  </button>
                  <button
                    onClick={() => {
                      onDiscardCard(selectedCard.id);
                      setSelectedCardId(null);
                    }}
                    disabled={remainingDiscards <= 0}
                    className="flex shrink-0 items-center gap-1 rounded bg-slate-700 px-2 py-0.5 text-[11px] font-semibold text-rose-300 hover:bg-slate-600 disabled:opacity-40 cursor-pointer"
                    title={remainingDiscards > 0 ? `遗弃该手牌并立即摸1张新牌（剩${remainingDiscards}次）` : '本回合弃牌额度已用完'}
                  >
                    <Trash2 className="h-3 w-3" /> 弃置 ({remainingDiscards})
                  </button>
                  {isTwoPlayerEndgame && (
                    <button
                      onClick={() => {
                        onSynthesizeStrike(selectedCard.id);
                        setSelectedCardId(null);
                      }}
                      disabled={isFirstRound || selfPlayer.energy < 2 || selfPlayer.strikeSynthesisUsedThisTurn}
                      className="flex shrink-0 items-center gap-1 rounded bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
                      title="2人残局限定（每回合限1次）：弃置选中手牌 + 2能量，随机抽取1张打击牌"
                    >
                      ⚔️ 换打击 (2⚡)
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* 手牌横向列表 */}
        <div className="flex flex-1 items-end gap-1.5 overflow-x-auto pt-1 pb-0.5 px-0.5">
          {(selfPlayer.hand || []).length === 0 ? (
            <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
              暂无手牌
            </div>
          ) : (
            (selfPlayer.hand || []).map((card) => {
              const style = CATEGORY_STYLE[card.category] || CATEGORY_STYLE.building;
              const isSelected = swapMode
                ? swapIds.includes(card.id)
                : selectedCardId === card.id;
              const effCost = getEffectiveCost(card);
              const affordable = selfPlayer.energy >= effCost;

              return (
                <button
                  key={card.id}
                  ref={isSelected && !swapMode ? selectedCardRef : null}
                  type="button"
                  data-card-category={card.category}
                  onClick={() => {
                    if (swapMode) {
                      toggleSwapCard(card.id);
                    } else {
                      setSelectedCardId((prev) => (prev === card.id ? null : card.id));
                    }
                  }}
                  className={`df-card-base df-card-skin-${cardSkin} relative flex h-[72px] md:h-[70px] w-[88px] md:w-[100px] shrink-0 flex-col justify-between rounded-xl border bg-gradient-to-b p-1.5 text-left transition-all cursor-pointer ${
                    style.bg
                  } ${style.border} ${
                    isSelected
                      ? '-translate-y-1.5 ring-2 ring-amber-400 shadow-lg shadow-amber-500/20'
                      : 'hover:-translate-y-0.5'
                  } ${!affordable && canPlay && !swapMode ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className={`rounded px-1 py-0.5 text-[9px] font-bold ${style.badge}`}>
                      {style.label}
                    </span>
                    <span className={`flex items-center gap-0.5 text-[11px] font-bold ${effCost !== card.cost ? 'text-cyan-300' : 'text-amber-300'}`}>
                      {effCost}⚡
                    </span>
                  </div>

                  <div className="text-[11px] font-bold text-slate-100 leading-tight line-clamp-2">
                    {card.name}
                  </div>

                  <div className="text-[9px] text-slate-400 truncate w-full">
                    {card.category === 'broadcast'
                      ? `范围: ${card.rangeValue >= 999 ? '∞' : card.rangeValue}`
                      : card.category === 'strike'
                      ? `等级: ${card.levelValue >= 999 ? '∞' : card.levelValue}`
                      : card.category === 'strategy'
                      ? '策略'
                      : card.category === 'basic'
                      ? '基础'
                      : '设施'}
                  </div>

                  {swapMode && isSelected && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-cyan-500 text-[10px] font-bold text-slate-950">
                      ✓
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* 移动端卡牌详情与底部操作栏 */}
        {selectedCard && !swapMode && (
          <PortraitCardDetails
            card={selectedCard}
            anchorRef={selectedCardRef}
            onDismiss={() => setSelectedCardId(null)}
          />
        )}
        <div className="flex md:hidden flex-col gap-1.5 pt-1 border-t border-slate-800/80">
          {selectedCard && !swapMode && (
            <div className="portrait:hidden rounded-lg bg-slate-950/80 border border-slate-700/80 px-2 py-1 text-[11px] text-slate-300 leading-snug">
              <span className="font-bold text-amber-300">{selectedCard.name}：</span>
              {selectedCard.description}
            </div>
          )}

          {!selfPlayer.alive ? (
            <div className="rounded-xl bg-rose-950/60 border border-rose-500/30 py-1.5 text-center text-xs font-bold text-rose-400">
              已淘汰（观战中）
            </div>
          ) : !isMyTurn ? (
            <div className="rounded-xl bg-slate-950/60 border border-slate-800 py-1.5 text-center text-xs text-slate-400">
              {gameState.status === 'waiting' ? '等待主持人开始游戏...' : '等待其他玩家行动...'}
            </div>
          ) : swapMode ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleConfirmSwap}
                disabled={swapIds.length === 0}
                className="rounded-xl bg-cyan-600 py-2 text-xs font-bold text-white hover:bg-cyan-500 disabled:opacity-40 cursor-pointer"
              >
                确认换牌 ({swapIds.length}张)
              </button>
              <button
                onClick={() => {
                  setSwapMode(false);
                  setSwapIds([]);
                }}
                className="rounded-xl bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
              >
                取消
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => {
                  if (!selectedCard) return;
                  onPlayCard(selectedCard);
                  setSelectedCardId(null);
                }}
                disabled={!canPlay || !selectedCard || selfPlayer.energy < getEffectiveCost(selectedCard)}
                className="flex items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/90 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-35 disabled:bg-slate-800 disabled:text-slate-400 disabled:border-slate-700 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                {isFirstRound ? '首轮禁出' : selectedCard ? `打出(${getEffectiveCost(selectedCard)}⚡)` : '打出'}
              </button>

              {selectedCard ? (
                <button
                  onClick={() => {
                    onDiscardCard(selectedCard.id);
                    setSelectedCardId(null);
                  }}
                  disabled={!isMyTurn || remainingDiscards <= 0}
                  className="flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-slate-800 py-2 text-xs font-semibold text-rose-300 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" /> 弃牌({remainingDiscards})
                </button>
              ) : (
                <button
                  onClick={() => {
                    setSwapMode(true);
                    setSwapIds([]);
                    setSelectedCardId(null);
                  }}
                  disabled={!canSwap || remainingDiscards <= 0}
                  className="flex items-center justify-center gap-1 rounded-xl border border-cyan-500/40 bg-slate-800 py-2 text-xs font-semibold text-cyan-300 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> 换牌({remainingDiscards})
                </button>
              )}

              <button
                onClick={onEndTurn}
                className="flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> 结束回合
              </button>
            </div>
          )}
          {isTwoPlayerEndgame && isMyTurn && !swapMode && selectedCard && (
            <button
              onClick={() => {
                onSynthesizeStrike(selectedCard.id);
                setSelectedCardId(null);
              }}
              disabled={isFirstRound || selfPlayer.energy < 2 || selfPlayer.strikeSynthesisUsedThisTurn}
              className="w-full rounded-xl border border-rose-500/40 bg-rose-600/90 py-1.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-35 cursor-pointer"
            >
              ⚔️ 残局研发：弃此牌+2⚡ 随机抽1张打击牌{selfPlayer.strikeSynthesisUsedThisTurn ? '（本回合已用）' : ''}
            </button>
          )}
          {(hasAlly || canRequestPeace) && selfPlayer.alive && (
            <div className="flex items-center gap-1.5">
              {hasAlly && (
                <button
                  onClick={onOpenAllianceModal}
                  className="flex-1 rounded-xl border border-emerald-500/40 bg-emerald-950/70 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/70 cursor-pointer"
                >
                  🤝 盟友面板
                </button>
              )}
              {canRequestPeace && (
                <button
                  onClick={onRequestPeace}
                  className="flex-1 rounded-xl border border-amber-500/40 bg-amber-950/70 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-900/70 cursor-pointer"
                >
                  🕊️ 发起和谈
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
