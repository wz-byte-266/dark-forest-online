import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Bomb, BookPlus, Brush, Coins, Eraser, Flag, MessageCircle, Settings2, ShoppingBag, Sparkles, Undo2 } from 'lucide-react';
import { socket } from '../socket';
import NumberBomb from './NumberBomb';
import AlarmCards from './AlarmCards';
import DeathStairs from './DeathStairs';
import Blackjack from './Blackjack';
import BlackjackTable from './BlackjackTable';
import { ChatForm, Messages, PublicChatForm } from './PartyMessages';
import './PartyGames.css';

const TITLES = {
  draw: '你画我猜', say: '你说我猜', bomb: '数字炸弹', alarm: '警报牌桌', stairs: '死亡阶梯',
  blackjack: '21 点 · 单人桌', blackjackTable: '21 点 · 叫庄桌',
};
const SEAT_LIMITS = { alarm: 4, blackjackTable: 7 };
const PARTY_TEXT_COLOR_KEY = 'dark_forest_party_text_color';
const PALETTE = [
  ['深蓝', '#172033'], ['红', '#dc2626'], ['橙', '#ea580c'],
  ['绿', '#16a34a'], ['蓝', '#2563eb'], ['紫', '#9333ea'],
];
const WIDTH = 1000;
const HEIGHT = 600;

function paintSegment(context, color, from, to) {
  context.globalCompositeOperation = color === 'eraser' ? 'destination-out' : 'source-over';
  context.lineWidth = color === 'eraser' ? 30 : 5;
  context.lineCap = 'round';
  context.strokeStyle = color === 'eraser' ? '#000' : color;
  context.beginPath();
  context.moveTo(from[0] * WIDTH, from[1] * HEIGHT);
  context.lineTo(to[0] * WIDTH + (from[0] === to[0] && from[1] === to[1] ? 0.01 : 0), to[1] * HEIGHT);
  context.stroke();
}

function DrawingBoard({ roundId, canDraw, timerStarted, send }) {
  const canvas = useRef(null);
  const stroke = useRef(null);
  const queued = useRef(null);
  const frame = useRef(null);
  const pending = useRef(new Map());
  const [color, setColor] = useState(PALETTE[0][1]);
  const activeColor = color === 'eraser' && !timerStarted ? PALETTE[0][1] : color;

  useLayoutEffect(() => {
    const surface = canvas.current;
    const boardFrame = surface.parentElement;
    function fitBoard(width, height) {
      const scale = Math.min(width / WIDTH, height / HEIGHT);
      surface.style.width = `${WIDTH * scale}px`;
      surface.style.height = `${HEIGHT * scale}px`;
    }
    fitBoard(boardFrame.clientWidth, boardFrame.clientHeight);
    const observer = new ResizeObserver(([{ contentRect }]) => {
      fitBoard(contentRect.width, contentRect.height);
    });
    observer.observe(boardFrame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!roundId) return;
    const context = canvas.current.getContext('2d');
    function paintBatch({ color, segments }) {
      for (const [from, to] of segments) paintSegment(context, color, from, to);
    }
    function onSegment(data) {
      if (data.roundId !== roundId || pending.current.delete(data.batchId)) return;
      if (data.segments) paintBatch(data);
      else paintSegment(context, data.color, data.from, data.to);
    }
    function onReset(data) {
      if (data.roundId !== roundId) return;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      for (const line of data.strokes) paintBatch(line);
      for (const batch of pending.current.values()) paintBatch(batch);
      if (queued.current) paintBatch(queued.current);
    }
    function clearInput() {
      cancelAnimationFrame(frame.current);
      frame.current = null;
      stroke.current = null;
      queued.current = null;
      pending.current.clear();
    }
    context.clearRect(0, 0, WIDTH, HEIGHT);
    socket.on('party_board_segment', onSegment);
    socket.on('party_board_reset', onReset);
    socket.on('disconnect', clearInput);
    socket.emit('party_board', { roundId });
    return () => {
      socket.off('party_board_segment', onSegment);
      socket.off('party_board_reset', onReset);
      socket.off('disconnect', clearInput);
      clearInput();
    };
  }, [roundId]);

  function position(event) {
    const { left, top, width, height } = canvas.current.getBoundingClientRect();
    const clamp = (number) => Math.min(1, Math.max(0, number));
    return [clamp((event.clientX - left) / width), clamp((event.clientY - top) / height)];
  }

  function flush() {
    cancelAnimationFrame(frame.current);
    frame.current = null;
    const batch = queued.current;
    queued.current = null;
    if (!batch || !socket.connected) return;
    pending.current.set(batch.batchId, batch);
    socket.emit('party_stroke', batch, () => {
      // A successful broadcast already consumed the local preview.
      if (pending.current.delete(batch.batchId) && socket.connected) {
        socket.emit('party_board', { roundId: batch.roundId });
      }
    });
  }

  function extend(event, immediate = false) {
    const line = stroke.current;
    if (!canDraw || !socket.connected || line?.pointer !== event.pointerId) return;
    const to = position(event);
    if (!immediate && line.last[0] === to[0] && line.last[1] === to[1]) return;
    paintSegment(canvas.current.getContext('2d'), line.color, line.last, to);
    queued.current ??= {
      roundId, strokeId: line.id, color: line.color,
      batchId: `${line.id}:${line.nextBatch++}`, segments: [],
    };
    queued.current.segments.push([line.last, to]);
    line.last = to;
    if (immediate || queued.current.segments.length === 64) flush();
    else if (frame.current === null) frame.current = requestAnimationFrame(flush);
  }

  return (
    <>
      <div className="party-board">
        <div className="party-canvas-frame">
          <canvas
            ref={canvas}
            width={WIDTH}
            height={HEIGHT}
            aria-label="实时画板"
            data-drawing={canDraw}
            onPointerDown={(event) => {
              if (!canDraw || !socket.connected || stroke.current || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              stroke.current = {
                pointer: event.pointerId,
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                color: activeColor,
                nextBatch: 0,
                last: position(event),
              };
              extend(event, true);
            }}
            onPointerMove={extend}
            onPointerUp={(event) => {
              extend(event);
              if (stroke.current?.pointer === event.pointerId) flush();
            }}
            onLostPointerCapture={(event) => {
              if (stroke.current?.pointer !== event.pointerId) return;
              flush();
              stroke.current = null;
            }}
          />
        </div>
      </div>
      {canDraw && (
        <div className="party-toolbar" role="group" aria-label="画板工具">
          {PALETTE.map(([name, value]) => (
            <button key={value} className="party-swatch" type="button" style={{ '--swatch': value }}
              title={name} aria-label={name} aria-pressed={activeColor === value} onClick={() => setColor(value)} />
          ))}
          <button type="button" title="橡皮" aria-label="橡皮" aria-pressed={activeColor === 'eraser'} disabled={!timerStarted}
            onClick={() => setColor('eraser')}><Eraser size={17} /></button>
          <button type="button" title="撤回一笔" aria-label="撤回一笔"
            onClick={() => {
              flush();
              send('party_undo', { roundId });
            }}><Undo2 size={17} /></button>
          <button type="button" disabled={!timerStarted} onClick={() => {
            flush();
            stroke.current = null;
            send('party_clear_board', { roundId });
          }}>清空画布</button>
          {timerStarted && <button type="button" onClick={() => {
            flush();
            send('party_finish_draw_round', { roundId });
          }}>结束本轮</button>}
        </div>
      )}
    </>
  );
}

function ApprovalMenu({ approval }) {
  return (
    <details className="party-approval">
      <summary>入房审批{approval.requests.length > 0 && ` (${approval.requests.length})`}</summary>
      <div className="party-glass">
        <button type="button" onClick={approval.toggle}>{approval.enabled ? '关闭审批' : '开启审批'}</button>
        {approval.requests.length === 0 && <p className="party-muted">暂无待审批申请</p>}
        {approval.requests.map(({ id, nickname }) => (
          <div className="party-approval-request" key={id}>
            <strong>{nickname}</strong>
            <button type="button" onClick={() => approval.respond(id, true)}>同意</button>
            <button type="button" onClick={() => approval.respond(id, false)}>拒绝</button>
          </div>
        ))}
      </div>
    </details>
  );
}

function WordBank({ initialMode, initialGroups, send, onClose }) {
  const dialog = useRef(null);
  const [mode, setMode] = useState(Object.hasOwn(initialGroups, initialMode) ? initialMode : 'draw');
  const [groups, setGroups] = useState(initialGroups);
  const [originalName, setOriginalName] = useState(null);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const current = groups[mode].find((group) => group.name === originalName);
  const builtIn = Boolean(current?.builtInWords.length);
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  function edit(group) {
    setOriginalName(group?.name ?? null);
    setName(group?.name ?? '');
    setText(group?.customWords.join('\n') ?? '');
    setConfirmDelete(false);
    setFeedback('');
  }

  function save(remove) {
    if (saving || (!remove && (!name.trim() || !text.trim()))) return;
    setSaving(true);
    setFeedback('');
    send('party_update_word_group', {
      mode, originalName, name, text, remove, previousWords: current?.customWords ?? [],
    }, ({ groups: updated }) => {
      setGroups(updated);
      const nextName = remove ? (builtIn ? originalName : null) : name.trim();
      edit(updated[mode].find((group) => group.name === nextName));
      setFeedback(remove ? '已删除' : '已保存');
      setSaving(false);
    }, (error) => {
      setFeedback(error);
      setSaving(false);
    });
  }

  return (
    <dialog className="party-word-bank" ref={dialog} onClose={onClose} aria-labelledby="party-word-bank-title">
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!confirmDelete) save(false);
      }}>
        <h2 id="party-word-bank-title">题库管理</h2>
        <label>游戏
          <select value={mode} disabled={saving} onChange={(event) => { setMode(event.target.value); edit(); }}>
            {Object.keys(groups).map((id) => <option key={id} value={id}>{TITLES[id]}</option>)}
          </select>
        </label>
        <label>题组
          <select value={originalName ?? ''} disabled={saving}
            onChange={(event) => edit(groups[mode].find((group) => group.name === event.target.value))}>
            <option value="">新建题组</option>
            {groups[mode].map((group) => (
              <option key={group.name} value={group.name}>
                {group.name}（{group.builtInWords.length + group.customWords.length} 题）
              </option>
            ))}
          </select>
        </label>
        <label>题组名称
          <input maxLength={24} value={name} disabled={saving || builtIn}
            onChange={(event) => { setName(event.target.value); setFeedback(''); }} />
        </label>
        {builtIn && (
          <details className="party-muted">
            <summary>内置题目（{current.builtInWords.length} 道，只读）</summary>
            <p>{current.builtInWords.join('、')}</p>
          </details>
        )}
        <label>{builtIn ? '自定义题目（每行一道）' : '题目（每行一道）'}
          <textarea rows={5} maxLength={32_500} value={text} disabled={saving}
            onChange={(event) => { setText(event.target.value); setFeedback(''); }} />
        </label>
        {feedback && <p role="status">{feedback}</p>}
        {confirmDelete && (
          <p role="status">确定{builtIn ? '清空本组自定义题目' : `删除「${originalName}」题组`}？</p>
        )}
        <footer>
          {confirmDelete ? (
            <>
              <button type="button" disabled={saving} onClick={() => setConfirmDelete(false)}>取消删除</button>
              <button type="button" disabled={saving} onClick={() => save(true)}>确认删除</button>
            </>
          ) : (
            <>
              {current?.customWords.length > 0 && (
                <button type="button" disabled={saving} onClick={() => setConfirmDelete(true)}>
                  {builtIn ? '清空自定义题目' : '删除题组'}
                </button>
              )}
              <button type="button" onClick={() => dialog.current.close()}>关闭</button>
              <button type="submit" disabled={saving || !name.trim() || !text.trim()}>保存题组</button>
            </>
          )}
        </footer>
      </form>
    </dialog>
  );
}

function GameSetup({ groups, roundSeconds, send, onClose }) {
  const dialog = useRef(null);
  const [selected, setSelected] = useState([]);
  const [duration, setDuration] = useState(roundSeconds);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog className="party-word-bank" ref={dialog} onClose={onClose} aria-labelledby="party-setup-title">
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!selected.length || starting) return;
        setStarting(true);
        setError('');
        send('party_start', { groups: selected, roundSeconds: Number(duration) }, onClose, (message) => {
          setStarting(false);
          setError(message);
        });
      }}>
        <h2 id="party-setup-title">设置本局游戏</h2>
        <label>每轮倒计时（秒）
          <input type="number" min={1} max={3600} step={1} required value={duration} disabled={starting}
            onChange={(event) => setDuration(event.target.value)} />
        </label>
        <fieldset className="party-group-list" aria-label="题组，可多选">
          {groups.map(({ name, count }) => (
            <label key={name}>
              <input type="checkbox" checked={selected.includes(name)} disabled={starting}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) => checked ? [...current, name] : current.filter((item) => item !== name));
                }} />
              <span>{name}</span>
              <span className="party-muted">{count} 题</span>
            </label>
          ))}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={() => dialog.current.close()}>取消</button>
          <button type="submit" disabled={starting || !selected.length}>开始游戏</button>
        </footer>
      </form>
    </dialog>
  );
}

export default function PartyGames({
  party, self, roomId, connected, select, send, blur, onSettings, onShop, approval,
}) {
  const { mode, round, members = [], counts = {}, balance = 0, canStart, canEnd, endedByHost, remainingWords } = party ?? {};
  const [countdown, setCountdown] = useState(null);
  const [wordBank, setWordBank] = useState(null);
  const [showSetup, setShowSetup] = useState(false);
  const [textColor, setTextColor] = useState(() => {
    try {
      const saved = localStorage.getItem(PARTY_TEXT_COLOR_KEY) ?? localStorage.getItem('dark_forest_stairs_text_color');
      return saved === 'black' ? 'black' : 'white';
    } catch {
      return 'white';
    }
  });
  const roundId = round?.id;
  const roundDeadline = round?.deadline;
  const remainingMs = round?.remainingMs;
  const roundFinished = round?.finished;
  useEffect(() => {
    if (roundDeadline == null || roundFinished) return;
    const expiresAt = performance.now() + remainingMs;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((expiresAt - performance.now()) / 1000));
      setCountdown((current) => current?.roundId === roundId && current.seconds === seconds
        ? current : { roundId, seconds });
    };
    tick();
    const interval = setInterval(tick, 150);
    return () => clearInterval(interval);
  }, [roundId, roundDeadline, remainingMs, roundFinished]);

  const isPresenter = self.id === round?.presenterId;
  const roundInProgress = Boolean(round && !round.finished);
  const timerStarted = roundDeadline != null;
  const seconds = countdown?.roundId === roundId ? countdown?.seconds : Math.ceil(remainingMs / 1000);
  const live = roundInProgress && (!timerStarted || seconds > 0) && connected;
  const canGuess = live && timerStarted && round.guessers.includes(self.id);
  const online = members.filter((member) => member.connected).length;
  const post = (text, done) => send('party_message', { roundId: round.id, text }, done);
  const postPublicMessage = (text, done) => {
    if (canGuess) post(text, done);
    else send('party_word_chat', { mode, text }, done);
  };
  const toggleTextColor = () => {
    const next = textColor === 'black' ? 'white' : 'black';
    setTextColor(next);
    try {
      localStorage.setItem(PARTY_TEXT_COLOR_KEY, next);
    } catch {
      // The current session can still use the selected color.
    }
  };

  return (
    <main className="df-app-bg party-shell" data-party-text={textColor} style={{
      '--party-stage-blur': `${blur.stage}px`,
      '--party-chat-blur': `${blur.chat}px`,
      '--party-seat-blur': `${blur.seat}px`,
    }}>
      <header className="party-header party-glass">
        {mode && <button type="button" onClick={() => select(null)}><ArrowLeft size={16} /> 大厅</button>}
        <div className="party-brand">
          <h1>{TITLES[mode] ?? '精神病院の游戏室'}</h1>
          <p>{roomId} · {self.nickname}{!connected && ' · 正在重连'}</p>
        </div>
        <div className="party-header-actions">
          <button type="button" aria-label="黑色文字" aria-pressed={textColor === 'black'} onClick={toggleTextColor}>
            文字 · {textColor === 'black' ? '黑色' : '白色'}
          </button>
          {approval && <ApprovalMenu approval={approval} />}
          {approval && <button type="button" onClick={() => send('party_get_word_bank', {}, ({ groups }) => setWordBank(groups))}>
            <BookPlus size={15} /> 题库
          </button>}
          <button type="button" onClick={onShop}><ShoppingBag size={16} /> {balance} 积分 · 装扮</button>
          <button type="button" onClick={onSettings} title="毛玻璃设置" aria-label="毛玻璃设置"><Settings2 size={17} /></button>
        </div>
      </header>
      {!mode ? (
        <div className="party-lobby">
          <button className="party-glass" type="button" onClick={() => select('classic')}>
            <Sparkles /><strong>三体 · 黑暗森林</strong><span>星图策略与文明博弈</span>
          </button>
          <button className="party-glass" type="button" onClick={() => select('roulette')}>
            <Coins /><strong>轮盘·命运筹码</strong><span>免费参加 · 前两名赢积分</span>
          </button>
          {Object.entries(TITLES).map(([id, title]) => (
            <button key={id} className="party-glass" type="button" disabled={!connected || (counts[id] ?? 0) >= (SEAT_LIMITS[id] ?? 15)}
              onClick={() => select(id)}>
              {id === 'draw' ? <Brush /> : id === 'say' ? <MessageCircle /> : id.startsWith('blackjack') ? <Coins /> : <Bomb />}
              <strong>{title}</strong>
              <span>{id === 'blackjack' ? '积分下注 · 挑战电脑庄家'
                : id === 'blackjackTable' ? '玩家坐庄 · 倍率积分结算'
                : `${counts[id] ?? 0} / ${id === 'alarm' ? '4 人 · 冠军独拿' : '15 人'}`}</span>
            </button>
          ))}
        </div>
      ) : mode === 'bomb' ? (
        <NumberBomb party={party} self={self} connected={connected} isHost={Boolean(approval)} send={send} />
      ) : mode === 'alarm' ? (
        <AlarmCards party={party} self={self} connected={connected} isHost={Boolean(approval)} send={send} />
      ) : mode === 'stairs' ? (
        <DeathStairs party={party} self={self} connected={connected} isHost={Boolean(approval)} send={send} />
      ) : mode === 'blackjack' ? (
        <Blackjack party={party} connected={connected} isHost={Boolean(approval)} send={send} />
      ) : mode === 'blackjackTable' ? (
        <BlackjackTable party={party} self={self} connected={connected} isHost={Boolean(approval)} send={send} />
      ) : (
        <div className="party-game">
          <section className="party-stage party-glass" aria-label={mode === 'draw' ? '画板区' : '说词者发言区'}>
            <div className="party-stage-heading">
              <h2>{mode === 'draw' ? '画板' : '文字提示'}</h2>
              {round && <span>{round.presenterName} {mode === 'draw' ? '作画' : '出题'}</span>}
              {endedByHost ? <b>主持人已结束本局</b> : round && <b>{round.finished
                ? (remainingWords ? (round.nextRoundAt ? '即将开始下一轮' : '本轮已结束') : '本局题目已抽完')
                : timerStarted ? `${seconds} 秒` : mode === 'draw' ? '等待画手落笔' : '等待说词者发出首条提示'}</b>}
            </div>
            {round && <div className="party-answer">
              {!round.finished && <span>本轮词语 <strong>{round.answerLength}</strong> 个字</span>}
              {round.answer && <span>
                {round.finished ? '答案' : '你的词'} · <strong>{round.answer}</strong>
                {round.finished && (round.settling ? ' · 积分保存中' : ` · 出题者 +${round.presenterPoints} 分`)}
              </span>}
              {round.previousAnswer && <span>上轮答案 · <strong>{round.previousAnswer}</strong></span>}
            </div>}
            {mode === 'draw' ? <DrawingBoard roundId={round?.id} canDraw={live && isPresenter}
              timerStarted={timerStarted} send={send} />
              : <Messages entries={round?.clues ?? []} placeholder="等待说词者发布提示" />}
            {mode === 'say' && live && isPresenter && (
              <ChatForm key={round.id} placeholder="输入文字提示" onSubmit={post} />
            )}
          </section>
          <div className="party-side">
            <section className="party-roster party-glass" aria-label="在线玩家">
              <div className="party-stage-heading">
                <h2>玩家 <span>{counts[mode] ?? 0} / 15</span></h2>
                {canStart && approval && (
                  <button type="button" disabled={!connected || online < 2}
                    onClick={() => setShowSetup(true)}>{round ? '开始新局' : '开始游戏'}</button>
                )}
                {canEnd && approval && (
                  <button type="button" disabled={!connected} onClick={() => send('party_end', {})}>
                    <Flag size={15} /> 结束游戏
                  </button>
                )}
              </div>
              <div className="party-players">
                {members.map((member) => {
                  const winner = round?.winners.find(({ id }) => id === member.id);
                  return <span key={member.id} data-offline={!member.connected}>
                    {member.nickname}{winner ? ` +${winner.points}` : member.id === round?.presenterId ? ' · 出题' : ''}
                  </span>;
                })}
              </div>
              {!round && online < 2 && <p className="party-muted">至少 2 人才能开始</p>}
              {canStart && !approval && online >= 2 && <p className="party-muted">等待主持人开始游戏</p>}
              {round?.finished && remainingWords > 0 && !round.nextRoundAt && !round.settling && online < 2 && (
                <p className="party-muted">满 2 人后自动开始下一轮</p>
              )}
            </section>
            <section className="party-guesses party-glass" aria-label="公屏">
              <div className="party-stage-heading">
                <h2>公屏</h2>
                {round && <span>{round.winners.length} / {round.guessers.length} 人猜中</span>}
              </div>
              <Messages entries={party.wordMessages ?? []} placeholder="暂无聊天消息" />
              <PublicChatForm key={mode} mode={mode} send={send} onSubmit={postPublicMessage} disabled={!connected}
                placeholder={canGuess ? '输入聊天内容或答案' : '输入聊天内容'} />
            </section>
          </div>
        </div>
      )}
      {approval && wordBank && <WordBank initialMode={mode} initialGroups={wordBank}
        send={send} onClose={() => setWordBank(null)} />}
      {approval && showSetup && party?.wordGroups?.[mode] && canStart && <GameSetup groups={party.wordGroups[mode]}
        roundSeconds={party.roundSeconds ?? 60} send={send} onClose={() => setShowSetup(false)} />}
    </main>
  );
}
