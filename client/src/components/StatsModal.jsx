import NsfwWallpaper from './NsfwWallpaper';
import { NSFW_WALLPAPER_BY_ID } from '../data/nsfwWallpapers';
import { getProfileSkinClass } from '../cosmetics.js';
import ProfileMeteors from './ProfileMeteors.jsx';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Trophy,
  Award,
  History,
  X,
  RefreshCw,
  Crown,
  Sparkles,
  Lock,
  ShoppingBag,
  Eye,
  Check,
  Palette,
  Layers,
  User,
} from 'lucide-react';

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

const WALLPAPER_POOLS = {
  theme: { id: 'permanent', key: 'themePool' },
  limited: { id: 'limited', key: 'limitedThemePool' },
  nsfw: { id: 'nsfw', key: 'nsfwThemePool' },
};

const NSFW_ACKNOWLEDGMENT = '我知晓所有壁纸为AI生成的虚拟创作，仅供内部娱乐，我不会外传所有壁纸内容，我不会因为xp不合辱骂攻击作者。';

function NsfwAcknowledgmentDialog({ onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const instructionsId = useId();
  const [typed, setTyped] = useState('');
  const matches = typed === NSFW_ACKNOWLEDGMENT;
  const blockClipboard = (event) => event.preventDefault();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={instructionsId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-amber-400/40 bg-slate-900 p-5 text-slate-100 backdrop:bg-slate-950/80"
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (matches) onConfirm();
        }}
      >
        <h2 id={titleId} className="text-lg font-semibold">NSFW 壁纸卡池声明</h2>
        <p id={instructionsId} className="text-sm text-slate-300">请手动输入下方完整声明（含标点），确认后进入卡池。</p>
        <p onCopy={blockClipboard} onDragStart={blockClipboard} className="select-none rounded-lg bg-slate-950 p-3 text-sm leading-relaxed text-amber-100">
          {NSFW_ACKNOWLEDGMENT}
        </p>
        <label className="block space-y-1 text-sm">
          <span>手动输入声明</span>
          <textarea
            autoFocus
            rows={3}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onPaste={blockClipboard}
            onDrop={blockClipboard}
            spellCheck={false}
            className="block w-full resize-y rounded-lg border border-slate-600 bg-slate-950 p-2"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg border border-slate-600 px-4 py-2 text-sm">取消</button>
          <button type="submit" disabled={!matches} className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold disabled:opacity-50">确认并进入</button>
        </div>
      </form>
    </dialog>
  );
}

const SHOP_CATEGORIES = [
  { id: 'theme', label: '壁纸常驻池', icon: Palette },
  { id: 'limited', label: '壁纸限定池', icon: Palette },
  { id: 'nsfw', label: 'NSFW 壁纸卡池', icon: Palette },
  { id: 'card', label: '手牌美化', icon: Layers },
  { id: 'profile', label: '玩家名片美化', icon: User },
];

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

function WallpaperCover({ itemId, className, owned = false }) {
  const nsfwWallpaper = NSFW_WALLPAPER_BY_ID.get(itemId);
  return (
    <div className={`df-theme-cover ${className}`} data-art={itemId} aria-hidden="true">
      {nsfwWallpaper && <NsfwWallpaper wallpaper={nsfwWallpaper} blurred={!owned} />}
      {itemId === 'theme_macaron_day' && (
        <div className="df-macaron-cover-map">
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  );
}

export default function StatsModal({
  open,
  onClose,
  currentNickname = '',
  initialTab = 'leaderboard',
  isHost = false,
  equippedCosmetics = { theme: 'theme_default', card: 'card_default' },
  qianPortrait = 1,
  onQianPortraitChange,
  onPreviewCosmetics,
  onCosmeticsChanged,
  onDailyCheckIn,
}) {
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);
  const [selectedPlayerKey, setSelectedPlayerKey] = useState('');

  // 商城状态
  const [shopData, setShopData] = useState(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [selectedShopFilter, setShopFilter] = useState('theme');
  const [acknowledgedNsfwFor, setAcknowledgedNsfwFor] = useState(null);
  const [pendingNsfwFor, setPendingNsfwFor] = useState(null);
  const lowerCurrent = currentNickname.trim().toLowerCase();
  const nsfwAcknowledgmentKey = `nsfw-wallpaper-acknowledgment:${lowerCurrent}`;
  const shopFilter = selectedShopFilter === 'nsfw' && acknowledgedNsfwFor !== nsfwAcknowledgmentKey
    ? 'theme'
    : selectedShopFilter;
  const [ageConfirmedFor, setAgeConfirmedFor] = useState(null);
  const [themeSelections, setThemeSelections] = useState({});
  const [shopActionLoading, setShopActionLoading] = useState('');
  const [shopFeedback, setShopFeedback] = useState({ type: '', text: '' });
  const [checkInError, setCheckInError] = useState('');
  const [previewOverride, setPreviewOverride] = useState({ theme: null, card: null });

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

  const fetchShop = async () => {
    setShopLoading(true);
    try {
      const nickname = currentNickname.trim();
      const q = nickname ? `?nickname=${encodeURIComponent(nickname)}` : '';
      const res = await fetch(`/api/shop${q}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || '加载商城失败');
      }
      setShopData(json);
      if (!isHost && nickname && json.profile && onCosmeticsChanged) {
        onCosmeticsChanged(json.profile);
      }
    } catch (err) {
      setShopFeedback({ type: 'error', text: err.message || '加载商城失败' });
    } finally {
      setShopLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setShopFilter('theme');
      setPendingNsfwFor(null);
      setAgeConfirmedFor(null);
      setPreviewOverride({ theme: null, card: null });
      setShopFeedback({ type: '', text: '' });
      setCheckInError('');
      fetchStats();
      fetchShop();
    } else if (onPreviewCosmetics) {
      onPreviewCosmetics(null);
    }
  }, [open, initialTab]);

  const dailyCheckIn = shopData?.dailyCheckIn;
  useEffect(() => {
    if (!open || !dailyCheckIn) return;
    const timer = setTimeout(() => {
      setCheckInError('');
      void fetchShop();
    }, dailyCheckIn.refreshInMs);
    return () => clearTimeout(timer);
  }, [open, dailyCheckIn]);

  const handleDailyCheckIn = async () => {
    if (!onDailyCheckIn || !dailyCheckIn || dailyCheckIn.claimed || shopActionLoading || shopLoading) return;
    setShopActionLoading('daily-check-in');
    setCheckInError('');
    try {
      const result = await onDailyCheckIn();
      if (!result?.ok) throw new Error(result?.error || '签到失败，请重试');
      setShopData((current) => current && ({
        ...current,
        dailyCheckIn: result.dailyCheckIn,
        profile: { ...current.profile, points: result.points },
      }));
      void fetchStats();
    } catch (err) {
      setCheckInError(err.message === 'operation has timed out' ? '签到请求超时，请重试' : err.message);
    } finally {
      setShopActionLoading('');
    }
  };

  const unlockedCosmetics = shopData?.profile?.nickname?.toLowerCase() === currentNickname.trim().toLowerCase()
    ? shopData?.profile?.unlockedCosmetics
    : undefined;

  useEffect(() => {
    if (!open || !onPreviewCosmetics) return;
    if (previewOverride.theme || previewOverride.card) {
      onPreviewCosmetics({
        theme: previewOverride.theme || equippedCosmetics.theme || 'theme_default',
        card: previewOverride.card || equippedCosmetics.card || 'card_default',
        ...(NSFW_WALLPAPER_BY_ID.has(previewOverride.theme) && {
          blurNsfwWallpaper: !isHost && !unlockedCosmetics?.includes(previewOverride.theme),
        }),
      });
    } else {
      onPreviewCosmetics(null);
    }
  }, [open, previewOverride, equippedCosmetics, onPreviewCosmetics, unlockedCosmetics, isHost]);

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

  const handleDrawTheme = async (count) => {
    if (isNsfwPool && !ageConfirmed) return;
    setShopActionLoading(`theme-draw-${count}`);
    setShopFeedback({ type: '', text: '' });
    try {
      const res = await fetch('/api/shop/theme-draw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: currentNickname.trim(),
          targetId,
          count,
          poolId: wallpaperPool.id,
          ...(isNsfwPool && { ageConfirmed }),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || '抽卡失败');
      setShopData((prev) => (prev ? { ...prev, profile: json.profile } : prev));
      const completedCount = json.batch?.count ?? 1;
      const hits = json.batch?.hits ?? (json.item ? [{ itemId: json.item.id, duplicate: json.duplicate }] : []);
      const resultText = hits.length
        ? hits.map((hit) => `抽到「${themeName(hit.itemId)}」${hit.duplicate ? '（兑换券 +1）' : ''}`).join(' · ')
        : `本次未抽到壁纸，保底进度 +${completedCount}`;
      setShopFeedback({
        type: 'success',
        text: completedCount === count ? resultText : `服务端实际完成 ${completedCount} 抽 · ${resultText}`,
      });
    } catch (err) {
      setShopFeedback({ type: 'error', text: err.message || '抽卡失败' });
    } finally {
      setShopActionLoading('');
    }
  };

  const handleBuyItem = async (item) => {
    if (!currentNickname.trim()) {
      setShopFeedback({ type: 'error', text: '请先填写或加入游戏昵称后再购买装扮' });
      return;
    }
    setShopActionLoading(item.id);
    setShopFeedback({ type: '', text: '' });
    try {
      const res = await fetch('/api/shop/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: currentNickname.trim(), itemId: item.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || '购买失败');
      }
      setShopData((prev) => (prev ? { ...prev, profile: json.profile } : prev));
      setPreviewOverride((prev) => ({ ...prev, [item.type]: null }));
      if (onCosmeticsChanged) onCosmeticsChanged(json.profile);
      setShopFeedback({
        type: 'success',
        text: `已${item.price === 0 ? '领取' : '购买'}并装备「${item.name}」`,
      });
    } catch (err) {
      setShopFeedback({ type: 'error', text: err.message || '购买失败' });
    } finally {
      setShopActionLoading('');
    }
  };

  const handleEquipItem = async (item) => {
    if (isHost) {
      const nextEquipped = {
        theme: equippedCosmetics?.theme || 'theme_default',
        card: equippedCosmetics?.card || 'card_default',
        profile: equippedCosmetics?.profile || 'profile_default',
        [item.type]: item.id,
      };
      setPreviewOverride((prev) => ({ ...prev, [item.type]: null }));
      if (onCosmeticsChanged) {
        onCosmeticsChanged({ equippedCosmetics: nextEquipped });
      }
      setShopFeedback({ type: 'success', text: `主持人已切换装扮为「${item.name}」` });
      return;
    }
    if (!currentNickname.trim()) {
      setShopFeedback({ type: 'error', text: '请先填写或加入游戏昵称后再切换装扮' });
      return;
    }
    setShopActionLoading(item.id);
    setShopFeedback({ type: '', text: '' });
    try {
      const res = await fetch('/api/shop/equip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: currentNickname.trim(), itemId: item.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || '装备失败');
      }
      setShopData((prev) => (prev ? { ...prev, profile: json.profile } : prev));
      setPreviewOverride((prev) => ({ ...prev, [item.type]: null }));
      if (onCosmeticsChanged) onCosmeticsChanged(json.profile);
      setShopFeedback({ type: 'success', text: `已切换装扮为「${item.name}」` });
    } catch (err) {
      setShopFeedback({ type: 'error', text: err.message || '装备失败' });
    } finally {
      setShopActionLoading('');
    }
  };

  const togglePreviewItem = (item) => {
    setPreviewOverride((prev) => ({
      ...prev,
      [item.type]: prev[item.type] === item.id ? null : item.id,
    }));
  };

  const selectShopFilter = (id) => {
    if (id === 'nsfw' && acknowledgedNsfwFor !== nsfwAcknowledgmentKey) {
      let saved;
      try {
        saved = localStorage.getItem(nsfwAcknowledgmentKey);
      } catch {
        // 确认仍可在当前商城会话内生效。
      }
      if (saved !== NSFW_ACKNOWLEDGMENT) {
        setPendingNsfwFor(nsfwAcknowledgmentKey);
        return;
      }
      setAcknowledgedNsfwFor(nsfwAcknowledgmentKey);
    }
    setShopFilter(id);
  };

  const confirmNsfwAcknowledgment = () => {
    try {
      localStorage.setItem(nsfwAcknowledgmentKey, NSFW_ACKNOWLEDGMENT);
    } catch {
      // 当前商城会话仍可进入卡池。
    }
    setAcknowledgedNsfwFor(nsfwAcknowledgmentKey);
    setPendingNsfwFor(null);
    setShopFilter('nsfw');
  };

  if (!open) return null;

  if (previewOverride.theme) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          autoFocus
          onClick={() => setPreviewOverride((prev) => ({ ...prev, theme: null }))}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setPreviewOverride((prev) => ({ ...prev, theme: null }));
          }}
          className="df-themed-panel flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-slate-100 shadow-lg cursor-pointer"
        >
          <X className="size-4" /> 结束预览 · 返回商城
        </button>
      </div>
    );
  }

  const endingsList = data?.endingMeta ? Object.values(data.endingMeta) : [];
  const catalog = shopData?.catalog || [];
  const defaultProfile = catalog.find((item) => item.id === 'profile_default');
  const wallpaperPool = WALLPAPER_POOLS[shopFilter];
  const isWallpaperPool = Boolean(wallpaperPool);
  const isNsfwPool = shopFilter === 'nsfw';
  const ageConfirmed = ageConfirmedFor === lowerCurrent;
  const poolKey = wallpaperPool?.key;
  const pool = shopData?.[poolKey];
  const poolProfile = shopData?.profile[poolKey];
  const shopItems = catalog.filter((item) => isWallpaperPool
    ? (!isNsfwPool || ageConfirmed)
      && (pool?.itemIds.includes(item.id) || (shopFilter === 'theme' && item.id === 'theme_default'))
      && unlockedCosmetics?.includes(item.id)
    : item.type === shopFilter && item !== defaultProfile);
  const selectionKey = `${poolKey}:${lowerCurrent}`;
  const selectedThemeId = themeSelections[selectionKey] ?? poolProfile?.targetId;
  const targetId = !pool?.itemIds.includes(selectedThemeId)
    ? pool?.itemIds[0]
    : selectedThemeId;
  const targetTheme = catalog.find((item) => item.id === targetId);
  const canViewTarget = isHost || unlockedCosmetics?.includes(targetId);
  const vouchers = Object.values(WALLPAPER_POOLS).reduce(
    (total, { key }) => total + (shopData?.profile[key]?.vouchers ?? 0), 0);
  const history = poolProfile?.history ?? [];
  const lastHit = poolProfile?.lastHit ?? history.findLast((batch) => batch.hits.length)?.hits.at(-1);
  const themeName = (id) => catalog.find((item) => item.id === id)?.name ?? id;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-3 sm:p-4">
      {pendingNsfwFor === nsfwAcknowledgmentKey && (
        <NsfwAcknowledgmentDialog
          onCancel={() => setPendingNsfwFor(null)}
          onConfirm={confirmNsfwAcknowledgment}
        />
      )}
      <div className="df-themed-panel flex w-full max-w-3xl max-h-[90dvh] flex-col rounded-2xl border border-cyan-500/40 bg-slate-900 shadow-2xl shadow-cyan-950/40 overflow-hidden">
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
        <div className="flex flex-wrap border-b border-slate-800 px-4 pt-2 gap-2 shrink-0">
          {[
            { id: 'leaderboard', label: '排行榜', icon: Crown },
            { id: 'achievements', label: '玩家成就', icon: Award },
            { id: 'shop', label: '积分商城', icon: ShoppingBag },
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
          {error && tab !== 'shop' && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-center text-xs text-rose-300">
              {error}
            </div>
          )}

          {!error && !data && loading && tab !== 'shop' && (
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
                            <span className="text-amber-300 font-semibold">✨ {p.points || 0} 分</span>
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

          {tab === 'shop' && (
            <div className="space-y-4">
              {/* 顶部积分余额 & 获取说明 */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-slate-950/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2 py-1 font-bold text-amber-300">
                    ✨ 积分余额：{isHost ? '∞' : shopData?.profile?.points ?? '—'}
                  </span>
                  <span className="text-slate-400">
                    当前账号：
                    <strong className="text-slate-200">
                      {currentNickname?.trim() || '未登录（请先输入昵称）'}
                    </strong>
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  自然完赛 +20 · 独赢 +100 · 威慑 +70 · 末位覆灭 +45 · 和谈 +30
                </span>
              </div>

              {onDailyCheckIn && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700 px-3.5 py-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-200">每日签到</h3>
                    <p className="text-xs text-slate-400">每天北京时间 00:00 刷新</p>
                    {checkInError && <p role="status" className="text-xs text-rose-300">{checkInError}</p>}
                  </div>
                  <button type="button" onClick={handleDailyCheckIn}
                    disabled={!dailyCheckIn || dailyCheckIn.claimed || shopLoading || Boolean(shopActionLoading)}
                    className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer disabled:cursor-default disabled:opacity-60">
                    {shopActionLoading === 'daily-check-in' ? '签到中…' : dailyCheckIn?.claimed
                      ? `今日已签到 · +${dailyCheckIn.reward} 积分`
                      : `签到领 ${dailyCheckIn?.reward ?? 10} 积分`}
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-2" aria-label="装扮分类">
                {SHOP_CATEGORIES.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={shopFilter === id}
                    onClick={() => selectShopFilter(id)}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 aria-pressed:border-violet-400/60 aria-pressed:bg-violet-400/15 aria-pressed:text-violet-100 cursor-pointer"
                  >
                    <Icon className="size-3.5" /> {label}
                  </button>
                ))}
                {shopFilter === 'profile' && defaultProfile && equippedCosmetics.profile !== defaultProfile.id && (
                  <button
                    type="button"
                    disabled={Boolean(shopActionLoading)}
                    onClick={() => handleEquipItem(defaultProfile)}
                    className="ml-auto rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    恢复默认名片
                  </button>
                )}
              </div>
              {isNsfwPool && (
                <section className="space-y-2 rounded-xl border border-amber-400/40 bg-amber-950/30 p-4 text-sm text-amber-100">
                  <h3 className="font-semibold">18+ 内容声明</h3>
                  <p>本卡池涉及 NSFW 成人内容，仅供内部分享与查看，禁止对外传播淫秽色情内容。图片内容不代表作者的世界观、人生观或价值观。抽取前须确认已年满 18 周岁。</p>
                  <label className="flex w-fit cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ageConfirmed}
                      onChange={(event) => setAgeConfirmedFor(event.target.checked ? lowerCurrent : null)}
                    />
                    我确认已年满 18 周岁
                  </label>
                </section>
              )}
              {isWallpaperPool && pool && poolProfile && !shopLoading && (
                <section className="space-y-3 rounded-xl border border-violet-500/40 bg-violet-950/30 p-4 text-sm text-slate-200">
                  {targetTheme && (!isNsfwPool || ageConfirmed) && (
                    <div className="relative isolate overflow-hidden rounded-lg">
                      <WallpaperCover itemId={targetTheme.id} className="aspect-[16/8]" owned={canViewTarget} />
                      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-slate-950 via-slate-950/75 to-transparent px-3 pb-3 pt-8">
                        <div>
                          <h3 className="text-lg font-bold text-white">{targetTheme.name}</h3>
                          {isNsfwPool && !canViewTarget && <p className="text-xs text-slate-200">抽中后解锁清晰壁纸</p>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => togglePreviewItem(targetTheme)}
                            className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-300/50 bg-slate-950/75 px-3 text-xs font-semibold text-white hover:bg-violet-800 cursor-pointer"
                          >
                            <Eye className="size-3.5" /> 预览
                          </button>
                          {isHost && equippedCosmetics.theme !== targetTheme.id && (
                            <button
                              type="button"
                              onClick={() => handleEquipItem(targetTheme)}
                              className="min-h-9 rounded-lg bg-violet-700 px-3 text-xs font-semibold text-white hover:bg-violet-600 cursor-pointer"
                            >
                              装备
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-end gap-3">
                    {pool.itemIds.length > 1 && (!isNsfwPool || ageConfirmed) && <label className="flex flex-1 flex-col gap-1">
                      目标壁纸
                      <select
                        value={targetId}
                        disabled={Boolean(shopActionLoading)}
                        onChange={(event) => setThemeSelections({ ...themeSelections, [selectionKey]: event.target.value })}
                        className="min-h-9 rounded-lg border border-slate-600 bg-slate-950 px-2"
                      >
                        {catalog.filter((item) => pool.itemIds.includes(item.id)).map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </label>}
                    {!isHost && (pool.drawCounts ?? [1]).map((count) => (
                      <button
                        key={count}
                        type="button"
                        disabled={!lowerCurrent || !targetId || (isNsfwPool && !ageConfirmed)
                          || Boolean(shopActionLoading) || shopData.profile.points < pool.cost * count}
                        onClick={() => handleDrawTheme(count)}
                        className="min-h-9 rounded-lg bg-violet-700 px-4 font-semibold text-white hover:bg-violet-600 disabled:opacity-50 cursor-pointer"
                      >
                        {shopActionLoading === `theme-draw-${count}` ? '抽取中…' : `${count === 1 ? '单抽' : '十连'} · ${pool.cost * count} 积分`}
                      </button>
                    ))}
                  </div>
                  {!isHost && <>
                  <p>
                    {poolProfile.guaranteed ? '大保底 · 下次出壁纸必为目标' : '小保底 · 出壁纸时有 50% 概率为目标'}
                    {' · '}保底进度 {poolProfile.misses}/{pool.hardPity} · 下抽出壁纸概率 {poolProfile.nextDropPercent}%
                  </p>
                  <p>
                    {lastHit
                      ? `上次出壁纸：第 ${lastHit.pity} 抽获得「${themeName(lastHit.itemId)}」（${lastHit.guaranteed ? '大保底' : '小保底'}阶段）`
                      : '暂无可查的出壁纸记录'}
                  </p>
                  <p>兑换券 {vouchers} 张（暂不可使用）</p>
                  <p className="text-xs leading-relaxed text-slate-400">
                    第 {pool.softPity} 抽起逐抽提升出壁纸概率，第 {pool.hardPity} 抽必出壁纸。
                    {shopFilter !== 'theme'
                      ? `小保底有 50% 概率随机抽到一款常驻池壁纸。歪卡后，下次出壁纸必为目标，从零开始最多 ${pool.hardPity * 2} 抽获得目标。切换目标保留保底进度。`
                      : '抽到其他壁纸后，下次出壁纸必为目标。切换目标保留保底进度。'}
                  </p>
                  <details className="text-xs text-slate-300">
                    <summary className="cursor-pointer font-semibold">抽卡记录（{history.length} 次操作）</summary>
                    <ol className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                      {history.slice().reverse().map((batch, index) => (
                        <li key={history.length - index} className="rounded-lg bg-slate-950/60 p-2">
                          <p>{formatTime(batch.time)} · {batch.count === 1 ? '单抽' : '十连'} · 目标「{themeName(batch.targetId)}」</p>
                          {batch.hits.length ? batch.hits.map((hit) => (
                            <p key={hit.draw}>
                              本轮第 {hit.draw} 抽获得「{themeName(hit.itemId)}」 · {hit.guaranteed ? '大保底' : '小保底'}阶段累计 {hit.pity} 抽
                              {hit.duplicate && ' · 兑换券 +1'}
                            </p>
                          )) : <p>未抽到壁纸</p>}
                          <p>抽后为{batch.guaranteed ? '大保底' : '小保底'} · 保底进度 {batch.misses}/{pool.hardPity}</p>
                        </li>
                      ))}
                    </ol>
                  </details>
                  </>}
                </section>
              )}
              {shopFeedback.text && (
                <p role="status" className={shopFeedback.type === 'error' ? 'text-sm text-rose-300' : 'text-sm text-emerald-300'}>
                  {shopFeedback.text}
                </p>
              )}
              {shopLoading ? (
                <p className="py-8 text-center text-sm text-slate-400">正在加载装扮…</p>
              ) : !shopData ? (
                <button type="button" onClick={fetchShop} className="text-sm text-cyan-300 underline cursor-pointer">
                  重新加载商城
                </button>
              ) : isNsfwPool && !pool?.itemIds.length ? (
                <p className="rounded-xl border border-dashed border-slate-700 py-10 text-center text-sm text-slate-400">
                  此卡池暂无上架壁纸
                </p>
              ) : isNsfwPool && !ageConfirmed ? null : shopItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-700 py-10 text-center text-sm text-slate-400">
                  {isWallpaperPool ? '尚未获得此卡池的壁纸' : '暂无可用装扮'}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {shopItems.map((item) => {
                    const equipped = equippedCosmetics[item.type] === item.id;
                    const owned = isHost || unlockedCosmetics?.includes(item.id);
                    return (
                      <article key={item.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950/70">
                        {item.type === 'theme' ? (
                          <WallpaperCover itemId={item.id} className="aspect-[16/7]" owned={owned} />
                        ) : (
                          <div className="df-theme-cover flex aspect-[16/7] items-center justify-center" aria-hidden="true">
                            {item.type === 'card' ? (
                              <div data-card-category="broadcast" className={`df-card-base df-card-skin-${item.id} flex h-16 w-24 flex-col justify-between rounded-xl border border-cyan-500/40 bg-slate-900 p-2 text-xs font-semibold text-slate-100`}>
                                <span>宇宙广播</span>
                                <span className="text-[10px] text-cyan-200">广播牌</span>
                              </div>
                            ) : (
                              <div className={`relative w-32 rounded-xl bg-slate-900 p-2.5 text-xs text-slate-100 ${getProfileSkinClass(item.id)}`}>
                                {item.id === 'profile_orbit' && <ProfileMeteors />}
                                <div className="flex items-center gap-1.5 font-bold">
                                  <span className="size-2 rounded-full bg-emerald-400" /> 星海旅人
                                </div>
                                <div className="mt-1 text-[10px] text-cyan-200">4 能量 · 5 张牌</div>
                              </div>
                            )}
                          </div>
                        )}
                        <div className="flex flex-1 flex-col gap-2 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-bold text-slate-100">{item.name}</h3>
                            <span className="shrink-0 text-xs text-violet-200">
                              {equipped ? '使用中' : owned ? '已拥有' : item.limited ? '限定池' : item.type === 'theme' ? '常驻池' : item.price === 0 ? '免费' : `${item.price} 积分`}
                            </span>
                          </div>
                          {item.description && <p className="flex-1 text-xs leading-relaxed text-slate-400">{item.description}</p>}
                          {item.id === 'theme_qian' && (
                            <div role="group" aria-label="七安竖屏背景" className="flex flex-wrap gap-2">
                              {[1, 2].map((portrait) => (
                                <button
                                  key={portrait}
                                  type="button"
                                  aria-pressed={qianPortrait === portrait}
                                  onClick={() => onQianPortraitChange(portrait)}
                                  className="min-h-9 cursor-pointer rounded-lg border border-slate-700 px-3 text-xs text-slate-300 aria-pressed:border-violet-400 aria-pressed:text-violet-100"
                                >
                                  竖屏图 {portrait}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex gap-2 pt-1">
                            {item.type === 'theme' && <button
                              type="button"
                              onClick={() => togglePreviewItem(item)}
                              className="flex min-h-9 items-center gap-1.5 rounded-lg border border-violet-400/35 px-3 text-xs font-semibold text-violet-100 hover:bg-violet-500/15 cursor-pointer"
                            >
                              <Eye className="size-3.5" /> 预览
                            </button>}
                            {!equipped && (owned || item.type !== 'theme') && (
                              <button
                                type="button"
                                disabled={Boolean(shopActionLoading)}
                                onClick={() => owned ? handleEquipItem(item) : handleBuyItem(item)}
                                className="flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-700 px-3 text-xs font-semibold text-white hover:bg-violet-600 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="size-3.5" />
                                {shopActionLoading === item.id ? '处理中…' : owned ? '装备' : item.price === 0 ? '免费领取并装备' : '购买并装备'}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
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
