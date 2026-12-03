import { useEffect, useMemo, useState } from 'react';
import { Trophy, Award, History, X, RefreshCw, Crown, Sparkles, Lock } from 'lucide-react';

const RARITY_STYLES = {
  common: {
    label: '普通',
    badge: 'border-slate-600/60 bg-slate-800/80 text-slate-300',
    card: 'border-slate-700/80 bg-slate-900/70',
  },
  rare: {
    label: '稀有',
    badge: 'border-cyan-500/50 bg-cyan-950/70 text-cyan-300',
    card: 'border-cyan-500/40 bg-cyan-950/25',
  },
  epic: {
    label: '史诗',
    badge: 'border-purple-500/50 bg-purple-950/70 text-purple-300',
    card: 'border-purple-500/40 bg-purple-950/25',
  },
  legendary: {
    label: '传说',
    badge: 'border-amber-400/60 bg-amber-950/80 text-amber-300',
    card: 'border-amber-400/50 bg-amber-950/30 shadow-sm shadow-amber-500/10',
  },
};

function formatTime(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function StatsModal({ open, onClose, currentNickname = '', initialTab = 'leaderboard' }) {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [selectedPlayerKey, setSelectedPlayerKey] = useState('');

  const fetchStats = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/stats');
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || '加载战绩失败');
      }
      setData(json);
    } catch (err) {
      setError(err.message || '网络错误，无法获取战绩');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      fetchStats();
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!data?.leaderboard) return;
    const lowerCurrent = (currentNickname || '').trim().toLowerCase();
    const hasCurrent = lowerCurrent && data.leaderboard.some((p) => p.key === lowerCurrent);
    if (hasCurrent && !selectedPlayerKey) {
      setSelectedPlayerKey(lowerCurrent);
    } else if (
      (!selectedPlayerKey || !data.leaderboard.some((p) => p.key === selectedPlayerKey)) &&
      data.leaderboard.length > 0
    ) {
      setSelectedPlayerKey(hasCurrent ? lowerCurrent : data.leaderboard[0].key);
    }
  }, [data, currentNickname, selectedPlayerKey]);

  const selectedPlayer = useMemo(() => {
    if (!data?.leaderboard?.length) return null;
    return data.leaderboard.find((p) => p.key === selectedPlayerKey) || data.leaderboard[0];
  }, [data, selectedPlayerKey]);

  if (!open) return null;

  const endingsList = data?.endingMeta ? Object.values(data.endingMeta) : [];
  const lowerCurrent = (currentNickname || '').trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4">
      <div className="flex w-full max-w-3xl max-h-[90dvh] flex-col rounded-2xl border border-cyan-500/40 bg-slate-900 shadow-2xl shadow-cyan-950/40 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 shrink-0">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold text-slate-100">宇宙战绩 · 排行榜与成就</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchStats}
              disabled={loading}
              title="刷新数据"
              className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              刷新
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary Banner */}
        {data && (
          <div className="border-b border-slate-800/80 bg-slate-950/60 px-4 py-3 shrink-0 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-2 py-2">
                <div className="text-[11px] text-slate-400">累计总局数</div>
                <div className="text-lg font-extrabold text-cyan-300">{data.totalGames}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-2 py-2">
                <div className="text-[11px] text-slate-400">已达成结局种类</div>
                <div className="text-lg font-extrabold text-amber-300">
                  {data.distinctNaturalEndingsReached}
                  <span className="text-xs font-normal text-slate-500"> / {data.totalNaturalEndings}</span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-2 py-2">
                <div className="text-[11px] text-slate-400">在榜文明数</div>
                <div className="text-lg font-extrabold text-emerald-300">
                  {data.leaderboard?.length || 0}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {endingsList.map((e) => (
                <span
                  key={e.key}
                  title={e.description}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2 py-0.5 text-[11px] text-slate-300"
                >
                  <span>{e.icon}</span>
                  <span>{e.label}:</span>
                  <strong className="text-cyan-300">{data.endings?.[e.key] || 0}</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-slate-800 px-4 pt-2 gap-2 shrink-0">
          {[
            { id: 'leaderboard', label: '排行榜', icon: Crown },
            { id: 'achievements', label: '玩家成就', icon: Award },
            { id: 'history', label: '近期战绩', icon: History },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-center text-xs text-rose-300">
              {error}
            </div>
          )}

          {!error && !data && loading && (
            <div className="py-12 text-center text-xs text-slate-400">正在加载宇宙档案...</div>
          )}

          {!error && data && tab === 'leaderboard' && (
            <div className="space-y-2">
              {data.leaderboard.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 py-10 text-center text-xs text-slate-400">
                  暂无完整对局记录，完成一局游戏后将自动上榜！
                </div>
              ) : (
                data.leaderboard.map((p, idx) => {
                  const isSelf = lowerCurrent && p.key === lowerCurrent;
                  const rankMedal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  return (
                    <div
                      key={p.key}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                        isSelf
                          ? 'border-cyan-400/60 bg-cyan-950/30'
                          : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 text-center text-sm font-bold text-amber-300 shrink-0">
                          {rankMedal}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-slate-100">
                              {p.nickname}
                            </span>
                            {isSelf && (
                              <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                                你
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-400">
                            <span>总局 {p.gamesPlayed}</span>
                            <span>独赢 {p.soloWins}</span>
                            <span>共同胜利 {p.jointWins}</span>
                            <span>淘汰 {p.eliminations}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-amber-300">{p.wins} 胜</div>
                          <div className="text-[11px] text-slate-400">胜率 {p.winRate}%</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPlayerKey(p.key);
                            setTab('achievements');
                          }}
                          className="flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-950/40 px-2 py-1 text-[11px] font-semibold text-purple-200 hover:bg-purple-900/50 cursor-pointer"
                        >
                          <Award className="h-3 w-3" />
                          {p.achievementCount}/{data.totalAchievementsCount || 0}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {!error && data && tab === 'achievements' && (
            <div className="space-y-3">
              {data.leaderboard.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">查看玩家：</span>
                    <select
                      value={selectedPlayer?.key || ''}
                      onChange={(e) => setSelectedPlayerKey(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-100 focus:border-cyan-500 focus:outline-none"
                    >
                      {data.leaderboard.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.nickname}（{p.achievementCount}/{data.totalAchievementsCount || 0}）
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedPlayer && (
                    <div className="flex items-center gap-2 text-xs">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                      <span className="text-slate-300">
                        已解锁{' '}
                        <strong className="text-amber-300">{selectedPlayer.achievementCount}</strong> /{' '}
                        {data.totalAchievementsCount || 0}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {!selectedPlayer || selectedPlayer.achievements.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 py-10 px-4 text-center space-y-2">
                  <Lock className="mx-auto h-6 w-6 text-slate-500" />
                  <div className="text-xs font-semibold text-slate-300">
                    暂未解锁任何成就
                  </div>
                  <div className="text-[11px] text-slate-500">
                    共有 {data.totalAchievementsCount || 0} 项隐藏成就，达成累计条件后才会揭晓真容。
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-[11px] text-slate-400 px-1">
                    仅展示已解锁成就；其余 {Math.max(0, (data.totalAchievementsCount || 0) - selectedPlayer.achievements.length)} 项隐藏成就将在达成后自动揭晓。
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedPlayer.achievements.map((ach) => {
                      const style = RARITY_STYLES[ach.rarity] || RARITY_STYLES.common;
                      return (
                        <div
                          key={ach.id}
                          className={`rounded-xl border p-3 transition ${style.card}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xl shrink-0">{ach.icon}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-100 truncate">
                                    {ach.name}
                                  </span>
                                  <span
                                    className={`rounded border px-1.5 py-0.2 text-[10px] font-semibold ${style.badge}`}
                                  >
                                    {style.label}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                                  {ach.description}
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="mt-2 text-right text-[10px] text-emerald-300/80">
                            ✓ 解锁于 {formatTime(ach.unlockedAt)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {!error && data && tab === 'history' && (
            <div className="space-y-2">
              {data.recentMatches.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/50 py-10 text-center text-xs text-slate-400">
                  暂无历史对局记录
                </div>
              ) : (
                data.recentMatches.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span>{m.endingIcon}</span>
                        <span className="font-bold text-amber-300">{m.endingLabel}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400">第 {m.roundNumber} 轮</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400">{m.playerCount} 人局</span>
                      </div>
                      <span className="text-[11px] text-slate-500">{formatTime(m.endedAt)}</span>
                    </div>
                    {m.winners?.length > 0 && (
                      <div className="text-emerald-300 font-semibold mb-0.5">
                        胜者：{m.winners.join('、')}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400">
                      参战：{m.players?.join('、') || '无'}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
