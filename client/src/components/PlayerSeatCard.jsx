import { getProfileSkinClass } from '../cosmetics.js';
import ProfileMeteors from './ProfileMeteors.jsx';
import { Zap, Layers, Skull, MapPin, Plus, Minus, Eye } from 'lucide-react';

export default function PlayerSeatCard({
  player,
  isCurrentTurn,
  isHost,
  onGmAdjustEnergy,
  onGmForceDraw,
  onGmForceDiscard,
  onGmToggleEliminate,
  onGmInspectHand,
  onInspectBuilding,
}) {
  return (
    <div
      className={`df-player-seat ${getProfileSkinClass(player.profileSkin)} relative flex flex-col gap-1 rounded-xl border p-1.5 md:p-2 text-xs transition backdrop-blur-md shrink-0 min-w-[112px] max-w-[144px] md:min-w-[132px] md:max-w-[175px] ${
        !player.alive
          ? 'border-slate-800 bg-slate-950/60 opacity-55'
          : isCurrentTurn
          ? 'border-amber-400 bg-slate-900/90 ring-2 ring-amber-400/50 shadow-lg shadow-amber-500/10'
          : 'border-slate-800 bg-slate-900/75'
      }`}
    >
      {player.profileSkin === 'profile_orbit' && <ProfileMeteors />}
      {/* 顶部：昵称 + 在线状态 */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              player.connected ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          <span className="truncate font-bold text-slate-100">{player.nickname}</span>
        </div>
        {!player.alive && <Skull className="h-3.5 w-3.5 shrink-0 text-rose-500" />}
      </div>

      {/* 数值行：能量 & 手牌数 */}
      <div className="flex items-center gap-2 text-[11px]">
        <span className="flex items-center gap-0.5 font-semibold text-amber-300">
          <Zap className="h-3 w-3" /> {player.energy}
        </span>
        <span className="flex items-center gap-0.5 text-cyan-300">
          <Layers className="h-3 w-3" /> {player.handCount}张
        </span>
        {(isHost || player.starId) && player.starId && (
          <span className="flex items-center gap-0.5 rounded bg-indigo-950/80 px-1 text-[10px] text-indigo-300 border border-indigo-500/30">
            <MapPin className="h-2.5 w-2.5" /> {player.starId}号
          </span>
        )}
      </div>

      {/* 特殊状态标签 */}
      {(player.techLockTurns > 0 || player.blackDomainActive || player.allyId) && (
        <div className="flex flex-wrap gap-1">
          {player.allyId && (
            <span className="rounded bg-emerald-950/80 border border-emerald-500/40 px-1 py-0.5 text-[9px] text-emerald-300 leading-none">
              🤝同盟
            </span>
          )}
          {player.techLockTurns > 0 && (
            <span className="rounded bg-rose-950/80 border border-rose-500/40 px-1 py-0.5 text-[9px] text-rose-300 leading-none">
              🔒锁死{player.techLockTurns}回合
            </span>
          )}
          {player.blackDomainActive && (
            <span className="rounded bg-violet-950/80 border border-violet-500/40 px-1 py-0.5 text-[9px] text-violet-300 leading-none">
              🕳️黑域
            </span>
          )}
        </div>
      )}

      {/* 面前建设牌缩略标签（点击查看详情） */}
      {player.buildings && player.buildings.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {player.buildings.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onInspectBuilding && onInspectBuilding(b, player.nickname)}
              title="点击查看建筑详情"
              className={`rounded border px-1 py-0.5 text-[9px] leading-none cursor-pointer ${
                b.hidden
                  ? 'bg-purple-950/70 border-purple-500/40 text-purple-300 hover:bg-purple-900/80'
                  : 'bg-emerald-950/70 border-emerald-500/30 text-emerald-300 hover:bg-emerald-900/80 hover:border-emerald-400'
              }`}
            >
              {b.name}{b.hidden && b.cost !== '?' ? '(暗)' : ''}
            </button>
          ))}
        </div>
      )}

      {/* 已翻开广播牌 */}
      {player.revealedBroadcasts && player.revealedBroadcasts.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {player.revealedBroadcasts.map((bc) => (
            <span
              key={bc.id}
              className={`rounded px-1 py-0.5 text-[9px] leading-none border ${
                bc.intent === 'coop'
                  ? 'bg-sky-950/70 border-sky-500/30 text-sky-300'
                  : 'bg-purple-950/70 border-purple-500/30 text-purple-300'
              }`}
            >
              {bc.name}
            </span>
          ))}
        </div>
      )}

      {/* 主持人上帝视角快捷纠错按钮 */}
      {isHost && (
        <div className="mt-0.5 flex flex-wrap items-center gap-1 border-t border-slate-800 pt-1">
          <button
            onClick={() => onGmAdjustEnergy(player.id, 1)}
            className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-amber-300 hover:bg-slate-700 cursor-pointer"
            title="能量+1"
          >
            <Plus className="inline h-2.5 w-2.5" />⚡
          </button>
          <button
            onClick={() => onGmAdjustEnergy(player.id, -1)}
            className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-amber-300 hover:bg-slate-700 cursor-pointer"
            title="能量-1"
          >
            <Minus className="inline h-2.5 w-2.5" />⚡
          </button>
          <button
            onClick={() => onGmForceDraw(player.id)}
            className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-cyan-300 hover:bg-slate-700 cursor-pointer"
          >
            摸1
          </button>
          <button
            onClick={() => onGmForceDiscard(player.id)}
            className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-rose-300 hover:bg-slate-700 cursor-pointer"
          >
            弃1
          </button>
          <button
            onClick={() => onGmToggleEliminate(player.id)}
            className="rounded bg-slate-800 px-1 py-0.5 text-[9px] text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            {player.alive ? '淘汰' : '复活'}
          </button>
          <button
            onClick={() => onGmInspectHand(player)}
            className="rounded bg-indigo-900/70 px-1 py-0.5 text-[9px] text-indigo-200 hover:bg-indigo-800 cursor-pointer"
            title="查看手牌"
          >
            <Eye className="inline h-2.5 w-2.5" />
          </button>
        </div>
      )}
    </div>
  );
}
