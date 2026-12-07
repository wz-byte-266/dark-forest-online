import { Play, SkipForward, RotateCcw, Crosshair, Users, Flag } from 'lucide-react';

export default function HostControlBar({
  gameState,
  onStartGame,
  onSetExcludeRevivalCards,
  onNextTurn,
  onResolveStrike,
  onEndGame,
  onResetGame,
  onOpenConsole,
  onOpenShop,
}) {
  const strikes = gameState.inTransitStrikes || [];
  const pendingCount = (gameState.pendingRequests || []).length;
  const excludeRevivalCards = Boolean(gameState.excludeRevivalCards);

  return (
    <div className="df-host-controls flex flex-col md:flex-row h-full w-full items-stretch md:items-center justify-between gap-2 md:gap-3 rounded-2xl bg-slate-950/50 px-3 md:px-4 py-2">
      {/* 左侧状态 */}
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        <div className="rounded-xl bg-indigo-500/20 border border-indigo-400/30 px-2.5 md:px-3 py-1 md:py-1.5">
          <div className="text-xs font-bold text-indigo-300">主持人上帝视角</div>
          <div className="text-[10px] md:text-[11px] text-slate-400">
            第 {gameState.roundNumber} 轮 · 牌堆 {gameState.deckCount} · 弃牌 {gameState.discardCount} · 观众 {gameState.spectatorCount}
          </div>
        </div>

        {/* 主流程按钮 */}
        <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
          {gameState.status === 'waiting' && (
            <button
              onClick={onStartGame}
              disabled={(gameState.players || []).length < 3}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" /> 开始游戏 ({(gameState.players || []).length}/3~9人)
            </button>
          )}

          {gameState.status === 'waiting' && (
            <button
              type="button"
              onClick={() => onSetExcludeRevivalCards(!excludeRevivalCards)}
              aria-pressed={excludeRevivalCards}
              aria-label="移除复活牌"
              title="同时控制「给文明以岁月」和「给岁月以文明」"
              className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                excludeRevivalCards
                  ? 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              复活牌：{excludeRevivalCards ? '已移除' : '保留'}
            </button>
          )}

          {gameState.status === 'playing' && (
            <>
              <button
                onClick={onNextTurn}
                className="flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" /> 切换下一回合
              </button>
              <button
                onClick={onEndGame}
                className="flex items-center gap-1.5 rounded-xl bg-rose-700 px-3 py-2 text-xs font-bold text-white hover:bg-rose-600 cursor-pointer"
              >
                <Flag className="h-3.5 w-3.5" /> 结束游戏
              </button>
            </>
          )}

          <button
            onClick={onResetGame}
            className="flex items-center gap-1.5 rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 重置对局
          </button>

          <button
            onClick={onOpenConsole}
            className="relative flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" /> 控制台
            {pendingCount > 0 && (
              <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] font-bold text-white animate-pulse">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 右侧：在途打击监控与手动结算 */}
      <div className="flex items-center gap-2 overflow-x-auto max-w-full md:max-w-[45%]">
        {strikes.length === 0 ? (
          <span className="text-xs text-slate-500">当前无在途打击</span>
        ) : (
          strikes.map((s) => (
            <div
              key={s.id}
              className="flex shrink-0 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-2.5 py-1.5 text-xs"
            >
              <div>
                <div className="font-bold text-rose-300">
                  {s.attackerName} → {s.targetStar}号 ({s.cardName})
                </div>
                <div className="text-[10px] text-slate-400">
                  总距离 {s.totalDistance} · 剩余 {s.remainingRounds} 轮
                </div>
              </div>
              <button
                onClick={() => onResolveStrike(s.id)}
                className="flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500 cursor-pointer"
              >
                <Crosshair className="h-3 w-3" /> 结算打击
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
