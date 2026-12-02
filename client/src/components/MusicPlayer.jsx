import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Music,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ListMusic,
  Search,
  Plus,
  Trash2,
  X,
  Repeat,
  Repeat1,
  Shuffle,
  ArrowUp,
  ArrowDown,
  Link2,
  Loader2,
  Check,
  Disc3,
} from 'lucide-react';

const METING_APIS = [
  'https://meting.imlam.com/api',
  'https://api.qijieya.cn/meting/',
  'https://api.i-meto.com/meting/api',
  'https://api.injahow.cn/meting/',
  'https://api.amarea.cn/meting/',
  'https://api.moeyao.cn/meting/',
];

const MODE_LIST = [
  { key: 'all', label: '列表循环', Icon: Repeat },
  { key: 'one', label: '单曲循环', Icon: Repeat1 },
  { key: 'shuffle', label: '随机播放', Icon: Shuffle },
];

const MUTED_STORAGE_KEY = 'dark_forest_music_muted';

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function buildAudioSources(track) {
  if (!track?.songId) return [];
  const id = encodeURIComponent(String(track.songId));
  const list = [
    track.src || '',
    ...METING_APIS.map((api) => `${api}${api.includes('?') ? '&' : '?'}server=netease&type=url&id=${id}&redirect=1`),
    `https://music.163.com/song/media/outer/url?id=${id}.mp3`,
  ].filter(Boolean);
  return [...new Set(list)];
}

function looksLikeNeteaseLinkOrId(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/^\d{4,}$/.test(s)) return true;
  return /music\.163\.com|y\.music\.163\.com|163cn\.tv/i.test(s);
}

export default function MusicPlayer({ music, selfId, isHost, onEmit, onToast }) {
  const queue = music?.queue || [];
  const currentIndex = typeof music?.currentIndex === 'number' ? music.currentIndex : 0;
  const currentTrack = queue[currentIndex] || null;
  const isPlaying = Boolean(music?.isPlaying && currentTrack);
  const mode = music?.mode || 'all';

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('queue'); // 'queue' | 'search'
  const [isMuted, setIsMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [sourceIndex, setSourceIndex] = useState(0);
  const [localTime, setLocalTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);

  // 搜索状态
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchPage, setSearchPage] = useState(1);
  const [searchMessage, setSearchMessage] = useState('');

  const audioRef = useRef(null);
  const lastTrackIdRef = useRef(null);
  const pendingSeekRef = useRef(null);

  // 悬浮球位置与拖拽状态
  const BALL_SIZE = 54;
  const [pos, setPos] = useState(() => {
    if (typeof window === 'undefined') return { x: 16, y: 80 };
    return {
      x: 14,
      y: Math.max(60, Math.min(window.innerHeight - 190, 68)),
    };
  });
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const onPointerMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      if (!d.moved && Math.hypot(dx, dy) > 5) {
        d.moved = true;
      }
      if (d.moved) {
        const maxX = Math.max(8, window.innerWidth - BALL_SIZE - 8);
        const maxY = Math.max(8, window.innerHeight - BALL_SIZE - 8);
        setPos({
          x: Math.min(maxX, Math.max(8, d.origX + dx)),
          y: Math.min(maxY, Math.max(8, d.origY + dy)),
        });
      }
    };

    const onPointerUp = () => {
      if (dragRef.current?.moved) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 50);
      }
      dragRef.current = null;
    };

    const onResize = () => {
      setPos((prev) => {
        const maxX = Math.max(8, window.innerWidth - BALL_SIZE - 8);
        const maxY = Math.max(8, window.innerHeight - BALL_SIZE - 8);
        return {
          x: Math.min(maxX, Math.max(8, prev.x)),
          y: Math.min(maxY, Math.max(8, prev.y)),
        };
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

  const sources = useMemo(() => buildAudioSources(currentTrack), [currentTrack]);
  const activeSrc = sources[sourceIndex] || '';

  const queueSongIds = useMemo(() => new Set(queue.map((t) => String(t.songId))), [queue]);

  const computeExpectedPosition = () => {
    if (!music) return 0;
    const base = Number(music.position) || 0;
    if (!music.isPlaying) return base;
    const elapsed = Math.max(0, (Date.now() - (music.updatedAt || Date.now())) / 1000);
    return base + elapsed;
  };

  // 持久化静音状态（音量固定为 1，与设备音量同步）
  useEffect(() => {
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, isMuted ? '1' : '0');
    } catch {
      // ignore
    }
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.volume = 1;
    }
  }, [isMuted]);

  // 切歌时重置音源索引
  useEffect(() => {
    const newId = currentTrack?.id || null;
    if (newId !== lastTrackIdRef.current) {
      lastTrackIdRef.current = newId;
      setSourceIndex(0);
      setLocalTime(0);
      setLocalDuration(Number(currentTrack?.duration) || 0);
      pendingSeekRef.current = computeExpectedPosition();
    }
  }, [currentTrack?.id]);

  // 同步播放状态与进度
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.muted = isMuted;
    audio.volume = 1;

    if (!currentTrack || !activeSrc) {
      audio.pause();
      return;
    }

    const expected = computeExpectedPosition();
    if (audio.readyState >= 1) {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const target = dur > 0 ? Math.min(expected, Math.max(0, dur - 0.5)) : expected;
      if (Math.abs((audio.currentTime || 0) - target) > 2.5) {
        try {
          audio.currentTime = target;
        } catch {
          // ignore seek error before metadata
        }
      }
    } else {
      pendingSeekRef.current = expected;
    }

    if (isPlaying) {
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => setAutoplayBlocked(false)).catch((err) => {
          if (err?.name === 'NotAllowedError') {
            setAutoplayBlocked(true);
          }
        });
      }
    } else {
      audio.pause();
      setAutoplayBlocked(false);
    }
  }, [currentTrack?.id, activeSrc, isPlaying, music?.updatedAt, music?.position]);

  // 若浏览器拦截了首次自动播放，在用户下次任意点击页面时静默恢复播放
  useEffect(() => {
    if (!autoplayBlocked || !isPlaying) return;
    const resume = () => {
      const audio = audioRef.current;
      if (!audio) return;
      audio
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    return () => window.removeEventListener('pointerdown', resume);
  }, [autoplayBlocked, isPlaying]);

  // 定时刷新本地进度条显示
  useEffect(() => {
    const timer = setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;
      if (Number.isFinite(audio.currentTime)) {
        setLocalTime(audio.currentTime);
      }
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setLocalDuration(audio.duration);
      }
    }, 500);
    return () => clearInterval(timer);
  }, []);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && isPlaying && audioRef.current) {
      audioRef.current
        .play()
        .then(() => setAutoplayBlocked(false))
        .catch(() => {});
    }
  };

  const handleUnlockAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = isMuted;
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => onToast?.('浏览器阻止了自动播放，请再次点击播放'));
  };

  const handleAudioLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setLocalDuration(audio.duration);
    }
    if (pendingSeekRef.current != null) {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const target = dur > 0 ? Math.min(pendingSeekRef.current, Math.max(0, dur - 0.5)) : pendingSeekRef.current;
      try {
        audio.currentTime = target;
      } catch {
        // ignore
      }
      pendingSeekRef.current = null;
    }
    if (isPlaying) {
      audio.play().then(() => setAutoplayBlocked(false)).catch(() => {});
    }
  };

  const handleAudioError = () => {
    if (!currentTrack) return;
    if (sourceIndex + 1 < sources.length) {
      setSourceIndex((prev) => prev + 1);
    } else if (isPlaying) {
      onToast?.(`「${currentTrack.title}」当前音源均无法播放，可由房主切歌`);
    }
  };

  const handleAudioEnded = () => {
    if (!currentTrack || !isPlaying) return;
    onEmit('music_track_ended', { trackId: currentTrack.id });
  };

  const runSearch = async (page = 1) => {
    const q = query.trim();
    if (!q) {
      setSearchMessage('请输入歌名、歌手或网易云歌曲链接');
      return;
    }
    setSearching(true);
    setSearchMessage('');
    try {
      if (looksLikeNeteaseLinkOrId(q)) {
        const resp = await fetch(`/api/music/resolve?input=${encodeURIComponent(q)}`);
        const data = await resp.json();
        if (!resp.ok || !data?.ok || !data?.song) {
          setSearchMessage(data?.error || '未能解析该网易云链接');
          setSearchResults([]);
        } else {
          setSearchResults([data.song]);
          setSearchPage(1);
        }
      } else {
        const resp = await fetch(
          `/api/music/search?q=${encodeURIComponent(q)}&page=${page}&limit=10`
        );
        const data = await resp.json();
        if (!resp.ok || !data?.ok) {
          setSearchMessage(data?.error || '搜索失败，请稍后重试');
          setSearchResults([]);
        } else {
          const songs = data.songs || [];
          setSearchResults(songs);
          setSearchPage(page);
          if (songs.length === 0) {
            setSearchMessage('未找到相关网易云歌曲，请换个关键词或直接粘贴歌曲链接');
          }
        }
      }
    } catch {
      setSearchMessage('网络异常，无法连接搜歌服务');
    } finally {
      setSearching(false);
    }
  };

  const handleAddTrack = (song) => {
    if (queueSongIds.has(String(song.songId))) {
      onToast?.('队列中已存在该歌曲，不可重复添加');
      return;
    }
    onEmit('music_add', { track: song }, () => {
      onToast?.(`已点歌：${song.title}`);
    });
  };

  const handleDirectLinkAdd = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchMessage('');
    try {
      const resp = await fetch(`/api/music/resolve?input=${encodeURIComponent(q)}`);
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.song) {
        setSearchMessage(data?.error || '无法识别网易云歌曲链接或 ID');
        return;
      }
      if (queueSongIds.has(String(data.song.songId))) {
        onToast?.('队列中已存在该歌曲，不可重复添加');
        return;
      }
      onEmit('music_add', { track: data.song }, () => {
        onToast?.(`已添加：${data.song.title}`);
        setQuery('');
      });
    } catch {
      setSearchMessage('解析链接失败，请稍后重试');
    } finally {
      setSearching(false);
    }
  };

  const currentModeInfo = MODE_LIST.find((m) => m.key === mode) || MODE_LIST[0];
  const ModeIcon = currentModeInfo.Icon;
  const effectiveDuration = localDuration || Number(currentTrack?.duration) || 0;

  return (
    <>
      <audio
        ref={audioRef}
        src={activeSrc || undefined}
        preload="metadata"
        onLoadedMetadata={handleAudioLoadedMetadata}
        onError={handleAudioError}
        onEnded={handleAudioEnded}
      />

      {/* 可移动圆形悬浮球 */}
      <div
        className="fixed z-40 flex flex-col items-center gap-1 select-none"
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      >
        <div className="relative">
          <button
            type="button"
            onPointerDown={(e) => {
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              dragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                origX: pos.x,
                origY: pos.y,
                moved: false,
              };
            }}
            onClick={() => {
              if (suppressClickRef.current) return;
              setDrawerOpen(true);
            }}
            title={
              currentTrack
                ? `${currentTrack.title} - ${currentTrack.artist}（拖动移动，点击打开播放器）`
                : '公共音乐播放器（拖动移动，点击点歌）'
            }
            style={{ width: `${BALL_SIZE}px`, height: `${BALL_SIZE}px` }}
            className="group relative flex items-center justify-center rounded-full shadow-lg shadow-black/50 backdrop-blur-md touch-none cursor-grab active:cursor-grabbing overflow-hidden bg-slate-900/90"
          >
            {currentTrack?.cover ? (
              <img
                src={currentTrack.cover}
                alt={currentTrack.title}
                draggable={false}
                className={`h-full w-full rounded-full object-cover pointer-events-none ${
                  isPlaying ? 'animate-spin' : ''
                }`}
                style={{ animationDuration: '6s' }}
              />
            ) : currentTrack ? (
              <Disc3
                className={`h-7 w-7 text-cyan-400 pointer-events-none ${
                  isPlaying ? 'animate-spin' : ''
                }`}
                style={{ animationDuration: '4s' }}
              />
            ) : (
              <Music className="h-6 w-6 text-cyan-400 pointer-events-none" />
            )}

            {/* 中心黑胶小孔装饰（有封面时） */}
            {currentTrack?.cover && (
              <span className="pointer-events-none absolute h-3 w-3 rounded-full border border-slate-300/60 bg-slate-950/90" />
            )}
          </button>
        </div>

        {/* 悬浮球下方快捷控制：一键静音 + 房主暂停/继续 */}
        <div className="flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/90 backdrop-blur-md px-1.5 py-0.5 shadow-md">
          <button
            type="button"
            onClick={handleToggleMute}
            title={isMuted ? '点击取消静音' : '一键静音'}
            className={`rounded-full p-1 transition cursor-pointer ${
              isMuted
                ? 'bg-rose-500/25 text-rose-300 hover:bg-rose-500/40'
                : 'text-cyan-300 hover:bg-slate-800'
            }`}
          >
            {isMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
          </button>

          {isHost && (
            <button
              type="button"
              disabled={!currentTrack}
              onClick={() => onEmit('music_toggle_play', { isPlaying: !isPlaying })}
              title={isPlaying ? '暂停播放（房主）' : '继续播放（房主）'}
              className="rounded-full bg-indigo-600/85 p-1 text-white hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
          )}
        </div>
      </div>

      {/* 展开的公共音乐播放器弹窗 */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex flex-col w-full max-w-lg max-h-[85dvh] rounded-2xl border border-slate-700/80 bg-slate-900/95 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 头部 */}
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2">
                <Music className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-bold text-slate-100">公共音乐播放器</span>
                <span className="rounded-md bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[10px] text-rose-300">
                  网易云音源
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  title={isMuted ? '开启声音' : '静音'}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold cursor-pointer ${
                    isMuted
                      ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                      : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'
                  }`}
                >
                  {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{isMuted ? '已静音' : '声音开启'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 正在播放卡片 */}
            <div className="border-b border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-3">
                {currentTrack?.cover ? (
                  <img
                    src={currentTrack.cover}
                    alt={currentTrack.title}
                    className="h-12 w-12 rounded-xl object-cover border border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 border border-slate-700 shrink-0">
                    <Disc3 className={`h-6 w-6 text-cyan-400 ${isPlaying ? 'animate-spin' : ''}`} />
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-slate-100">
                    {currentTrack ? currentTrack.title : '暂无播放歌曲'}
                  </div>
                  <div className="truncate text-xs text-slate-400">
                    {currentTrack
                      ? `${currentTrack.artist}${currentTrack.addedByName ? ` · 点歌: ${currentTrack.addedByName}` : ''}`
                      : '请在下方搜索或粘贴网易云链接添加歌曲'}
                  </div>
                </div>

                {/* 移动端/快捷静音按钮 */}
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer shrink-0 ${
                    isMuted
                      ? 'bg-rose-500/20 border border-rose-500/40 text-rose-200'
                      : 'bg-slate-800 border border-slate-700 text-cyan-200 hover:bg-slate-700'
                  }`}
                >
                  {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{isMuted ? '已静音' : '静音'}</span>
                </button>
              </div>

              {/* 进度条 */}
              <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-400">
                <span className="w-9 text-right tabular-nums">{formatTime(localTime)}</span>
                {isHost ? (
                  <input
                    type="range"
                    min={0}
                    max={effectiveDuration || 100}
                    step={1}
                    value={Math.min(localTime, effectiveDuration || 100)}
                    disabled={!currentTrack || !effectiveDuration}
                    onChange={(e) => {
                      const pos = Number(e.target.value);
                      setLocalTime(pos);
                      onEmit('music_seek', { position: pos });
                    }}
                    className="flex-1 accent-cyan-400 cursor-pointer disabled:opacity-40"
                  />
                ) : (
                  <div className="relative h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all"
                      style={{
                        width: effectiveDuration
                          ? `${Math.min(100, (localTime / effectiveDuration) * 100)}%`
                          : '0%',
                      }}
                    />
                  </div>
                )}
                <span className="w-9 tabular-nums">{formatTime(effectiveDuration)}</span>
              </div>

              {/* 控制栏 */}
              <div className="mt-2.5 flex items-center justify-between">
                {isHost ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={queue.length === 0}
                      onClick={() => onEmit('music_step_track', { dir: -1 })}
                      title="上一首"
                      className="rounded-xl bg-slate-800 p-2 text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!currentTrack}
                      onClick={() => onEmit('music_toggle_play', { isPlaying: !isPlaying })}
                      title={isPlaying ? '暂停' : '播放'}
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-white hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      disabled={queue.length === 0}
                      onClick={() => onEmit('music_step_track', { dir: 1 })}
                      title="下一首"
                      className="rounded-xl bg-slate-800 p-2 text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const idx = MODE_LIST.findIndex((m) => m.key === mode);
                        const next = MODE_LIST[(idx + 1) % MODE_LIST.length];
                        onEmit('music_set_mode', { mode: next.key });
                      }}
                      title={`当前：${currentModeInfo.label}（点击切换）`}
                      className="flex items-center gap-1 rounded-xl bg-slate-800 px-2.5 py-2 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      <ModeIcon className="h-3.5 w-3.5 text-cyan-300" />
                      <span>{currentModeInfo.label}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <ModeIcon className="h-3.5 w-3.5 text-cyan-400" />
                    <span>
                      {isPlaying ? '正在同步播放' : '房主已暂停'} · {currentModeInfo.label}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 标签页切换 */}
            <div className="flex border-b border-slate-800 bg-slate-900">
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`flex-1 py-2.5 text-xs font-bold transition cursor-pointer ${
                  activeTab === 'queue'
                    ? 'border-b-2 border-cyan-400 text-cyan-300 bg-slate-800/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                播放队列 ({queue.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className={`flex-1 py-2.5 text-xs font-bold transition cursor-pointer ${
                  activeTab === 'search'
                    ? 'border-b-2 border-cyan-400 text-cyan-300 bg-slate-800/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                搜索点歌 / 网易云链接
              </button>
            </div>

            {/* 内容区 */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3">
              {activeTab === 'queue' ? (
                <div className="flex flex-col gap-2">
                  {isHost && queue.length > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onEmit('music_clear_queue')}
                        className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> 清空歌单
                      </button>
                    </div>
                  )}

                  {queue.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      队列暂无歌曲，切换到「搜索点歌 / 网易云链接」添加喜欢的歌吧
                    </div>
                  ) : (
                    queue.map((t, idx) => {
                      const isCur = idx === currentIndex;
                      const canDelete = isHost || t.addedById === selfId;
                      return (
                        <div
                          key={t.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                            isCur
                              ? 'border-cyan-500/50 bg-cyan-950/30'
                              : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'
                          }`}
                        >
                          <div
                            onClick={() => isHost && onEmit('music_play_index', { index: idx })}
                            className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                              isHost ? 'cursor-pointer' : ''
                            }`}
                          >
                            <span className="w-5 text-center text-[11px] font-bold text-slate-500 shrink-0">
                              {isCur ? '▶' : idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`truncate font-semibold ${
                                  isCur ? 'text-cyan-300' : 'text-slate-100'
                                }`}
                              >
                                {t.title}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {t.artist} · 点歌: {t.addedByName}
                                {t.duration > 0 ? ` · ${formatTime(t.duration)}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isHost && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    onEmit('music_move_track', { trackId: t.id, direction: -1 })
                                  }
                                  title="上移"
                                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === queue.length - 1}
                                  onClick={() =>
                                    onEmit('music_move_track', { trackId: t.id, direction: 1 })
                                  }
                                  title="下移"
                                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onEmit('music_remove', { trackId: t.id })}
                                title={isHost ? '删除歌曲' : '删除我点的歌'}
                                className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runSearch(1);
                    }}
                    className="flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="输入歌名/歌手，或粘贴 music.163.com 歌曲链接"
                      className="flex-1 min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={searching}
                      className="flex items-center gap-1 rounded-xl bg-cyan-600 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-500 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {searching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                      <span>搜索</span>
                    </button>
                    {looksLikeNeteaseLinkOrId(query) && (
                      <button
                        type="button"
                        disabled={searching}
                        onClick={handleDirectLinkAdd}
                        title="直接解析并添加该网易云链接"
                        className="flex items-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>直链添加</span>
                      </button>
                    )}
                  </form>

                  {searchMessage && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-400">
                      {searchMessage}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {searchResults.map((song) => {
                      const alreadyInQueue = queueSongIds.has(String(song.songId));
                      return (
                        <div
                          key={song.songId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {song.cover ? (
                              <img
                                src={song.cover}
                                alt={song.title}
                                className="h-9 w-9 rounded-lg object-cover border border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 shrink-0">
                                <Music className="h-4 w-4 text-slate-400" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold text-slate-100">
                                {song.title}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                {song.artist}
                                {song.album ? ` · ${song.album}` : ''}
                                {song.duration > 0 ? ` · ${formatTime(song.duration)}` : ''}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={alreadyInQueue}
                            onClick={() => handleAddTrack(song)}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold shrink-0 ${
                              alreadyInQueue
                                ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                                : 'bg-cyan-600 text-white hover:bg-cyan-500 cursor-pointer'
                            }`}
                          >
                            {alreadyInQueue ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>已在队列</span>
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                <span>点歌</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {searchResults.length > 0 && !looksLikeNeteaseLinkOrId(query) && (
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
                      <button
                        type="button"
                        disabled={searching || searchPage <= 1}
                        onClick={() => runSearch(searchPage - 1)}
                        className="rounded-lg bg-slate-800 px-3 py-1 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        上一页
                      </button>
                      <span>第 {searchPage} 页</span>
                      <button
                        type="button"
                        disabled={searching || searchResults.length < 10}
                        onClick={() => runSearch(searchPage + 1)}
                        className="rounded-lg bg-slate-800 px-3 py-1 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        下一页
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
