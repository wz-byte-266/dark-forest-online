import { useState } from 'react';
import { Sparkles, Shield, Eye, User, Lock, Clock, Trophy } from 'lucide-react';
import StatsModal from './StatsModal';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-\u4e00-\u9fa5]{1,16}$/;

export default function JoinScreen({
  onJoin,
  error,
  pendingApproval,
  onCancelApproval,
  equippedCosmetics,
  initialNickname = '',
  qianPortrait,
  onQianPortraitChange,
  onPreviewCosmetics,
  onCosmeticsChanged,
}) {
  const [nickname, setNickname] = useState(initialNickname);
  const [roomId, setRoomId] = useState('default');
  const [role, setRole] = useState('player');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');
  const [showStats, setShowStats] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLocalError('');
    if (!nickname) {
      setLocalError('请输入用户 ID（昵称）');
      return;
    }
    if (/\s/.test(nickname)) {
      setLocalError('用户 ID 不可包含空格或空白字符');
      return;
    }
    if (!SAFE_ID_REGEX.test(nickname)) {
      setLocalError('用户 ID 仅支持中文、字母、数字、_ 和 -（1~16位），禁止特殊/攻击字符');
      return;
    }
    setSubmitting(true);
    await onJoin({ roomId, nickname, role, password });
    setSubmitting(false);
  };

  return (
    <div className="df-app-bg df-join-screen relative flex h-full w-full items-center justify-center p-4 overflow-y-auto">
      <div className="df-themed-panel w-full max-w-md rounded-2xl border border-slate-800/80 bg-slate-900/80 backdrop-blur-xl p-6 shadow-2xl shadow-cyan-950/30">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-400">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-wide text-slate-100">精神病院の游戏室</h1>
            <p className="text-xs text-slate-400">三体 · 黑暗森林 / 你画我猜 / 你说我猜 / 数字炸弹</p>
          </div>
        </div>

        {pendingApproval ? (
          <div className="space-y-4 py-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
              <Clock className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100">等待主持人审批中...</h2>
              <p className="mt-1 text-xs text-slate-400">
                你的入房申请（ID：<strong className="text-cyan-300">{nickname}</strong>）已发送至主持人后台，同意后将自动进入房间。
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelApproval}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              取消申请
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">昵称</label>
              <input
                type="text"
                maxLength={16}
                required
                placeholder="输入你的代号"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">房间号</label>
              <input
                type="text"
                maxLength={20}
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="default"
                className="w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">选择身份</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'player', label: '玩家', icon: User, desc: '参与三体' },
                { id: 'host', label: '主持人', icon: Shield, desc: '限1人' },
                { id: 'spectator', label: '观众', icon: Eye, desc: '可参与猜词' },
              ].map((item) => {
                const Icon = item.icon;
                const active = role === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRole(item.id)}
                    className={`flex flex-col items-center rounded-xl border p-2.5 transition ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-300 shadow-inner'
                        : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4 mb-1" />
                    <span className="text-xs font-semibold">{item.label}</span>
                    <span className="text-[10px] opacity-70">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {role === 'host' && (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1 flex items-center gap-1">
                <Lock className="h-3 w-3" /> 主持人密码
              </label>
              <input
                type="password"
                required
                placeholder="请输入主持人密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>
          )}

          {(localError || error) && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-300">
              {localError || error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !nickname.trim()}
            className="df-join-submit w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-sm font-bold text-white shadow-lg shadow-cyan-500/20 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition cursor-pointer"
          >
            {submitting ? '正在提交...' : role === 'host' ? '进入房间' : '提交入房申请'}
          </button>

          <button
            type="button"
            onClick={() => setShowStats(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-900/40 transition cursor-pointer"
          >
            <Trophy className="h-3.5 w-3.5" /> 战绩排行榜 · 成就与积分商城
          </button>
        </form>
        )}
      </div>
      <StatsModal
        open={showStats}
        onClose={() => setShowStats(false)}
        currentNickname={nickname}
        equippedCosmetics={equippedCosmetics}
        qianPortrait={qianPortrait}
        onQianPortraitChange={onQianPortraitChange}
        onPreviewCosmetics={onPreviewCosmetics}
        onCosmeticsChanged={onCosmeticsChanged}
      />
    </div>
  );
}
