import { useEffect, useState } from 'react';
import PlayingCard from './PlayingCard';
import { Messages, PublicChatForm } from './PartyMessages';

const PHASES = {
  players: '闲家操作',
  dealer: '庄家操作',
  settling: '正在结算积分',
  finished: '本轮已结算',
};

function Hand({ title, cards, total }) {
  return (
    <section className="blackjack-hand" aria-label={title}>
      <div className="party-stage-heading">
        <h2>{title}</h2>
        {total !== undefined && <b>{total} 点</b>}
      </div>
      <ul className="playing-cards">
        {cards.map((card, index) => (
          <PlayingCard key={index} rank={card?.rank} symbol={card?.suit}
            red={card?.suit === '♥' || card?.suit === '♦'}
            aria-label={card ? `${card.rank} ${card.suit}` : '暗牌'} />
        ))}
      </ul>
    </section>
  );
}

export default function BlackjackTable({ party, self, connected, send }) {
  const { blackjackTable: round, blackjackTableRules: rules, blackjackMessages = [], members = [], balance } = party;
  const [bet, setBet] = useState('10');
  const insufficientBalance = balance !== '∞' && Number(bet) > balance;
  const [bid, setBid] = useState('0');
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const phase = round?.phase;
  const remainingMs = round?.remainingMs;
  const me = round?.players.find(({ id }) => id === self.id);
  const myBid = round?.entries.find(({ id }) => id === self.id);
  const dealer = round?.dealerId === self.id;
  const canAct = me && !me.done && (dealer ? phase === 'dealer' : phase === 'players');
  const canRegister = !phase || ['bidding', 'cancelled', 'finished'].includes(phase);

  useEffect(() => {
    if (remainingMs == null) return;
    const deadline = performance.now() + remainingMs;
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [remainingMs, round?.id, phase]);

  const request = (event, payload) => {
    setError('');
    setPending(true);
    const done = () => setPending(false);
    send(event, { id: round?.id ?? null, ...payload }, done, (message) => {
      done();
      setError(message);
    });
  };

  const act = (action) => request('party_blackjack_table_action', { action, cardCount: me.cards.length });

  return (
    <div className="party-game">
      <section className="party-stage party-glass blackjack-table" aria-label="21 点叫庄桌">
        {round?.multiplier && <h2>本轮 {round.multiplier} 倍</h2>}
        {phase === 'bidding' && (
          <>
            <h2>叫庄报名</h2>
            <p role="status">{remainingMs == null ? '至少两人报名后开始倒计时' : `还有 ${seconds} 秒开牌`}</p>
          </>
        )}
        {round?.message && <p role="status">{round.message}</p>}
        {PHASES[phase] && <p role="status">{PHASES[phase]}
          {['players', 'dealer'].includes(phase) && ` · 剩余 ${seconds} 秒`}
        </p>}
        {round?.players.length > 0 && phase !== 'cancelled' && (
          <div className="blackjack-table-hands">
            {round.players.map((player) => {
              const isDealer = player.id === round.dealerId;
              const isSelf = player.id === self.id;
              return (
                <div key={player.id}>
                  <Hand title={`${player.nickname}${isSelf ? '（你）' : ''} · ${isDealer ? '庄家' : '闲家'}`}
                    cards={player.cards} total={player.cards.some(Boolean) ? player.total : undefined} />
                  <p className="party-muted">{isDealer ? '锁定赔付' : '实际下注'} {player.deposit} 积分
                    {player.charlie && ' · 五张不爆'}
                    {phase === 'finished' && ` · ${player.net > 0 ? '+' : ''}${player.net} 积分`}
                  </p>
                </div>
              );
            })}
          </div>
        )}
        {canAct && (
          <div className="party-toolbar">
            <button type="button" disabled={!connected || pending} onClick={() => act('hit')}>要牌</button>
            <button type="button" disabled={!connected || pending || (dealer && me.total < 17)}
              onClick={() => act('stand')}>停牌</button>
          </div>
        )}
        {canRegister && (
          <form className="party-toolbar blackjack-bid-form" onSubmit={(event) => {
            event.preventDefault();
            request('party_blackjack_table_bid', { bet: Number(bet), bid: Number(bid) });
          }}>
            <label>底注积分
              <input type="number" required min={rules.minBet} max={rules.maxBet} step={2}
                value={bet} onChange={(event) => setBet(event.target.value)} />
            </label>
            <label>叫庄倍率
              <select value={bid} onChange={(event) => setBid(event.target.value)}>
                <option value="0">不叫庄</option>
                {Array.from({ length: rules.maxBid }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} 倍</option>)}
              </select>
            </label>
            <button type="submit" disabled={!connected || pending || insufficientBalance}>
              {myBid && phase === 'bidding' ? '更新报名' : '报名本轮'}
            </button>
            {myBid && phase === 'bidding' && <button type="button" disabled={!connected || pending}
              onClick={() => request('party_blackjack_table_bid', { withdraw: true })}>撤回</button>}
            {insufficientBalance && <span className="party-muted">积分不足</span>}
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        <details className="party-muted">
          <summary>叫庄与结算规则</summary>
          <p>两人报名后开启 {rules.biddingSeconds} 秒倒计时。最高倍率者坐庄，并列时随机抽选。无人叫庄时按 1 倍随机抽选，抽选只考虑能覆盖下注与赔付的方案。</p>
          <p>闲家的实际下注等于底注乘以庄家的倍率。庄家需锁定所有闲家实际下注之和的 1.5 倍。普通胜局净赢 1 倍实际下注，天然 21 点净赢 1.5 倍，平局退回下注。</p>
          <p>闲家拿到第五张牌时不超过 21 点，自动停牌并获胜，净赢实际下注的 1.5 倍。</p>
          <p>闲家先操作，超时自动停牌。庄家不足 17 点必须要牌，超时按此规则补牌后结算。</p>
        </details>
      </section>
      <div className="party-side blackjack-side">
        <aside className="party-roster party-glass" aria-label="21 点牌桌成员">
          <h2>牌桌成员</h2>
          <ul className="alarm-roster">
            {members.map((member) => {
              const entry = phase === 'bidding' && round.entries.find(({ id }) => id === member.id);
              const playing = !canRegister && round.players.some(({ id }) => id === member.id);
              const role = playing ? (member.id === round.dealerId ? '庄家' : '闲家') : '观战';
              return <li key={member.id}>
                <strong>{member.nickname}{member.id === self.id && '（你）'}</strong>
                <span>{entry ? `已报名 · ${entry.bid ? `叫 ${entry.bid} 倍` : '不叫庄'} · 底注 ${entry.bet}` : role}
                  {!member.connected && ' · 离线'}
                </span>
              </li>;
            })}
          </ul>
        </aside>
        <section className="party-guesses party-glass" aria-label="21 点公屏">
          <div className="party-stage-heading"><h2>公屏</h2></div>
          <Messages entries={blackjackMessages} placeholder="暂无聊天消息" />
          <PublicChatForm mode="blackjackTable" send={send} placeholder="输入聊天内容" disabled={!connected}
            onSubmit={(text, done) => send('party_blackjack_table_chat', { text }, done)} />
        </section>
      </div>
    </div>
  );
}
