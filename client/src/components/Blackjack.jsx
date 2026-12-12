import { useEffect, useState } from 'react';

const OUTCOMES = {
  blackjack: '天然 21 点！',
  charlie: '五张不爆！',
  win: '你赢了',
  push: '平局',
  loss: '庄家获胜',
};

export function Hand({ title, cards, total }) {
  return (
    <section className="blackjack-hand" aria-label={title}>
      <div className="party-stage-heading">
        <h2>{title}</h2>
        {total !== undefined && <b>{total} 点</b>}
      </div>
      <ul className="blackjack-cards">
        {cards.map((card, index) => (
          <li key={index} data-hidden={!card} data-red={card?.suit === '♥' || card?.suit === '♦'}
            aria-label={card ? undefined : '暗牌'}>
            {card ? <>{card.rank} <span>{card.suit}</span></> : '✦'}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Blackjack({ party, connected, isHost, send }) {
  const { blackjack: hand, blackjackRules: rules, balance } = party;
  const [bet, setBet] = useState('10');
  const [pending, setPending] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const playing = hand?.phase === 'playing';
  const settling = hand?.phase === 'settling';
  const remainingMs = hand?.remainingMs;

  useEffect(() => {
    if (!playing) return;
    const deadline = performance.now() + remainingMs;
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [playing, remainingMs, hand?.id, hand?.player.length]);

  const request = (event, payload) => {
    setError('');
    setPending(true);
    send(event, payload, () => setPending(false), (message) => {
      setPending(false);
      setError(message);
    });
  };
  const act = (action) => request('party_blackjack_action', {
    id: hand.id, cardCount: hand.player.length, action,
  });

  return (
    <section className="party-stage party-glass blackjack-table" aria-label="21 点牌桌">
      {hand ? (
        <>
          <Hand title="庄家" cards={hand.dealer} total={hand.dealerTotal} />
          <Hand title="你的手牌" cards={hand.player} total={hand.playerTotal} />
        </>
      ) : <h2>挑战电脑庄家</h2>}
      <div className="blackjack-controls">
        {hand && <p>本局下注 {hand.bet} 积分{isHost && '（试打）'}</p>}
        {playing && (
          <div className="party-toolbar">
            <button type="button" disabled={!connected || pending} onClick={() => act('hit')}>要牌</button>
            <button type="button" disabled={!connected || pending} onClick={() => act('stand')}>停牌</button>
            <span className="party-muted">{seconds} 秒后自动停牌</span>
          </div>
        )}
        {settling && <p role="status">正在结算积分</p>}
        {hand?.phase === 'finished' && (
          <p role="status"><strong>{OUTCOMES[hand.outcome]}</strong>
            {isHost ? ' · 试打' : ` · ${hand.net > 0 ? '+' : ''}${hand.net} 积分`}
          </p>
        )}
        {!playing && !settling && (
          <form className="party-toolbar stairs-setup" onSubmit={(event) => {
            event.preventDefault();
            request('party_blackjack_bet', { bet: Number(bet), previousId: hand?.id ?? null });
          }}>
            <label>下注积分
              <input type="number" required min={rules.minBet} max={rules.maxBet} step={2}
                value={bet} onChange={(event) => setBet(event.target.value)} />
            </label>
            <button type="submit" disabled={!connected || pending || (!isHost && Number(bet) > balance)}>
              {isHost ? '试打一局' : '下注发牌'}
            </button>
            {!isHost && Number(bet) > balance && <span className="party-muted">积分不足</span>}
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        <details className="party-muted">
          <summary>玩法与派彩</summary>
          <p>下注 {rules.minBet}–{rules.maxBet} 的偶数积分。A 算 1 或 11，J、Q、K 算 10。超过 21 点即爆牌。庄家不足 17 点必须要牌。</p>
          <p>普通胜局净赢 1 倍下注。天然 21 点或五张不爆（拿到第五张牌时不超过 21 点）自动获胜，净赢 1.5 倍。平局退回下注。每次操作限时 {rules.turnSeconds} 秒。</p>
        </details>
      </div>
    </section>
  );
}
