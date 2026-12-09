import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BookPlus, Brush, Eraser, Flag, MessageCircle, Settings2, ShoppingBag, Sparkles, Undo2 } from 'lucide-react';
import { socket } from '../socket';
import './PartyGames.css';

const TITLES = { draw: '你画我猜', say: '你说我猜' };
const PALETTE = [
  ['深蓝', '#172033'], ['红', '#dc2626'], ['橙', '#ea580c'],
  ['绿', '#16a34a'], ['蓝', '#2563eb'], ['紫', '#9333ea'],
];
const WIDTH = 1000;
const HEIGHT = 600;

function DrawingBoard({ roundId, canDraw, send }) {
  const canvas = useRef(null);
  const stroke = useRef(null);
  const [color, setColor] = useState(PALETTE[0][1]);

  useEffect(() => {
    if (!roundId) return;
    const context = canvas.current.getContext('2d');
    function paint(color, from, to) {
      context.globalCompositeOperation = color === 'eraser' ? 'destination-out' : 'source-over';
      context.lineWidth = color === 'eraser' ? 30 : 5;
      context.lineCap = 'round';
      context.strokeStyle = color === 'eraser' ? '#000' : color;
      context.beginPath();
      context.moveTo(from[0] * WIDTH, from[1] * HEIGHT);
      context.lineTo(to[0] * WIDTH + (from[0] === to[0] && from[1] === to[1] ? 0.01 : 0), to[1] * HEIGHT);
      context.stroke();
    }
    function onSegment(data) {
      if (data.roundId === roundId) paint(data.color, data.from, data.to);
    }
    function onReset(data) {
      if (data.roundId !== roundId) return;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      for (const line of data.strokes) {
        for (const [from, to] of line.segments) paint(line.color, from, to);
      }
    }
    context.clearRect(0, 0, WIDTH, HEIGHT);
    socket.on('party_board_segment', onSegment);
    socket.on('party_board_reset', onReset);
    socket.emit('party_board', { roundId });
    return () => {
      socket.off('party_board_segment', onSegment);
      socket.off('party_board_reset', onReset);
      stroke.current = null;
    };
  }, [roundId]);

  function position(event) {
    const { left, top, width, height } = canvas.current.getBoundingClientRect();
    const clamp = (number) => Math.min(1, Math.max(0, number));
    return [clamp((event.clientX - left) / width), clamp((event.clientY - top) / height)];
  }

  function extend(event) {
    const line = stroke.current;
    if (!canDraw || !socket.connected || line?.pointer !== event.pointerId) return;
    const to = position(event);
    socket.emit('party_stroke', { roundId, strokeId: line.id, color: line.color, from: line.last, to });
    line.last = to;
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
              if (!canDraw || stroke.current || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              stroke.current = {
                pointer: event.pointerId,
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                color,
                last: position(event),
              };
              extend(event);
            }}
            onPointerMove={extend}
            onLostPointerCapture={(event) => {
              if (stroke.current?.pointer === event.pointerId) stroke.current = null;
            }}
          />
        </div>
      </div>
      {canDraw && (
        <div className="party-toolbar" role="group" aria-label="画板工具">
          {PALETTE.map(([name, value]) => (
            <button key={value} className="party-swatch" type="button" style={{ '--swatch': value }}
              title={name} aria-label={name} aria-pressed={color === value} onClick={() => setColor(value)} />
          ))}
          <button type="button" title="橡皮" aria-label="橡皮" aria-pressed={color === 'eraser'}
            onClick={() => setColor('eraser')}><Eraser size={17} /></button>
          <button type="button" title="撤回一笔" aria-label="撤回一笔"
            onClick={() => send('party_undo', { roundId })}><Undo2 size={17} /></button>
        </div>
      )}
    </>
  );
}

function Messages({ entries, placeholder }) {
  const list = useRef(null);
  useEffect(() => {
    list.current.scrollTop = list.current.scrollHeight;
  }, [entries.at(-1)?.id]);
  return (
    <div className="party-messages" ref={list} role="log" aria-label={placeholder}>
      {!entries.length && <p className="party-muted">{placeholder}</p>}
      {entries.map(({ id, nickname, text, points }) => (
        <p key={id}>
          <strong>{nickname}</strong> <span>{text}</span>
          {points && <b className="party-correct">猜中 · +{points}</b>}
        </p>
      ))}
    </div>
  );
}

function ChatForm({ placeholder, onSubmit, disabled }) {
  const [text, setText] = useState('');
  return (
    <form className="party-form" onSubmit={(event) => {
      event.preventDefault();
      const guess = text.trim();
      if (guess) onSubmit(guess, () => setText((current) => current === text ? '' : current));
    }}>
      <input aria-label={placeholder} placeholder={placeholder} maxLength={300} value={text}
        disabled={disabled} onChange={(event) => setText(event.target.value)} />
      <button type="submit" disabled={disabled || !text.trim()}>发送</button>
    </form>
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
  const [mode, setMode] = useState(initialMode ?? 'draw');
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
            {Object.entries(TITLES).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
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

function GameSetup({ groups, send, onClose }) {
  const dialog = useRef(null);
  const [selected, setSelected] = useState([]);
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
        send('party_start', { groups: selected }, onClose, (message) => {
          setStarting(false);
          setError(message);
        });
      }}>
        <h2 id="party-setup-title">选择本局题组</h2>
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
  const [seconds, setSeconds] = useState(0);
  const [wordBank, setWordBank] = useState(null);
  const [showSetup, setShowSetup] = useState(false);
  const deadline = useRef(null);
  useEffect(() => {
    if (!round || round.finished) return;
    if (deadline.current?.id !== round.id) {
      deadline.current = { id: round.id, at: performance.now() + round.remainingMs };
    }
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline.current.at - performance.now()) / 1000)));
    tick();
    const interval = setInterval(tick, 150);
    return () => clearInterval(interval);
  }, [round?.id, round?.finished]);

  const isPresenter = self.id === round?.presenterId;
  const roundInProgress = Boolean(round && !round.finished);
  const live = roundInProgress && seconds > 0 && connected;
  const online = members.filter((member) => member.connected).length;
  const post = (text, done) => send('party_message', { roundId: round.id, text }, done);
  const postPublicMessage = (text, done) => {
    if (roundInProgress) post(text, done);
    else send('party_word_chat', { mode, text }, done);
  };

  return (
    <main className="df-app-bg party-shell" style={{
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
          {Object.entries(TITLES).map(([id, title]) => (
            <button key={id} className="party-glass" type="button" disabled={!connected || (counts[id] ?? 0) >= 15}
              onClick={() => select(id)}>
              {id === 'draw' ? <Brush /> : <MessageCircle />}
              <strong>{title}</strong><span>{counts[id] ?? 0} / 15 人</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="party-game">
          <section className="party-stage party-glass" aria-label={mode === 'draw' ? '画板区' : '说词者发言区'}>
            <div className="party-stage-heading">
              <h2>{mode === 'draw' ? '画板' : '文字提示'}</h2>
              {round && <span>{round.presenterName} {mode === 'draw' ? '作画' : '出题'}</span>}
              {endedByHost ? <b>主持人已结束本局</b> : round && <b>{round.finished
                ? (remainingWords ? (round.nextRoundAt ? '即将开始下一轮' : '本轮已结束') : '本局题目已抽完')
                : `${seconds} 秒`}</b>}
            </div>
            {round?.answer && <div className="party-answer">
              {round.finished ? '答案' : '你的词'} · <strong>{round.answer}</strong>
              {round.finished && <span>{round.settling ? ' · 积分保存中' : ` · 出题者 +${round.presenterPoints} 分`}</span>}
            </div>}
            {mode === 'draw' ? <DrawingBoard roundId={round?.id} canDraw={live && isPresenter} send={send} />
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
              <Messages entries={party.wordMessages ?? []} placeholder={roundInProgress ? '等待玩家猜词' : '暂无聊天消息'} />
              <ChatForm key={roundInProgress ? round.id : mode} onSubmit={postPublicMessage}
                disabled={!connected || (roundInProgress && (!live || !round.guessers.includes(self.id)))}
                placeholder={!roundInProgress ? '输入聊天内容' : isPresenter ? '本轮由你出题'
                  : !round.guessers.includes(self.id) ? '下一轮可参与猜词' : '猜词时只输入答案'} />
            </section>
          </div>
        </div>
      )}
      {approval && wordBank && <WordBank initialMode={mode} initialGroups={wordBank}
        send={send} onClose={() => setWordBank(null)} />}
      {approval && showSetup && mode && canStart && <GameSetup groups={party?.wordGroups?.[mode] ?? []}
        send={send} onClose={() => setShowSetup(false)} />}
    </main>
  );
}
