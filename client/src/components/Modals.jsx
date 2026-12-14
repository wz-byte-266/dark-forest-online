import { NovelSettings } from './NovelAI';
import { useState, useEffect } from 'react';
import { Radio, ShieldAlert, Trophy, X, Users, ArrowRightLeft, Pencil, KeyRound, BookOpen, Building2 } from 'lucide-react';

export function BroadcastResponseModal({ gameState, selfPlayer, onRespond }) {
  const pb = gameState.pendingBroadcast;
  if (gameState.phase !== 'broadcast_response' || !pb || !selfPlayer) return null;

  if (!pb.isEligibleSelf || pb.selfAnswered) return null;

  const mustRespond = pb.mustRespondSelf;
  const broadcastCards = (selfPlayer.hand || []).filter(
    (c) => c.category === 'broadcast' && c.templateId !== 'bc_no_answer'
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-sky-500/50 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center gap-2 text-sky-300 mb-2">
          <Radio className="h-5 w-5 animate-pulse" />
          <h3 className="text-base font-bold">收到宇宙广播</h3>
        </div>
        <p className="text-xs text-slate-300 mb-3">
          <strong>{pb.broadcasterName}</strong> 向 <strong>{pb.targetStar} 号星系</strong> 发起了广播，你的母星处于接收范围内。
        </p>

        {mustRespond && broadcastCards.length > 0 && (
          <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-300">
            ⚠️ 你的母星正是 {pb.targetStar} 号星系且无监听基地，且手中有广播牌，必须强制回应！
          </div>
        )}

        <div className="space-y-2 max-h-48 overflow-y-auto mb-4">
          {broadcastCards.length === 0 ? (
            <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-400 text-center">
              你手中没有广播牌
            </div>
          ) : (
            broadcastCards.map((c) => (
              <button
                key={c.id}
                onClick={() => onRespond({ decline: false, cardId: c.id })}
                className="flex w-full items-center justify-between rounded-xl border border-sky-500/40 bg-sky-950/40 px-3 py-2 text-left hover:bg-sky-900/50 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-bold text-slate-100">{c.name}</div>
                  <div className="text-[10px] text-slate-400">背面打出回应（结算时亮牌）</div>
                </div>
                <span className="rounded bg-sky-600 px-2 py-1 text-[11px] font-bold text-white">
                  选择回应
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {broadcastCards.length === 0 && (
            <button
              onClick={() => onRespond({ decline: false, isEmptyResponse: true })}
              className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer"
            >
              空牌回应
            </button>
          )}
          {(!mustRespond || broadcastCards.length === 0) && (
            <button
              onClick={() => onRespond({ decline: true })}
              className="rounded-xl bg-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
            >
              不回应
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function BroadcastSelectModal({ gameState, selfPlayer, onSelect }) {
  const pb = gameState.pendingBroadcast;
  if (gameState.phase !== 'broadcast_select' || !pb || !selfPlayer) return null;
  if (pb.broadcasterId !== selfPlayer.id) return null;

  const responders = pb.respondersStatus.filter((r) => !r.declined);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl border border-sky-500/50 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-base font-bold text-sky-300 mb-2">选择 1 名广播回应者</h3>
        <p className="text-xs text-slate-400 mb-3">
          多名玩家回应了你的广播，请选择其中 1 人同时亮牌结算：
        </p>
        <div className="space-y-2">
          {responders.map((r) => (
            <button
              key={r.playerId}
              onClick={() => onSelect(r.playerId)}
              className="flex w-full items-center justify-between rounded-xl border border-sky-500/40 bg-sky-950/40 px-3 py-2.5 text-xs font-bold text-slate-100 hover:bg-sky-900/60 cursor-pointer"
            >
              <span>{r.nickname}（已回应）</span>
              <span className="rounded bg-sky-600 px-2 py-0.5 text-[11px]">选定结算</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DeterrenceModal({ gameState, selfPlayer, onRespond }) {
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [selectedStar, setSelectedStar] = useState(null);
  const pd = gameState.pendingDeterrence;
  if (!pd || !selfPlayer) return null;

  if (gameState.phase === 'deterrence_defender' && pd.defenderId === selfPlayer.id) {
    const clearedSet = new Set(gameState.clearedStars || []);
    const getEffCost = (c) => {
      let cost = Number(c.cost || 0);
      if (gameState.currentEvent?.id === 'cost_plus_one') cost += 1;
      return cost;
    };
    const strikeCards = (selfPlayer.hand || []).filter(
      (c) => c.category === 'strike' && selfPlayer.energy >= getEffCost(c)
    );
    const isTechLockCounter = strikeCards.some((c) => c.id === selectedCardId && c.strikeType === 'tech_lock');
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/60 bg-slate-900 p-5 shadow-2xl">
          <div className="flex items-center gap-2 text-rose-400 mb-2">
            <ShieldAlert className="h-5 w-5" />
            <h3 className="text-base font-bold">触发【威慑平衡】！</h3>
          </div>
          <p className="text-xs text-slate-300 mb-3">
            场上仅剩 2 名玩家！<strong>{pd.attackerName}</strong> 对 {pd.targetPlayerId ? `玩家【${pd.defenderName}】` : `${pd.targetStar} 号星系`}宣告发动【{pd.strikeCardName}】。你可以秘密选择 1 张打击牌并指定目标进行反击（卡牌与目标均保密）：
          </p>

          <div className="mb-3">
            <div className="text-[11px] font-semibold text-slate-300 mb-1.5">1. 选择反击打击牌：</div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {strikeCards.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-2">
                  手中没有能量足够发动的打击牌
                </div>
              ) : (
                strikeCards.map((c) => {
                  const active = selectedCardId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCardId(c.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                        active
                          ? 'border-rose-400 bg-rose-600/30 ring-1 ring-rose-400'
                          : 'border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/50'
                      }`}
                    >
                      <span className="font-bold text-slate-100">{c.name} (消耗 {getEffCost(c)}⚡)</span>
                      <span className="text-[11px] text-rose-300">{active ? '✓ 已选' : '选择'}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {isTechLockCounter ? (
            <p className="mb-4 text-xs text-slate-300">反击目标玩家：{pd.attackerName}</p>
          ) : (
            <div className="mb-4">
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">2. 秘密指定目标星系：</div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((star) => {
                  const isCleared = clearedSet.has(star);
                  const active = selectedStar === star;
                  return (
                    <button
                      key={star}
                      type="button"
                      disabled={isCleared}
                      onClick={() => setSelectedStar(star)}
                      className={`rounded-lg border py-1.5 text-xs font-bold transition ${
                        isCleared
                          ? 'border-slate-800 bg-slate-950 text-slate-600 cursor-not-allowed'
                          : active
                          ? 'border-amber-400 bg-amber-500/30 text-amber-200 ring-1 ring-amber-400 cursor-pointer'
                          : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-amber-500/50 cursor-pointer'
                      }`}
                    >
                      {star}号
                    </button>
                  );
                })}
              </div>
            </div>

          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCardId(null);
                setSelectedStar(null);
                onRespond({ action: 'decline' });
              }}
              className="rounded-xl bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
            >
              放弃反击
            </button>
            <button
              type="button"
              disabled={!selectedCardId || (!isTechLockCounter && !selectedStar)}
              onClick={() => {
                const cid = selectedCardId;
                const st = isTechLockCounter ? null : selectedStar;
                setSelectedCardId(null);
                setSelectedStar(null);
                onRespond({ action: 'counter', cardId: cid, targetStar: st });
              }}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
            >
              确认秘密反击
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (gameState.phase === 'deterrence_attacker' && pd.attackerId === selfPlayer.id) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-500/60 bg-slate-900 p-5 shadow-2xl">
          <div className="flex items-center gap-2 text-amber-400 mb-2">
            <ShieldAlert className="h-5 w-5" />
            <h3 className="text-base font-bold">威慑平衡：对方宣告反击！</h3>
          </div>
          <p className="text-xs text-slate-300 mb-4 leading-relaxed">
            <strong>{pd.defenderName}</strong> 已宣告反击打击（反击牌与目标星系保密），双方已建立相互毁灭威慑。<br />
            • 如果<strong>坚持打击</strong>，双方打击将同时发射，可能出现同归于尽达成<strong>【永恒黑暗】</strong>结局（无玩家存活）；<br />
            • 如果<strong>放弃打击</strong>选择妥协，则直接达成<strong>双赢结算</strong>。
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => onRespond({ action: 'proceed' })}
              className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
            >
              坚持继续打击
            </button>
            <button
              onClick={() => onRespond({ action: 'compromise' })}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              放弃打击（双赢结算）
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export function SwordholderModal({ gameState, selfPlayer, onSelect }) {
  const ps = gameState.pendingSwordholder;
  if (!ps || !selfPlayer || gameState.phase !== 'swordholder_select' || ps.defenderId !== selfPlayer.id) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/60 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center gap-2 text-amber-400 mb-2">
          <ShieldAlert className="h-5 w-5" />
          <h3 className="text-base font-bold">⚔️ 执剑人威慑触发！</h3>
        </div>
        <p className="text-xs text-slate-300 mb-3">
          你所在星系（{ps.targetStar} 号）同时遭到多名玩家打击锁定，请选择向全宇宙公开其中 <strong>1 位</strong>攻击者的真实星系坐标：
        </p>
        <div className="space-y-2">
          {ps.candidates.map((c) => (
            <button
              key={c.id}
              onClick={() => onSelect(c.id)}
              className="flex w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs hover:bg-amber-900/50 cursor-pointer"
            >
              <span className="font-bold text-slate-100">{c.nickname}</span>
              <span className="rounded bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white">
                公开坐标
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HostInspectHandModal({ player, onClose, onForceDiscard }) {
  if (!player) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-indigo-500/50 bg-slate-900 p-4 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-indigo-300">
            【{player.nickname}】的手牌详情（母星：{player.starId ? `${player.starId}号` : '未分配'}）
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {(player.hand || []).length === 0 ? (
            <div className="text-xs text-slate-500 py-4 text-center">手牌为空</div>
          ) : (
            (player.hand || []).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-200 truncate">{c.name}</span>
                  <span className="text-amber-300 shrink-0">{c.cost}⚡</span>
                </div>
                <button
                  onClick={() => onForceDiscard(player.id, c.id)}
                  className="shrink-0 rounded bg-rose-600/80 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                >
                  强制弃置
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function BotApiForm({ api, onSave }) {
  const [baseUrl, setBaseUrl] = useState(api.baseUrl);
  const [model, setModel] = useState(api.model);
  const [key, setKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const inputClass = 'mt-1 block w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white';

  const save = (event) => {
    event.preventDefault();
    onSave({ baseUrl, model, key, clearKey }, () => {
      setKey('');
      setClearKey(false);
    });
  };

  return (
    <form onSubmit={save} className="mb-3 space-y-2 rounded-lg border border-slate-700/60 p-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-slate-300">
          API 基础地址
          <input type="url" required value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.example.com/v1" maxLength={1000} className={inputClass} />
        </label>
        <label className="text-xs text-slate-300">
          模型 ID
          <input required value={model} onChange={(event) => setModel(event.target.value)}
            placeholder="服务商提供的模型 ID" maxLength={200} className={inputClass} />
        </label>
      </div>
      <label className="block text-xs text-slate-300">
        API 密钥
        <input type="password" autoComplete="new-password" value={key} maxLength={2048}
          onChange={(event) => { setKey(event.target.value); setClearKey(false); }}
          placeholder={api.hasKey ? '已配置，地址相同时留空会保留' : '免认证服务可留空'}
          className={inputClass} />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
          保存 API 配置
        </button>
        {api.hasKey && (
          <label className="flex items-center gap-1.5 text-xs text-slate-300">
            <input type="checkbox" checked={clearKey}
              onChange={(event) => { setClearKey(event.target.checked); if (event.target.checked) setKey(''); }} />
            清除已保存密钥
          </label>
        )}
      </div>
    </form>
  );
}

function HostBotPanel({ gameState, onConfigure, onConfigureApi, onRemove }) {
  const bot = gameState.aiBot;
  const playerId = bot?.playerId;
  const savedPersonality = bot?.personality ?? '';
  const [personality, setPersonality] = useState(savedPersonality);

  useEffect(() => {
    setPersonality(savedPersonality);
  }, [gameState.roomId, playerId, savedPersonality]);

  if (!bot) return null;
  const waiting = gameState.status === 'waiting';
  const canSave = bot.configured && personality.trim() && (bot.playerId || (waiting && gameState.players.length < 9));

  return (
    <section className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-3">
      <h4 className="mb-2 text-sm font-bold text-indigo-200">AI 玩家</h4>
      <BotApiForm key={JSON.stringify([gameState.roomId, bot.api.baseUrl, bot.api.model])}
        api={bot.api} onSave={onConfigureApi} />
      <form onSubmit={(event) => { event.preventDefault(); if (canSave) onConfigure(personality); }}>
        <label htmlFor="bot-personality" className="text-xs text-slate-300">身份与性格（放在系统提示词开头）</label>
        <textarea
          id="bot-personality"
          className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm text-white"
          rows={3}
          maxLength={2000}
          value={personality}
          onChange={(event) => setPersonality(event.target.value)}
        />
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="submit" disabled={!canSave} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">
            {bot.playerId ? '保存设定' : '添加 AI Bot'}
          </button>
          {bot.playerId && waiting && (
            <button type="button" onClick={onRemove} className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200">
              移除 AI Bot
            </button>
          )}
        </div>
      </form>
      <h5 className="mb-1 mt-3 text-xs font-semibold text-slate-300">API 调用结果（最近 50 条）</h5>
      {bot.logs.length === 0 ? (
        <p className="text-xs text-slate-400">暂无调用</p>
      ) : (
        <ul className="max-h-56 space-y-1.5 overflow-y-auto">
          {[...bot.logs].reverse().map((log) => (
            <li key={log.id} className="rounded-lg bg-slate-950/70 p-2 text-xs text-slate-300">
              <div>{new Date(log.time).toLocaleTimeString()} · 第 {log.round} 轮 · {log.result}</div>
              {log.output && <pre className="mt-1 whitespace-pre-wrap break-all text-slate-100">{log.output}</pre>}
              {log.action && <div className="mt-1 break-all">{JSON.stringify(log.action)}</div>}
              {log.error && <div className="mt-1 break-all text-amber-300">{log.error}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function HostConsoleModal({
  open,
  gameState,
  onClose,
  onSwitchRole,
  onRenameUser,
  onAdjustPoints,
  onHandleApproval,
  onToggleApproval,
  onChangePassword,
  onForceDiscard,
  onScheduleEvent,
  onConfigureBot,
  onConfigureBotApi,
  onRemoveBot,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pointsTargetId, setPointsTargetId] = useState('');
  const [pointsAmount, setPointsAmount] = useState('');
  const [pointsPending, setPointsPending] = useState(false);
  const [pointsFeedback, setPointsFeedback] = useState(null);

  if (!open || !gameState) return null;

  const canSwitchRole = gameState.status !== 'playing';
  const players = gameState.players || [];
  const spectators = gameState.spectators || [];
  const pendingRequests = gameState.pendingRequests || [];
  const playerSlotsFull = players.length >= 9;
  const pointsTargets = [...players.filter((player) => !player.isBot), ...spectators];
  const pointsTarget = pointsTargets.find((user) => user.id === pointsTargetId) || pointsTargets[0];
  const amount = Number(pointsAmount);
  const canAdjustPoints = pointsTarget && Number.isSafeInteger(amount) && amount > 0 && !pointsPending;

  const adjustPoints = (delta) => {
    if (!canAdjustPoints) return;
    setPointsPending(true);
    setPointsFeedback(null);
    onAdjustPoints(pointsTarget.id, delta, (error) => {
      setPointsPending(false);
      setPointsFeedback(error
        ? { error }
        : { message: `${pointsTarget.nickname} 的积分已${delta > 0 ? '增加' : '扣减'} ${amount} 分` });
    });
  };

  const startEdit = (user) => {
    setEditingId(user.id);
    setEditingName(user.nickname);
  };

  const submitEdit = (id) => {
    if (!editingName) return;
    onRenameUser(id, editingName);
    setEditingId(null);
    setEditingName('');
  };

  return (
    <div className="df-host-console-overlay fixed inset-0 z-40 flex items-center justify-center bg-slate-950/25 p-4">
      <div className="df-host-controls flex max-h-[88vh] w-full max-w-3xl flex-col rounded-2xl bg-slate-950/60 shadow-2xl">
        {/* 头部 */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-400" />
            <h3 className="text-base font-bold text-indigo-200">主持人控制台（全员信息与身份管理）</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 状态提示 + 审批开关 + 改密码 */}
        <div className="border-b border-slate-800/80 bg-slate-950/50 px-5 py-2.5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            当前状态：{gameState.status === 'waiting' ? '等待开局' : gameState.status === 'playing' ? '对局进行中' : '对局已结束'} · 玩家 {players.length}/9 · 观众 {spectators.length}
            {!canSwitchRole && <span className="ml-2 text-amber-400">(对局中身份锁定)</span>}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPassword) return;
                onChangePassword(newPassword);
                setNewPassword('');
              }}
              className="flex items-center gap-1"
            >
              <KeyRound className="h-3.5 w-3.5 text-indigo-400" />
              <input
                type="password"
                maxLength={32}
                placeholder="新主持人密码(4~32位)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-36 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={newPassword.length < 4}
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
              >
                改密码
              </button>
            </form>
            <button
              onClick={onToggleApproval}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                gameState.requireApproval
                  ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                  : 'border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              入房审批：{gameState.requireApproval ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
            <h4 className="mb-2 font-bold text-amber-300">用户积分</h4>
            {pointsTarget ? (
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-slate-300">
                  用户
                  <select
                    value={pointsTarget.id}
                    disabled={pointsPending}
                    onChange={(event) => {
                      setPointsTargetId(event.target.value);
                      setPointsFeedback(null);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5"
                  >
                    {pointsTargets.map((user) => (
                      <option key={user.id} value={user.id}>{user.nickname}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-slate-300">
                  调整分值
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={pointsAmount}
                    disabled={pointsPending}
                    onChange={(event) => setPointsAmount(event.target.value)}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5"
                  />
                </label>
                <button type="button" disabled={!canAdjustPoints} onClick={() => adjustPoints(amount)}
                  className="rounded-lg bg-emerald-700 px-2.5 py-1.5 font-semibold text-white disabled:opacity-40">
                  增加
                </button>
                <button type="button" disabled={!canAdjustPoints || amount > pointsTarget.points}
                  onClick={() => adjustPoints(-amount)}
                  className="rounded-lg bg-rose-700 px-2.5 py-1.5 font-semibold text-white disabled:opacity-40">
                  扣减
                </button>
                <span className="py-1.5 text-amber-300">当前余额 {pointsTarget.points} 分</span>
              </div>
            ) : <p className="text-slate-400">房间内暂无可调整积分的用户</p>}
            {pointsFeedback && (
              <p role="status" className={`mt-2 ${pointsFeedback.error ? 'text-rose-300' : 'text-emerald-300'}`}>
                {pointsFeedback.error || pointsFeedback.message}
              </p>
            )}
          </section>
          <NovelSettings />
          <HostBotPanel gameState={gameState} onConfigure={onConfigureBot} onConfigureApi={onConfigureBotApi} onRemove={onRemoveBot} />
          {/* 突发事件调度（下轮生效） */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-amber-300">
                🌠 突发事件调度（下轮轮首生效，对玩家保密）
              </h4>
              {gameState.nextRoundEventId && (
                <button
                  onClick={() => onScheduleEvent && onScheduleEvent(null)}
                  className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  取消预约
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {(gameState.cosmicEvents || []).map((ev) => {
                const selected = gameState.nextRoundEventId === ev.id;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onScheduleEvent && onScheduleEvent(selected ? null : ev.id)}
                    className={`rounded-lg border p-2 text-left text-[11px] transition cursor-pointer ${
                      selected
                        ? 'border-amber-400 bg-amber-500/20 text-amber-100 ring-1 ring-amber-400/50'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-amber-500/40'
                    }`}
                  >
                    <div className="font-bold flex items-center justify-between">
                      <span>{ev.name}</span>
                      {selected && <span className="text-[10px] text-amber-300">✓ 已预约下轮</span>}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{ev.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 待审批入房申请 */}
          {pendingRequests.length > 0 && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                待审批入房申请 ({pendingRequests.length})
              </h4>
              <div className="space-y-2">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-100">{req.nickname}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                        申请身份：{req.role === 'player' ? '玩家' : '观众'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onHandleApproval(req.id, true)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        同意进入
                      </button>
                      <button
                        onClick={() => onHandleApproval(req.id, false)}
                        className="rounded-lg bg-rose-600/80 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                      >
                        拒绝
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* 玩家列表与全部手牌 */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300 mb-2">
              玩家列表与手牌详情 ({players.length})
            </h4>
            {players.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-500">
                暂无玩家
              </div>
            ) : (
              <div className="space-y-2.5">
                {players.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            p.connected ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                        <span className="font-bold text-slate-100 text-sm">{p.nickname}</span>
                        {!p.alive && (
                          <span className="rounded bg-rose-950/80 border border-rose-500/40 px-1.5 py-0.5 text-[10px] text-rose-300">
                            已淘汰
                          </span>
                        )}
                        <span className="rounded bg-indigo-950/80 border border-indigo-500/30 px-1.5 py-0.5 text-[10px] text-indigo-300">
                          {p.starId ? `母星 ${p.starId}号` : '未分配坐标'}
                        </span>
                        <span className="text-amber-300 font-semibold">⚡ {p.energy}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {editingId === p.id ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              maxLength={16}
                              value={editingName}
                              onChange={(e) => setEditingName(e.target.value)}
                              className="w-28 rounded border border-indigo-500 bg-slate-900 px-2 py-0.5 text-xs text-slate-100 focus:outline-none"
                            />
                            <button
                              onClick={() => submitEdit(p.id)}
                              className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-indigo-500 cursor-pointer"
                            >
                              保存
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="rounded bg-slate-700 px-2 py-0.5 text-[10px] text-slate-200 cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => startEdit(p)}
                            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-700 cursor-pointer"
                            title="修改用户 ID"
                          >
                            <Pencil className="h-3 w-3" /> 改名
                          </button>
                        )}
                        {canSwitchRole && !p.isBot && (
                          <button
                            onClick={() => onSwitchRole(p.id, 'spectator')}
                            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3 w-3" /> 转为观众
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 手牌展示 */}
                    <div className="flex flex-wrap gap-1.5">
                      {(p.hand || []).length === 0 ? (
                        <span className="text-[11px] text-slate-500">手牌：无</span>
                      ) : (
                        (p.hand || []).map((c) => (
                          <span
                            key={c.id}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                              c.category === 'broadcast'
                                ? 'border-sky-500/40 bg-sky-950/50 text-sky-200'
                                : c.category === 'strike'
                                ? 'border-rose-500/40 bg-rose-950/50 text-rose-200'
                                : c.category === 'strategy'
                                ? 'border-amber-500/40 bg-amber-950/50 text-amber-200'
                                : c.category === 'basic'
                                ? 'border-violet-500/40 bg-violet-950/50 text-violet-200'
                                : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                            }`}
                          >
                            <span>{c.name} ({c.cost}⚡)</span>
                            <button
                              type="button"
                              onClick={() => onForceDiscard(p.id, c.id)}
                              title="强制弃置此牌"
                              className="rounded px-0.5 text-rose-400 hover:bg-rose-500/30 hover:text-rose-200 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))
                      )}
                    </div>

                    {/* 面前建筑 */}
                    {p.buildings && p.buildings.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-emerald-300">
                        <span className="text-slate-400">面前建筑：</span>
                        {p.buildings.map((b) => (
                          <span key={b.id} className="rounded bg-emerald-950/60 px-1.5 py-0.5 border border-emerald-500/30">
                            {b.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 观众列表 */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              观众列表 ({spectators.length})
            </h4>
            {spectators.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-center text-xs text-slate-500">
                暂无观众
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {spectators.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          s.connected ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                      <span className="truncate font-semibold text-slate-200">{s.nickname}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {editingId === s.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            maxLength={16}
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="w-24 rounded border border-indigo-500 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-100 focus:outline-none"
                          />
                          <button
                            onClick={() => submitEdit(s.id)}
                            className="rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white cursor-pointer"
                          >
                            保存
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200 cursor-pointer"
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => startEdit(s)}
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 cursor-pointer"
                          title="修改用户 ID"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}

                      {canSwitchRole && (
                        <button
                          onClick={() => onSwitchRole(s.id, 'player')}
                          disabled={playerSlotsFull}
                          className="flex shrink-0 items-center gap-1 rounded-lg bg-cyan-600/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-cyan-500 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowRightLeft className="h-3 w-3" /> 转为玩家
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function BuildingDetailModal({ building, ownerName, onClose }) {
  if (!building) return null;
  const dependsOnStar = Boolean(building.dependsOnStar);
  const isMasked = building.hidden && building.cost === '?';
  const refundText = isMasked
    ? '未知'
    : building.templateId === 'bld_black_domain'
    ? '0⚡（下回合初解除）'
    : `${Math.floor(building.cost / 2)}⚡`;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-emerald-500/50 bg-slate-900 p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-emerald-300">
            <Building2 className="h-4 w-4" />
            <h3 className="text-sm font-bold">{building.name}</h3>
            {building.hidden && (
              <span className="rounded bg-purple-950/80 border border-purple-500/40 px-1.5 py-0.5 text-[10px] text-purple-300">
                暗置
              </span>
            )}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {ownerName && (
              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                所属：{ownerName}
              </span>
            )}
            <span className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-amber-300 font-semibold">
              建造费用：{building.cost}⚡
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
              拆除回收：{refundText}
            </span>
          </div>

          {!isMasked && (
            <div
              className={`rounded-lg border px-2.5 py-1.5 font-semibold ${
                dependsOnStar
                  ? 'border-amber-500/40 bg-amber-950/40 text-amber-300'
                  : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
              }`}
            >
              {dependsOnStar
                ? '⚠️ 依赖恒星（所在星系恒星毁灭后失效）'
                : '✅ 不依赖恒星（恒星毁灭后依然有效）'}
            </div>
          )}

          <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 text-slate-200 leading-relaxed">
            {building.description}
          </p>
        </div>
      </div>
    </div>
  );
}

const CARD_COMPENDIUM = [
  {
    title: '广播牌（共 30 张）',
    color: 'text-sky-300',
    border: 'border-sky-500/30 bg-sky-950/20',
    cards: [
      { name: '恒星广播（合作）', count: 9, cost: '0⚡', tag: '范围 1', desc: '背面打出并指定距离1以内1个星系。双合作各+3能量；被伪装0能量；无人回应+1能量。' },
      { name: '恒星广播（伪装）', count: 5, cost: '0⚡', tag: '范围 1', desc: '背面打出并指定距离1以内1个星系。背刺合作方独得+6能量；双伪装各0能量；无人回应+1能量；面前伪装达3张公布模糊坐标。' },
      { name: '宇宙广播（合作）', count: 6, cost: '1⚡', tag: '范围 2', desc: '合作广播，结算规则同恒星广播。' },
      { name: '宇宙广播（伪装）', count: 4, cost: '1⚡', tag: '范围 2', desc: '伪装广播，结算规则同恒星广播。' },
      { name: '超距广播（合作）', count: 2, cost: '2⚡', tag: '范围 ∞', desc: '全图合作广播，结算规则同恒星广播。' },
      { name: '超距广播（伪装）', count: 2, cost: '2⚡', tag: '范围 ∞', desc: '全图伪装广播，结算规则同恒星广播。' },
      { name: '不要回答！', count: 2, cost: '2⚡', tag: '范围 ∞ · 仅主动', desc: '不可用于回应广播。无人回应则其他所有玩家+1能量、自己-1能量（无能量则随机弃1牌，0能量0手牌不可打出）；有人回应则公布回应者模糊坐标（中央/外环/边缘）。' },
    ],
  },
  {
    title: '打击牌（共 25 张）',
    color: 'text-rose-300',
    border: 'border-rose-500/30 bg-rose-950/20',
    cards: [
      { name: '快子突袭', count: 3, cost: '3⚡', tag: '1级 · 速度2', desc: '飞行速度为2，若目标未防御则淘汰；若被防御则无效（不毁建筑）。' },
      { name: '热核打击', count: 6, cost: '4⚡', tag: '1级', desc: '未防御则淘汰目标；若被防御，随机摧毁目标星系上1个建设。' },
      { name: '光粒打击', count: 4, cost: '6⚡', tag: '2级', desc: '无论是否防御均毁灭目标恒星；可被掩体星环/量子幽灵防御。' },
      { name: '湮灭打击', count: 3, cost: '8⚡', tag: '3级', desc: '无论是否防御均毁灭目标恒星及所有建造牌；仅量子幽灵可防御。' },
      { name: '降维打击', count: 3, cost: '10⚡', tag: '∞级', desc: '彻底清除目标星系，无法防御（低光速黑洞除外）。' },
      { name: '科技锁死', count: 3, cost: '6⚡', tag: '∞级 · 瞬发', desc: '立即生效，指定一名其他存活玩家，该玩家接下来3回合所有已打出建设造物失效（面壁者计划除外），且无法打出建设牌。' },
      { name: '水滴突袭', count: 3, cost: '2⚡', tag: '2级 · 速度2', desc: '飞行速度为2，优先摧毁目标1座已打出建设牌（防御类优先）；无建设则随机摧毁1张建造手牌；均无则失效，不淘汰玩家。' },
    ],
  },
  {
    title: '建设牌（共 39 张）',
    color: 'text-emerald-300',
    border: 'border-emerald-500/30 bg-emerald-950/20',
    cards: [
      { name: '太阳能阵列', count: 6, cost: '2⚡', tag: '依赖恒星', desc: '每回合开始能量 +1（恒星毁灭后失效）。' },
      { name: '聚变反应堆', count: 6, cost: '3⚡', tag: '不依赖恒星', desc: '每回合开始能量 +1。' },
      { name: '暗物质收集器', count: 3, cost: '4⚡', tag: '不依赖恒星', desc: '正常每回合 +1 能量；若所在星系恒星已被毁灭，改为每回合 +2 能量。' },
      { name: '反物质引擎', count: 3, cost: '6⚡', tag: '不依赖恒星', desc: '每回合开始能量 +2。' },
      { name: '戴森球', count: 3, cost: '6⚡', tag: '依赖恒星 · 限1', desc: '每回合开始能量 +3（每个星系限建1个）。' },
      { name: '掩体星环', count: 5, cost: '6⚡', tag: '不依赖恒星', desc: '可在2级及以下打击（热核打击、光粒打击）中幸存。' },
      { name: '量子幽灵', count: 3, cost: '8⚡', tag: '不依赖恒星', desc: '可在3级及以下打击（含湮灭打击）中幸存。' },
      { name: '光速飞船', count: 2, cost: '10⚡', tag: '一次性', desc: '立即跃迁至随机其他未清除星系，不能携带能量和建造牌，限用1次。' },
      { name: '监听基地', count: 2, cost: '2⚡', tag: '不依赖恒星', desc: '所在星系接收广播后可免除强制回应，自由保持静默。' },
      { name: '执剑人', count: 2, cost: '5⚡', tag: '不依赖恒星 · 1次', desc: '受到非降维打击结算时触发并废弃（被淘汰也生效）：公开攻击者真实坐标；同时被多人攻击时任选1位公布。' },
      { name: '面壁者计划', count: 2, cost: '4⚡', tag: '不依赖恒星', desc: '永久使科技锁死回合-1（可叠加）；下1张建设牌背面暗置，直到被毁灭。' },
      { name: '低光速黑洞', count: 2, cost: '7⚡', tag: '不依赖恒星', desc: '免疫所有打击；下回合起禁打打击/广播（也无法回应）、仅可通过单方解盟获得能量、每回合初支付1能量维持（耗尽死亡）；可主动拆除（不返还能量），拆除当回合禁其他行动，下回合初解除。' },
    ],
  },
  {
    title: '策略牌（共 6 张）',
    color: 'text-amber-300',
    border: 'border-amber-500/30 bg-amber-950/20',
    cards: [
      { name: '给岁月以文明', count: 2, cost: '1⚡', tag: '策略', desc: '复苏任意1个恒星已毁灭（未被降维清除）的星系；复苏星系内每位玩家造物上限锁定为2（已有≥2个时保留现状但无法新建）。' },
      { name: '给文明以岁月', count: 2, cost: '1⚡', tag: '策略', desc: '复活1名已淘汰的指定玩家至随机空置且恒星未毁灭的星系（无满足条件星系则失败）；复活玩家获4能量5手牌，位次移至本轮最后且当轮参与出牌。' },
      { name: '永结同盟', count: 2, cost: '2⚡', tag: '策略 · 结盟', desc: '随机向一位存活且没有盟友的其他玩家发出结盟申请。对方同意结盟也需支付2能量（不足则失败）；若对方拒绝，退回卡牌和能量。' },
    ],
  },
  {
    title: '特殊基础牌（共 16 张 · 不占手牌上限）',
    color: 'text-cyan-300',
    border: 'border-cyan-500/30 bg-cyan-950/20',
    cards: [
      { name: '能量采集', count: 5, cost: '0⚡', tag: '基础', desc: '立即获得 +1 能量（低光速黑洞生效期间不可打出）。' },
      { name: '聚变爆发', count: 3, cost: '0⚡', tag: '基础', desc: '立即获得 +2 能量（低光速黑洞生效期间不可打出）。' },
      { name: '应急补给', count: 4, cost: '0⚡', tag: '基础', desc: '立即从牌库抽取 1 张手牌。' },
      { name: '技术迭代', count: 2, cost: '0⚡', tag: '基础', desc: '立即从牌库抽取 2 张手牌。' },
      { name: '能量回收', count: 2, cost: '0⚡', tag: '基础', desc: '立即获得 +1 能量并从牌库抽取 1 张手牌（低光速黑洞生效期间不可打出）。' },
    ],
  },
];

export function RulesModal({ open, onClose }) {
  const [tab, setTab] = useState('rules');
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-2xl border border-cyan-500/40 bg-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-cyan-300">
              <BookOpen className="h-5 w-5" />
              <h3 className="text-base font-bold">《代号：黑暗森林》规则与图鉴</h3>
            </div>
            <div className="flex items-center rounded-lg bg-slate-950/80 p-0.5 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setTab('rules')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  tab === 'rules' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                规则说明
              </button>
              <button
                type="button"
                onClick={() => setTab('cards')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer ${
                  tab === 'cards' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                手牌图鉴 (116张)
              </button>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        {tab === 'cards' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-slate-300">
            {CARD_COMPENDIUM.map((group) => (
              <section key={group.title}>
                <h4 className={`font-bold mb-2 ${group.color}`}>{group.title}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.cards.map((c) => (
                    <div key={c.name} className={`rounded-xl border p-2.5 ${group.border}`}>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="font-bold text-slate-100">{c.name}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">×{c.count}张</span>
                      </div>
                      <div className="flex items-center gap-1.5 mb-1 text-[10px]">
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-300">
                          {c.cost}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                          {c.tag}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300/90 leading-snug">{c.desc}</p>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-slate-300 leading-relaxed">
          <section className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
            <h4 className="font-bold text-amber-300 mb-1">📋 更新日志</h4>
            <p className="text-slate-200 leading-relaxed mb-1">
              <strong>2026/12/05 更新：</strong>「科技锁死」改为指定一名其他存活玩家，效果仅作用于该玩家。结盟取消每回合额外获得的 1 点能量，背刺方立即获得 <strong>2 点能量</strong>。
            </p>
            <p className="text-slate-200 leading-relaxed mb-1">
              <strong>2026/12/03 更新：</strong>初始能量调整为 <strong>4 点</strong>，初始手牌与手牌上限调整为 <strong>5 张</strong>；<strong>特殊基础牌不再占用手牌上限</strong>。
            </p>
            <p className="text-slate-200 leading-relaxed">
              <strong>2026/12/01 更新：</strong>新增卡牌「不要回答！」、「水滴突袭」、「执剑人」、「面壁者计划」、「低光速黑洞」、「给岁月以文明」；优化「科技锁死」费用与效果；新增对多次广播背刺者的制衡；新增突发事件。
            </p>
          </section>

          <section>
            <h4 className="font-bold text-cyan-300 mb-1">一、开局与回合流程</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>3~9 名玩家开局随机分配 1 个秘密母星（1~9号星系）、初始 <strong>5 张手牌</strong>、<strong>4 点能量</strong>。</li>
              <li>每轮到自己回合开始时：自动 <strong>+1 基础能量</strong> + 面前有效发电建筑产电，并结算到期的在途打击。</li>
              <li><strong>第 1 轮限制</strong>：每位玩家第一回合<strong>不能出牌</strong>，只能选择弃/换 <strong>1 张</strong>手牌或直接结束回合。</li>
              <li>第 2 轮起回合内可自由进行多次操作（能量足够即可）：<strong>打出</strong>手牌、单张<strong>弃置</strong>或批量<strong>换牌</strong>（每回合最多 2 张）、<strong>拆除</strong>建筑（回收一半能量，向下取整）。出牌、弃牌或被摧毁手牌后均不立即补牌。</li>
              <li>点击<strong>【结束回合】</strong>时将手牌补充至 <strong>5 张</strong>（<strong>特殊基础牌不占用手牌上限</strong>），随后切换至下一位玩家；牌堆耗尽时会将废牌区与桌面已翻开广播牌重洗。</li>
              <li><strong>突发事件</strong>：由主持人手动预约，在下一轮轮首触发并持续 1 整轮的宇宙突发事件（如产能翻倍、全牌+1费、全员+1能量/摸1牌等）。</li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-sky-300 mb-1">二、广播牌（无线电静默）</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>只能指定距离自己母星范围（1 / 2 / ∞）内的未清除星系。</li>
              <li>母星正好为目标星系且无【监听基地】的玩家，若<strong>手中有广播牌则必须强制回应</strong>（无广播牌时可自由选择【空牌回应】或【不回应】）；其余范围内玩家可自由【不回应】（不公屏播报）。</li>
              <li>无人回应：广播牌暗置进废牌区，发布者 <strong>+1 能量</strong>。</li>
              <li>有人回应（多人则发布者选 1 人）同时亮牌：双合作各 +3；一合作一伪装，伪装 +6 / 合作 0；双伪装各 0。面前明置的伪装广播牌达到 3 张时，向全宇宙公布其模糊坐标（中央/外环/边缘）。</li>
              <li><strong>不要回答！（2费，∞范围）</strong>：仅可主动打出（不可用于回应广播）；无人回应时其他所有玩家 +1 能量、自己 -1 能量（无能量则随机弃 1 张手牌）；有人回应则结算时公布回应者的模糊坐标（中央/外环/边缘）。</li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-rose-300 mb-1">三、打击牌与延迟结算</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>打出后按真实母星到目标星系最短距离 D 轮保密飞行，再次轮到发射者回合时自动结算。</li>
              <li><strong>热核打击（4费，1级）</strong>：未防御则淘汰；若被防御，随机摧毁目标 1 座建筑。</li>
              <li><strong>光粒打击（6费，2级）</strong>：无论是否防御均毁灭目标恒星；无 2 级以上防御则淘汰。</li>
              <li><strong>湮灭打击（8费，3级）</strong>：无论是否防御均毁灭目标恒星及全部建造牌；无量子幽灵则淘汰。</li>
              <li><strong>降维打击（10费，∞级）</strong>：彻底清除目标星系，无法防御直接淘汰（低光速黑洞除外）。</li>
              <li><strong>科技锁死（6费，∞级）</strong>：<strong>立即生效</strong>，指定一名其他存活玩家，该玩家接下来 3 回合所有建设造物失效（面壁者计划除外），且无法打出建设牌。</li>
              <li><strong>水滴突袭（2费，2级，速度2）</strong>：快速抵达并按优先级摧毁 1 座建筑（防御类优先），无建筑则随机摧毁 1 张建造手牌，不能淘汰玩家。</li>
              <li>淘汰玩家时，攻击者获得 <strong>剩余存活玩家数 × 3</strong> 能量。</li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-emerald-300 mb-1">四、建设牌与策略牌</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li>点击任意玩家（含自己）面前的建筑标签，可随时查看详细效果与是否依赖恒星。</li>
              <li>恒星被毁后文明仍可存活，但依赖恒星的建筑（太阳能阵列、戴森球）停止产电；聚变反应堆、暗物质收集器（恒星被毁后改为 +2 能量）、反物质引擎不依赖恒星。</li>
              <li><strong>掩体星环</strong>防 ≤2 级打击，<strong>量子幽灵</strong>防 ≤3 级打击（均为永久建筑，除非被摧毁/拆除）。</li>
              <li><strong>执剑人（5费）</strong>、<strong>面壁者计划（4费）</strong>、<strong>低光速黑洞（7费）</strong>：提供坐标反制、科技锁死减免与暗置建造、黑域免疫（每回合消耗 1 能量维持）等特殊策略。</li>
              <li><strong>给岁月以文明（1费）</strong>：复苏任意被毁灭（未被降维）的恒星，复苏星系内每位玩家造物上限锁定为 2。</li>
              <li><strong>给文明以岁月（1费）</strong>：复活一名已淘汰玩家至随机空置且恒星未毁灭的星系（4 能量、5 张牌，位次移至本轮最后且当轮参与出牌）。</li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-amber-300 mb-1">五、结盟系统与残局机制</h4>
            <ul className="list-disc pl-4 space-y-1">
              <li><strong>建立同盟（永结同盟，2费）</strong>：每位玩家至多拥有 <strong>1 个盟友</strong>。发起方支付 2 能量，随机向一位存活且没有盟友的其他玩家发出申请。受邀方同意也需支付 2 能量（能量不足则失败）；若对方拒绝，退回卡牌与能量。</li>
              <li><strong>结盟共享（限制）</strong>：结盟后双方互相暴露自己的<strong>真实星系坐标</strong>与<strong>所有手牌</strong>。</li>
              <li><strong>盟友协作</strong>：轮到自己回合时，每回合可申请与盟友<strong>交换 1 张手牌</strong>或请求盟友<strong>转移 1~2 点能量</strong>（黑洞状态不可使用）。</li>
              <li><strong>结盟破裂</strong>：率先手动解除同盟或对盟友所在星系发动打击牌的一方立即获得 <strong>2 点能量</strong>，双方解除同盟。一方被淘汰时自动解除同盟，无背刺奖励。</li>
              <li><strong>和谈与威慑平衡</strong>：仅剩 2 名存活玩家且未触发威慑平衡时，可点击「和谈」申请双赢；若发生打击宣告则触发威慑平衡（双方妥协可达成共同胜利）。</li>
              <li><strong>2 人残局武器研发</strong>：仅剩 2 名存活玩家时，每回合限 1 次，可选中 1 张手牌并支付 2 能量，从牌库（若无则从弃牌堆）随机抽取 1 张打击牌。</li>
            </ul>
          </section>
        </div>
        )}
      </div>
    </div>
  );
}

export function GameOverModal({ gameState, isHost, onReset, onOpenStats }) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (gameState.status !== 'ended') {
      setDismissed(false);
    }
  }, [gameState.status]);

  if (gameState.status !== 'ended' || !gameState.winnerInfo || dismissed) return null;

  const unlockedList = gameState.winnerInfo.unlockedAchievements || [];
  const pointsAwarded = gameState.winnerInfo.pointsAwarded || [];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/60 bg-slate-900 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
          <Trophy className="h-6 w-6" />
        </div>
        <h3 className="text-lg font-bold text-slate-100 mb-2">对局结束</h3>
        <p className="text-sm text-amber-200 mb-4">{gameState.winnerInfo.message}</p>

        {pointsAwarded.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-500/35 bg-amber-950/25 p-3 text-left">
            <div className="text-xs font-bold text-amber-300 mb-1.5">✨ 本局积分结算</div>
            <div className="space-y-1 max-h-36 overflow-y-auto">
              {pointsAwarded.map((entry) => {
                const isSelf = gameState.self?.id && entry.playerId === gameState.self.id;
                return (
                  <div
                    key={entry.playerId || entry.nickname}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] ${
                      isSelf ? 'bg-amber-500/15 text-amber-100 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <span className="truncate">
                      {entry.nickname}
                      {isSelf ? '（你）' : ''}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="text-emerald-300 font-bold">+{entry.totalEarned}</span>
                      <span className="text-[10px] text-slate-400 ml-1">
                        (保底{entry.base}
                        {entry.bonus > 0 ? ` + ${entry.bonusLabel}${entry.bonus}` : ''})
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {unlockedList.length > 0 && (
          <div className="mb-4 rounded-xl border border-purple-500/40 bg-purple-950/30 p-3 text-left">
            <div className="text-xs font-bold text-purple-200 mb-1.5">🎖️ 本局解锁成就</div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {unlockedList.map((entry) => (
                <div key={entry.playerId || entry.nickname} className="text-[11px] text-slate-200">
                  <span className="font-bold text-cyan-300">{entry.nickname}：</span>
                  {entry.unlocked.map((a) => `${a.icon} ${a.name}`).join('、')}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {isHost && (
            <button
              onClick={onReset}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              重置对局
            </button>
          )}
          {onOpenStats && (
            <button
              onClick={onOpenStats}
              className="rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-900/50 cursor-pointer"
            >
              🏆 排行榜与成就
            </button>
          )}
          <button
            onClick={() => setDismissed(true)}
            className="rounded-xl bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            查看桌面
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlayerTargetModal({ card, players, selfPlayerId, onSelect, onCancel }) {
  if (!card) return null;
  const isTechLock = card.strikeType === 'tech_lock';
  const candidates = (players || []).filter((p) => isTechLock ? p.alive && p.id !== selfPlayerId : !p.alive);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-bold text-amber-300">
            {isTechLock ? '选择科技锁死的目标玩家' : '🕊️ 选择要复活的已淘汰玩家'}
          </h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-slate-300 mb-3">{card.description}</p>
        {candidates.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400 mb-3">
            {isTechLock ? '当前没有其他存活玩家' : '当前没有已淘汰的玩家可供复活'}
          </div>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto mb-3">
            {candidates.map((p) => (
              <button
                key={p.id}
                onClick={() => onSelect(p.id)}
                className="flex w-full items-center justify-between rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs hover:bg-amber-900/40 cursor-pointer"
              >
                <span className="font-bold text-slate-100">{p.nickname}</span>
                <span className="text-[11px] text-amber-300">
                  {isTechLock ? '选为目标' : '点击复活'}
                </span>
              </button>
            ))}
          </div>
        )}
        <button
          onClick={onCancel}
          className="w-full rounded-xl bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
        >
          取消
        </button>
      </div>
    </div>
  );
}

export function AllianceResponseModal({ gameState, selfPlayer, onRespond }) {
  const pa = gameState.pendingAlliance;
  if (gameState.phase !== 'alliance_response' || !pa || !selfPlayer || pa.targetId !== selfPlayer.id) {
    return null;
  }
  const canAfford = selfPlayer.energy >= 2;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/60 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-base font-bold text-emerald-300 mb-2">🤝 收到永结同盟申请</h3>
        <p className="text-xs text-slate-300 mb-3">
          玩家 <strong className="text-amber-300">{pa.initiatorName}</strong> 向你发出【永结同盟】邀请。同意结盟需支付{' '}
          <strong className="text-amber-300">2 能量</strong>，双方将互相公开母星坐标与所有手牌。
        </p>
        {!canAfford && (
          <p className="rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-1.5 text-[11px] text-rose-300 mb-3">
            你当前能量不足 2 点（当前 {selfPlayer.energy}），同意将导致结盟失败并退回对方卡牌。
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onRespond(true)}
            className="rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
          >
            同意结盟 (-2⚡)
          </button>
          <button
            onClick={() => onRespond(false)}
            className="rounded-xl bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            拒绝（退回对方）
          </button>
        </div>
      </div>
    </div>
  );
}

export function AllianceActionModal({ gameState, selfPlayer, onRespond }) {
  const paa = gameState.pendingAllianceAction;
  if (gameState.phase !== 'alliance_action_response' || !paa || !selfPlayer || paa.targetId !== selfPlayer.id) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/60 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-base font-bold text-emerald-300 mb-2">
          {paa.type === 'swap' ? '🔄 盟友请求换牌' : '⚡ 盟友请求转移能量'}
        </h3>
        {paa.type === 'swap' ? (
          <p className="text-xs text-slate-300 mb-4">
            盟友 <strong className="text-amber-300">{paa.initiatorName}</strong> 想用{' '}
            <strong className="text-cyan-300">【{paa.initiatorCardName}】</strong> 交换你手中的{' '}
            <strong className="text-amber-300">【{paa.targetCardName}】</strong>。是否同意？
          </p>
        ) : (
          <p className="text-xs text-slate-300 mb-4">
            盟友 <strong className="text-amber-300">{paa.initiatorName}</strong> 请求你向其转移{' '}
            <strong className="text-amber-300">{paa.amount} 点能量</strong>。是否同意？
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onRespond(true)}
            className="rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
          >
            同意
          </button>
          <button
            onClick={() => onRespond(false)}
            className="rounded-xl bg-slate-700 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            拒绝
          </button>
        </div>
      </div>
    </div>
  );
}

export function PeaceResponseModal({ gameState, selfPlayer, onRespond }) {
  const pp = gameState.pendingPeace;
  if (gameState.phase !== 'peace_response' || !pp || !selfPlayer || pp.targetId !== selfPlayer.id) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/60 bg-slate-900 p-5 shadow-2xl">
        <h3 className="text-base font-bold text-amber-300 mb-2">🕊️ 收到和谈请求</h3>
        <p className="text-xs text-slate-300 mb-4">
          场上仅剩 2 名玩家，<strong className="text-amber-300">{pp.initiatorName}</strong> 向你发起和谈！若同意，双方直接达成共同胜利；若拒绝，战争继续。
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onRespond(true)}
            className="rounded-xl bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            同意和谈（双赢）
          </button>
          <button
            onClick={() => onRespond(false)}
            className="rounded-xl bg-rose-700 py-2 text-xs font-bold text-white hover:bg-rose-600 cursor-pointer"
          >
            拒绝和谈（继续打）
          </button>
        </div>
      </div>
    </div>
  );
}

export function AllianceManageModal({
  open,
  gameState,
  selfPlayer,
  allyPlayer,
  onClose,
  onRequestSwap,
  onRequestEnergy,
  onBreakAlliance,
}) {
  const [myCardId, setMyCardId] = useState(null);
  const [allyCardId, setAllyCardId] = useState(null);

  if (!open || !selfPlayer || !allyPlayer) return null;

  const isMyTurn =
    gameState.status === 'playing' &&
    gameState.currentPlayerId === selfPlayer.id &&
    gameState.phase === 'action' &&
    selfPlayer.alive;
  const canInteract = isMyTurn && !selfPlayer.allianceActionUsedThisTurn;
  const blackDomainBlocked = selfPlayer.blackDomainActive || allyPlayer.blackDomainActive;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-emerald-500/50 bg-slate-900 p-5 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-bold text-emerald-300">
              🤝 盟友：{allyPlayer.nickname}（母星：{allyPlayer.starId ? `${allyPlayer.starId}号` : '?'} · ⚡{allyPlayer.energy}）
            </h3>
            <p className="text-[11px] text-slate-400">
              互相公开坐标与手牌；非黑洞状态下每回合开始额外 +1 能量。
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto pr-1 text-xs">
          {/* 盟友手牌 */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="font-semibold text-slate-300 mb-2">
              盟友手牌（{(allyPlayer.hand || []).length} 张）{canInteract ? '— 可点选 1 张用于换牌' : ''}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(allyPlayer.hand || []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={!canInteract}
                  onClick={() => setAllyCardId((prev) => (prev === c.id ? null : c.id))}
                  className={`rounded-lg border px-2 py-1 text-[11px] text-left transition cursor-pointer disabled:cursor-default ${
                    allyCardId === c.id
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                  }`}
                  title={c.description}
                >
                  {c.name} ({c.cost}⚡)
                </button>
              ))}
            </div>
          </div>

          {/* 自己手牌（用于换牌） */}
          {canInteract && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="font-semibold text-slate-300 mb-2">选择自己 1 张手牌与盟友交换</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(selfPlayer.hand || []).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setMyCardId((prev) => (prev === c.id ? null : c.id))}
                    className={`rounded-lg border px-2 py-1 text-[11px] transition cursor-pointer ${
                      myCardId === c.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    {c.name} ({c.cost}⚡)
                  </button>
                ))}
              </div>
              <button
                disabled={!myCardId || !allyCardId}
                onClick={() => {
                  onRequestSwap(myCardId, allyCardId);
                  setMyCardId(null);
                  setAllyCardId(null);
                  onClose();
                }}
                className="w-full rounded-xl bg-cyan-600 py-1.5 text-xs font-bold text-white hover:bg-cyan-500 disabled:opacity-40 cursor-pointer"
              >
                发起换牌请求
              </button>
            </div>
          )}

          {/* 请求转移能量 */}
          {canInteract && (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="font-semibold text-slate-300 mb-2">请求盟友向你转移能量</div>
              {blackDomainBlocked ? (
                <p className="text-[11px] text-violet-300">一方处于低光速黑洞状态，无法参与能量转移。</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={allyPlayer.energy < 1}
                    onClick={() => {
                      onRequestEnergy(1);
                      onClose();
                    }}
                    className="rounded-xl bg-amber-600 py-1.5 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-40 cursor-pointer"
                  >
                    请求转移 1⚡
                  </button>
                  <button
                    disabled={allyPlayer.energy < 2}
                    onClick={() => {
                      onRequestEnergy(2);
                      onClose();
                    }}
                    className="rounded-xl bg-amber-600 py-1.5 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-40 cursor-pointer"
                  >
                    请求转移 2⚡
                  </button>
                </div>
              )}
            </div>
          )}

          {!isMyTurn && (
            <p className="text-[11px] text-slate-400 text-center">仅在你的回合内可发起换牌或请求转移能量。</p>
          )}
          {isMyTurn && selfPlayer.allianceActionUsedThisTurn && (
            <p className="text-[11px] text-amber-300 text-center">本回合已使用过盟友交互。</p>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
          <button
            onClick={() => {
              onBreakAlliance();
              onClose();
            }}
            className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-900/70 cursor-pointer"
          >
            💔 单方面解除同盟 (+2⚡)
          </button>
          <button
            onClick={onClose}
            className="rounded-xl bg-slate-700 px-4 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-600 cursor-pointer"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
