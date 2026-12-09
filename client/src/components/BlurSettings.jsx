import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const BLUR_STORAGE_KEY = 'dark_forest_background_blur';
const MAX_BLUR = 24;

export const BLUR_AREAS = [
  { id: 'map', label: '星图', defaultBlur: 0, shatteredBlur: 0 },
  { id: 'hand', label: '手牌区', defaultBlur: 12, shatteredBlur: 4 },
  { id: 'seat', label: '玩家名片区', defaultBlur: 12, shatteredBlur: 4 },
  { id: 'chat', label: '公屏频道', defaultBlur: 12, shatteredBlur: 4 },
  { id: 'stage', label: '画板与提示区', defaultBlur: 12, shatteredBlur: 4 },
];

export function loadBlurSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(BLUR_STORAGE_KEY));
    return Object.fromEntries(
      BLUR_AREAS.flatMap(({ id }) => {
        const value = saved?.[id];
        return Number.isInteger(value) && value >= 0 && value <= MAX_BLUR ? [[id, value]] : [];
      })
    );
  } catch {
    return {};
  }
}

export function saveBlurSettings(settings) {
  try {
    localStorage.setItem(BLUR_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 当前页面仍可使用设置。
  }
}

export default function BlurSettings({ values, onChange, onReset, onClose, party = false }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="blur-settings-title"
      className="df-themed-panel m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-xl backdrop:bg-slate-950/20"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="blur-settings-title" className="text-base font-semibold">背景模糊度</h2>
        <form method="dialog">
          <button type="submit" aria-label="关闭设置" className="rounded-lg p-2 hover:bg-slate-800 cursor-pointer">
            <X className="size-4" />
          </button>
        </form>
      </div>
      <div className="space-y-3">
        {BLUR_AREAS.filter(({ id }) => party ? ['stage', 'seat', 'chat'].includes(id) : id !== 'stage')
          .map(({ id, label }) => (
          <label key={id} className="block text-sm">
            <span className="flex items-center justify-between">
              {party && id === 'seat' ? '大厅与玩家区' : party && id === 'chat' ? '猜词发言区' : label}
              <span aria-hidden="true" className="tabular-nums text-slate-300">{values[id]} px</span>
            </span>
            <input
              type="range"
              min={0}
              max={MAX_BLUR}
              value={values[id]}
              aria-valuetext={`${values[id]} 像素`}
              onChange={(event) => onChange(id, Number(event.target.value))}
              className="mt-1 h-7 w-full cursor-pointer accent-violet-400"
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        onClick={onReset}
        className="mt-3 rounded-lg border border-slate-700 px-3 py-2 text-xs hover:bg-slate-800 cursor-pointer"
      >
        恢复主题默认
      </button>
    </dialog>
  );
}
