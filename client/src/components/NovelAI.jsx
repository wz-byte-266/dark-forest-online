import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ImagePlus, Sparkles, X } from 'lucide-react';
import { socket } from '../socket';
import { defaults, formats, imageChunkSize, maxScale, samplers, validateSettings } from '../data/novelAI';
import './NovelAI.css';

async function request(action, params = {}) {
  if (!socket.connected) throw new Error('连接中断，请稍后重试');
  let result;
  try {
    // The server times each generation separately. Queue time has no fixed limit.
    const channel = action === 'generate' ? socket : socket.timeout(15000);
    result = await channel.emitWithAck('novelai', { action, ...params });
  } catch {
    throw new Error('未收到回复，请重新打开查看状态');
  }
  if (result.error) throw new Error(result.error);
  return result;
}

async function saveOriginal({ id, proof, square, png }, orientation) {
  const size = png.byteLength;
  for (let offset = 0; offset < size; offset += imageChunkSize) {
    const chunk = png.slice(offset, offset + imageChunkSize);
    const result = await request('save', { id, proof, square, orientation, chunk, offset, size });
    if (result.orientation) return result;
  }
  throw new Error('图片传输未完成，请重新保存');
}

export function NovelSettings({ onChange }) {
  const [config, setConfig] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    request('status').then(setConfig).catch(e => setFeedback(e.message));
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const clear = event.nativeEvent.submitter?.name === 'clear';
    if (clear && !window.confirm('清除本房间的 NovelAI 密钥？')) return;
    setBusy(true);
    setFeedback('');
    try {
      const result = await request('configure', {
        limit: form.elements.limit.valueAsNumber, key: form.elements.token.value.trim(), clear,
        roomLimit: form.elements.roomLimit.value === '' ? null : form.elements.roomLimit.valueAsNumber,
      });
      form.elements.token.value = '';
      setConfig(result);
      onChange?.(result);
      setFeedback(clear ? '密钥已清除' : '设置已保存');
    } catch (e) {
      setFeedback(e.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="nai-settings" onSubmit={submit}>
    <strong>NovelAI 4.5 Full · 主持人控制台</strong>
    {config && <>
      <label>API 密钥 · {config.configured ? '已配置，留空保留' : '未配置'}
        <input name="token" type="password" autoComplete="new-password" maxLength={2048} placeholder="粘贴 NovelAI API Key" />
      </label>
      <label>每人每日上限 · 0 暂停生成
        <input type="number" required name="limit" min="0" max="9999" defaultValue={config.limit} />
      </label>
      <label>全房间每日上限 · 留空不限，0 暂停
        <input type="number" name="roomLimit" min="0" max="999999" placeholder="不限"
          defaultValue={config.roomLimit ?? ''} />
      </label>
      <div className="nai-row">
        <button disabled={busy}>保存设置</button>
        {config.configured && <button name="clear" disabled={busy}>清除密钥</button>}
      </div>
    </>}
    <span role="status">{feedback}</span>
  </form>;
}

const directions = [['portrait', '竖屏'], ['landscape', '横屏']];

const initialSettings = { ...defaults, seed: '' };

const wishTemplate = '我想要一幅【橘猫坐在窗台上看雨，窗外是夜晚的霓虹街道，温暖的水彩画风】的图。请帮我写一套适合 NovelAI V4.5 Full 的完整正面提示词和负面提示词。请分成两段，每段用英文标签，标签之间用英文逗号隔开。只给提示词，不用画图或解释。';

function QueueLabel({ queue }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!queue?.waitMs) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [queue]);
  if (!queue) return '提交中…';
  const { ahead, waitMs, until, limited } = queue;
  if (waitMs) {
    const seconds = Math.max(0, Math.ceil((until - now) / 1000));
    return <>{limited ? '限流暂停' : '冷却中'} · {seconds} 秒{ahead > 0 && ` · 前方还有 ${ahead} 人`}</>;
  }
  return ahead === 0 ? '正在生成…' : `排队中 · 前方还有 ${ahead} 人`;
}

function BeginnerGuide() {
  const template = useRef(null);
  const [feedback, setFeedback] = useState('');

  async function copyTemplate() {
    try {
      await navigator.clipboard.writeText(wishTemplate);
      setFeedback('已复制，去聊天框里改成你的愿望吧。');
    } catch {
      // Clipboard access is often unavailable on local HTTP connections.
      if (!template.current) return;
      const range = document.createRange();
      range.selectNodeContents(template.current);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      setFeedback('请手动复制选中的模板。');
    }
  }

  return <details className="nai-guide">
    <summary>零基础教程 · 第一次生图怎么写提示词？</summary>
    <ol>
      <li>
        <strong>打开豆包或 DeepSeek，先用中文许个愿。</strong>
        <p>复制这段话，把【】里的示例换成你想画的内容，再发给它。想试试雨夜橘猫？直接发送就好。</p>
        <blockquote ref={template}>{wishTemplate}</blockquote>
        <div className="nai-row">
          <button type="button" onClick={copyTemplate}><Copy size={14} />复制提问模板</button>
          <small role="status">{feedback}</small>
        </div>
      </li>
      <li>
        <strong>回到这里，把两段英文分别粘贴到下方。</strong>
        <p>「正面提示词」写想看到的内容，比如 orange cat, rain, watercolor。</p>
        <p>「负面提示词」写想避开的内容，比如 blurry, text, watermark。也可以留空。</p>
      </li>
      <li>
        <strong>选好尺寸，点击「生成图片」。</strong>
        <p>第一次用默认设置就好。做手机壁纸选竖屏，电脑壁纸选横屏。方图可以下载和保存，不能设为壁纸。成功生成一张扣 1 积分。</p>
      </li>
      <li>
        <strong>喜欢就先下载原图。</strong>
        <p>刷新或关闭网页会清空「本次生成」。想在游戏室里用，点「保存到站内」，再到「我的图片」设置壁纸。每人只能保存一张，覆盖前记得下载旧图。</p>
      </li>
    </ol>
  </details>;
}

function AdvancedSettings({ value, onChange, disabled }) {
  const update = patch => onChange({ ...value, ...patch });
  return <details>
    <summary>高级设置</summary>
    <fieldset className="nai-advanced" disabled={disabled}>
      <label>采样步数（Steps）<output>{value.steps}</output>
        <input type="range" min="1" max="28" value={value.steps}
          onChange={e => update({ steps: e.target.valueAsNumber })} />
      </label>
      <label>引导强度（CFG）<output>{value.scale.toFixed(1)}</output>
        <input type="range" min="1" max={maxScale} step="0.1" value={value.scale}
          onChange={e => update({ scale: e.target.valueAsNumber })} />
      </label>
      <label>种子（Seed）
        <input type="text" inputMode="numeric" placeholder="留空随机" value={value.seed}
          onChange={e => update({ seed: e.target.value.trim() })} />
      </label>
      <label>采样器
        <select value={value.sampler} onChange={e => update({ sampler: e.target.value })}>
          {Object.entries(samplers).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => onChange(initialSettings)}>恢复默认值</button>
    </fieldset>
  </details>;
}

function useImage(png) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!png) return;
    const src = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
    setImage({ png, src });
    return () => URL.revokeObjectURL(src);
  }, [png]);
  return image?.png === png ? image?.src : '';
}

function Thumbnail({ item, number, active, onSelect }) {
  const url = useImage(item.png);
  const ref = useRef(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);
  return <button ref={ref} aria-pressed={active} aria-label={`查看第 ${number} 张`} onClick={onSelect}>
    {url && <img loading="lazy" src={url} alt="" />}
    <span>{number}</span>
  </button>;
}

export default function NovelAI({ open, onClose, host, previewing, connected }) {
  const [status, setStatus] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [negative, setNegative] = useState('');
  const [orientation, setOrientation] = useState('portrait');
  const [advanced, setAdvanced] = useState(initialSettings);
  const settings = { ...advanced, seed: advanced.seed === '' ? undefined
    : /^\d+$/.test(advanced.seed) ? Number(advanced.seed) : NaN };
  const invalid = validateSettings(settings);
  const [history, setHistory] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const selected = history[selectedIndex];
  const [saved, setSaved] = useState(null);
  const [gallery, setGallery] = useState(false);
  const [busy, setBusy] = useState('');
  const [queue, setQueue] = useState(null);
  useEffect(() => {
    const update = value => setQueue({ ...value, until: Date.now() + value.waitMs });
    socket.on('novelai_queue', update);
    return () => socket.off('novelai_queue', update);
  }, []);
  const [message, setMessage] = useState('');
  const selectedUrl = useImage(selected?.png);
  const savedUrl = useImage(saved?.png);
  const imageUrl = gallery ? savedUrl : selectedUrl;
  const [screen, setScreen] = useState('');
  useEffect(() => {
    const query = window.matchMedia('(orientation: portrait)');
    const update = () => setScreen(query.matches ? 'portrait' : 'landscape');
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    request('load').then(value => {
      if (!cancelled && value.png) setSaved(value);
    }).catch(e => setMessage(e.message));
    return () => { cancelled = true; };
  }, [connected]);

  useEffect(() => {
    if (!open || !connected) return;
    let cancelled = false;
    let timer;
    async function refresh() {
      try {
        const value = await request('status');
        if (cancelled) return;
        setStatus(value);
        timer = setTimeout(refresh, Math.min(value.refreshInMs + 100, 30000));
      } catch (e) {
        if (!cancelled) setMessage(e.message);
      }
    }
    refresh();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, connected, busy]);

  async function run(action, params) {
    setQueue(null);
    setBusy(action);
    setMessage('');
    try {
      const result = action === 'save'
        ? await saveOriginal(selected, params.orientation)
        : await request(action, params);
      if (action === 'generate') {
        const { png, id, seed, square, proof, ...balance } = result;
        setHistory(items => [{ png, id, seed, square, proof }, ...items]);
        setSelectedIndex(0);
        setStatus(balance);
        setGallery(false);
      } else {
        setSaved({ png: action === 'save' ? selected.png : saved.png, ...result });
        setGallery(true);
        setMessage(action === 'save' ? '已保存到站内' : '壁纸设置已更新');
      }
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  }

  const remaining = status && Math.max(0, status.limit - status.used);
  const roomRemaining = status?.roomLimit == null ? null : Math.max(0, status.roomLimit - status.roomUsed);
  const reason = !connected ? '正在重连' : !status ? '读取中…' : !status.configured ? '等待主持人配置密钥'
    : !status.limit || status.roomLimit === 0 ? '主持人已暂停生图'
    : roomRemaining === 0 ? '本房间今日次数已用完'
    : !remaining ? '今日次数已用完' : !status.points ? '积分不足，请先签到' : '';
  return <>
    {savedUrl && !saved.square && saved.orientation === screen && !previewing &&
      <img className="nai-background" src={savedUrl} alt="" />}
    {open && <div className="nai-overlay">
      <section className="nai-modal" role="dialog" aria-modal="true" aria-label="NovelAI 文生图">
        <header className="nai-row">
          <Sparkles size={19} /><h2>文生图</h2><span>NovelAI 4.5 Full</span>
          <button aria-label="关闭" onClick={onClose}><X size={18} /></button>
        </header>
        <BeginnerGuide />
        <div className="nai-columns">
          <div className="nai-tools">
            <p>余额 {status?.points ?? '—'} 积分　今日剩余 {remaining ?? '—'} / {status?.limit ?? '—'} 次</p>
            {status && <small>全房间今日{roomRemaining == null ? `已生成 ${status.roomUsed} 张 · 不限总量`
              : `剩余 ${roomRemaining} / ${status.roomLimit} 张`}</small>}
            <small>北京时间 00:00 刷新 · 成功生成后扣费并冷却 5 秒</small>
            <label>正面提示词
              <textarea rows={5} value={prompt} maxLength={2000} onChange={e => setPrompt(e.target.value)}
                placeholder="例如 starry sky, moonlit lake, watercolor" />
            </label>
            <label>负面提示词（可选）
              <textarea rows={2} value={negative} maxLength={2000} onChange={e => setNegative(e.target.value)} placeholder="例如 blurry, text" />
            </label>
            <div className="nai-row nai-formats">
              {[...directions, ['square', '方形']].map(([id, name]) => <button key={id} aria-pressed={orientation === id}
                onClick={() => setOrientation(id)}>{name}<small>{formats[id].join('×')}</small></button>)}
            </div>
            {orientation === 'square' && <small>方图可下载和保存，不能设为壁纸。</small>}
            <AdvancedSettings value={advanced} onChange={setAdvanced} disabled={!!busy} />
            {invalid && <small role="alert">{invalid}</small>}
            <button className="nai-primary" aria-live="polite" disabled={!!busy || !!reason || !!invalid || !prompt.trim()}
              onClick={() => run('generate', { prompt, negative, orientation, ...settings })}>
              {busy !== 'generate' ? reason || '生成图片 · 1 积分' : <QueueLabel queue={queue} />}
            </button>
            {busy === 'generate' && (queue?.ahead > 0 || queue?.waitMs > 0) &&
              <small>关闭窗口可继续排队，断线后自动退出队列。</small>}
            {host && <details><summary>主持人控制台</summary><NovelSettings onChange={setStatus} /></details>}
          </div>
          <div className="nai-tools">
            <div className="nai-row">
              <button aria-pressed={!gallery} onClick={() => setGallery(false)}>本次生成 · {history.length}</button>
              <button aria-pressed={gallery} onClick={() => setGallery(true)}>我的图片</button>
            </div>
            <div className="nai-frame">
              {imageUrl ? <img src={imageUrl} alt={gallery ? '已保存图片' : '生成结果'} />
                : <><ImagePlus size={36} />{gallery ? '还没有保存图片' : '生成的图片将在这里预览'}</>}
            </div>
            {!gallery && history.length > 1 && <div className="nai-history" role="group" aria-label="本次生图历史">
              {history.map((item, index) => <Thumbnail key={item.id} item={item}
                number={history.length - index} active={selectedIndex === index}
                onSelect={() => { setSelectedIndex(index); setMessage(''); }} />)}
            </div>}
            {!gallery && selected && <div className="nai-seed">
              <small>第 {history.length - selectedIndex} 张 · 种子 {selected.seed}</small>
              <button disabled={!!busy || advanced.seed === String(selected.seed)}
                onClick={() => setAdvanced({ ...advanced, seed: String(selected.seed) })}>
                {advanced.seed === String(selected.seed) ? '已固定种子' : '复用种子'}
              </button>
            </div>}
            {imageUrl && <div className="nai-row">
              <a download={gallery ? 'NovelAI.png' : `NovelAI-${history.length - selectedIndex}-${selected.seed}.png`} href={imageUrl}><Download size={15} /> 下载原图</a>
              {!gallery && <button disabled={!!busy} onClick={() => {
                const warning = selected.square && saved?.orientation !== 'off'
                  ? '方图会覆盖站内图片并停用当前自定义壁纸。确认覆盖？'
                  : '确认覆盖站内已保存的图片？';
                if (!saved || window.confirm(warning)) {
                  run('save', { orientation: selected.square ? 'off' : saved?.orientation ?? 'off' });
                }
              }}>{busy === 'save' ? '保存中…' : saved ? '覆盖保存' : '保存到站内'}</button>}
            </div>}
            {gallery && saved && !saved.square && <div className="nai-row">
              {[...directions, ['off', '停用']].map(([id, name]) => <button key={id} disabled={!!busy}
                aria-pressed={saved.orientation === id} onClick={() => run('equip', { orientation: id })}>
                {id === 'off' ? name : name + '壁纸'}</button>)}
            </div>}
            <small>{gallery && saved?.square ? '方形图片仅可下载，不能设为壁纸。' :
              gallery ? '仅替换所选方向的背景，另一方向沿用商店装扮。' :
              '本次记录仅保留在当前页面，刷新或关闭网页后清空。站内可保存一张，原图可逐张下载。'}</small>
          </div>
        </div>
        {message && <p role="status">{message}</p>}
      </section>
    </div>}
  </>;
}
