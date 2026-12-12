import { useEffect, useState } from 'react';
import { Messages, PublicChatForm } from './PartyMessages';
import PlayingCard from './PlayingCard';

const CARD_SYMBOLS = { 星: '★', 月: '☾', 日: '☀', 万能: '✦' };

function TurnClock({ remainingMs }) {
  const [seconds, setSeconds] = useState(Math.ceil(remainingMs / 1000));
  useEffect(() => {
    const expiresAt = performance.now() + remainingMs;
    const tick = () => setSeconds(Math.max(0, Math.ceil((expiresAt - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [remainingMs]);
  return <b>{seconds} 秒</b>;
}

function Hand({ hand, canPlay, canChallenge, target, act }) {
  const [selected, setSelected] = useState([]);
  return <>
    <div className="playing-cards" role="group" aria-label="你的手牌">
      {hand.map((card, index) => (
        <PlayingCard as="button" type="button" key={index} rank={card} symbol={CARD_SYMBOLS[card]}
          red={card === '日' || card === '万能'} aria-pressed={selected.includes(index)}
          disabled={!canPlay || (selected.length === 3 && !selected.includes(index))}
          onClick={() => setSelected(selected.includes(index)
            ? selected.filter((value) => value !== index) : [...selected, index])} />
      ))}
    </div>
    <div className="party-toolbar">
      <button type="button" disabled={!canPlay || !selected.length} onClick={() => act('play', selected)}>
        扣牌{selected.length ? ` · 报 ${selected.length} 张「${target}」` : ''}
      </button>
      <button type="button" disabled={!canChallenge} onClick={() => act('challenge')}>查验上一手</button>
    </div>
  </>;
}

export default function AlarmCards({ party, self, connected, isHost, send }) {
  const { alarm, alarmReady, alarmMessages = [], alarmRules: { fee, prize, maxFee }, members, balance, canStart } = party;
  const ready = alarmReady.includes(self.id);
  const myTurn = connected && alarm?.turnId === self.id;
  const turn = alarm?.players.find(({ id }) => id === alarm.turnId);
  const reveal = alarm?.reveal;
  const act = (action, indices) => send('party_alarm_action', { actionId: alarm.actionId, action, indices });

  return (
    <div className="party-game bomb-game">
      <section className="party-stage party-glass bomb-stage" aria-label="警报牌桌">
        <div className="party-stage-heading">
          <h2>{canStart ? '四人积分场' : `本轮点数 · ${alarm.target}`}</h2>
          {turn && <><span>轮到 {turn.nickname}</span><TurnClock key={alarm.actionId} remainingMs={alarm.remainingMs} /></>}
        </div>
        <p>入场 {fee} 分 · 冠军奖励 {prize} 分 · 主持人免扣免奖</p>
        {alarm?.result && <p role="status">
          {alarm.result.winner} 获胜{alarm.result.points
            ? `，获得 ${alarm.result.points} 分，净赚 ${alarm.result.points - alarm.fee} 分。`
            : '，主持人免扣免奖。'}
        </p>}
        {alarm?.settling && <p role="status">正在保存冠军奖金…</p>}
        {reveal && <div className="alarm-reveal" role="status">
          {reveal.timeout ? <p>{reveal.nickname} 行动超时出局。</p> : <>
            <p>验牌 · 桌面点数「{reveal.target}」 · {reveal.nickname} 触发警报，{reveal.out ? '出局' : '继续留桌'}。</p>
            <ul className="playing-cards" aria-label="验牌结果">
              {reveal.cards.map((card, index) => (
                <PlayingCard key={index} rank={card} symbol={CARD_SYMBOLS[card]} red={card === '日' || card === '万能'} />
              ))}
            </ul>
          </>}
        </div>}
        {canStart ? <>
          {isHost && (
            <form key={fee} className="party-form" onSubmit={(event) => {
              event.preventDefault();
              const value = event.currentTarget.elements.entryFee.valueAsNumber;
              send('party_alarm_set_fee', { fee: value });
            }}>
              <label>参赛积分 <input name="entryFee" type="number" min={1} max={maxFee} step={1}
                required defaultValue={fee} disabled={!connected} /></label>
              <button type="submit" disabled={!connected}>保存</button>
            </form>
          )}
          <p>四人确认后自动开桌并扣分。你的可用积分为 {balance}。</p>
          {isHost && <p>修改参赛积分后，所有玩家需重新确认。</p>}
          <div className="party-toolbar">
            <button type="button" disabled={!connected || (!ready && balance !== '∞' && balance < fee)}
              onClick={() => send('party_alarm_ready', { ready: !ready, fee })}>
              {ready ? '撤回确认' : `确认入场 · ${fee} 分`}
            </button>
          </div>
        </> : turn && <>
          <p>{alarm.lastPlay
            ? `${alarm.lastPlay.nickname} 报了 ${alarm.lastPlay.count} 张「${alarm.target}」${alarm.lastPlay.empty ? '，已出完手牌，请查验。' : '。'}`
            : '新一手，等待首次扣牌。'}</p>
          <Hand key={alarm.actionId} hand={alarm.hand} target={alarm.target}
            canPlay={myTurn && !alarm.lastPlay?.empty} canChallenge={myTurn && Boolean(alarm.lastPlay)} act={act} />
        </>}
        <details>
          <summary>玩法</summary>
          <p>每次扣 1 至 3 张牌，统一报桌面点数。万能牌符合任意点数。查验时，混入不符的牌则出牌者触发警报，全都符合则质疑者触发警报。</p>
          <p>同一个人的警报出局概率依次为 25%、50%、75%、100%。每次查验后重新发牌。行动限时 45 秒，超时出局，最后留桌的人获胜。</p>
        </details>
      </section>
      <div className="party-side alarm-side">
        <aside className="party-roster party-glass">
          <h2>牌桌成员</h2>
          <ul className="alarm-roster">
            {members.map((member) => {
              const player = alarm?.players.find(({ id }) => id === member.id);
              return <li key={member.id}>
                <strong>{member.nickname}</strong>
                <span>{!member.connected ? '离线' : canStart ? (alarmReady.includes(member.id) ? '已确认' : '等待确认')
                  : player?.out ? '已出局' : `${player?.count ?? 0} 张牌 · 警报 ${player?.alarms ?? 0} 次`}</span>
              </li>;
            })}
          </ul>
        </aside>
        <section className="party-guesses party-glass" aria-label="警报牌桌公屏">
          <div className="party-stage-heading"><h2>公屏</h2></div>
          <Messages entries={alarmMessages} placeholder="暂无聊天消息" />
          <PublicChatForm mode="alarm" send={send} placeholder="输入聊天内容" disabled={!connected}
            onSubmit={(text, done) => send('party_alarm_chat', { text }, done)} />
        </section>
      </div>
    </div>
  );
}
