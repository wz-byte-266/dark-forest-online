import { useEffect, useRef, useState } from 'react';
import { Messages, PublicChatForm } from './PartyMessages';

const STATUS = { playing: '在场', bomb: '踩雷出局', cashed: '已兑现', timeout: '超时出局', winner: '抵达终点', finished: '对局结束' };
const SIDES = ['左砖', '右砖'];

function TurnClock({ remainingMs }) {
  const [seconds, setSeconds] = useState(Math.ceil(remainingMs / 1000));
  useEffect(() => {
    const end = performance.now() + remainingMs;
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [remainingMs]);
  return <span>{seconds} 秒</span>;
}

function lastAction({ nickname, status, depth, reward, repair, shielded }) {
  if (status === 'bomb') return `${nickname} 在第 ${depth + 1} 层踩雷出局，入场费留在奖池。`;
  if (status === 'cashed') return `${nickname} 兑现 ${reward} 积分后离场。`;
  if (status === 'timeout') return `${nickname} 行动超时，已出局。`;
  if (shielded) return `${nickname} 在第 ${depth} 层踩雷，使用免死牌通过。`;
  return `${nickname} 通过第 ${depth} 层${repair ? `，支付 ${repair} 修理积分` : ''}。`;
}

export default function DeathStairs({ party, self, connected, isHost, send }) {
  const { stairs, stairsRules, stairsMessages, members, balance, canStart } = party;
  const { minLayers, maxLayers, maxFee, defaultRequiredLayers, turnSeconds } = stairsRules;
  const [fee, setFee] = useState(stairs?.fee ?? 10);
  const [layers, setLayers] = useState(stairs?.steps.length ?? 8);
  const [requiredLayers, setRequiredLayers] = useState(stairs?.requiredLayers ?? defaultRequiredLayers);
  const [swapTarget, setSwapTarget] = useState(null);
  const activeRow = useRef(null);
  const turn = stairs?.players.find(({ id }) => id === stairs.turnId);
  const player = stairs?.players.find(({ id }) => id === self.id);
  const myTurn = connected && turn?.id === self.id;
  const nextLayer = turn?.depth;
  const canCash = player && player.depth >= stairs.requiredLayers;
  const revealed = myTurn && stairs.steps[nextLayer] !== null;
  const repairWaived = stairs?.usedCard === 'repair';
  const cannotAffordRepair = revealed && !repairWaived && balance !== '∞' && balance < nextLayer + 1;
  const online = members.filter(({ connected: online }) => online);
  const act = (action, side) => send('party_stairs_action', { actionId: stairs.actionId, action, side });
  const useCard = (card) => send('party_stairs_action', {
    actionId: stairs.actionId, action: 'card', card, targetId,
  });
  const swapTargets = myTurn ? stairs.order.slice(stairs.turnIndex + 1)
    .map((id) => stairs.players.find((entry) => entry.id === id)) : [];
  const targetId = swapTarget?.actionId === stairs?.actionId ? swapTarget?.id ?? '' : '';
  const playerList = stairs && !canStart
    ? [...stairs.order.map((id) => stairs.players.find((entry) => entry.id === id)),
      ...stairs.players.filter(({ id }) => !stairs.order.includes(id))]
    : members;
  useEffect(() => {
    activeRow.current?.scrollIntoView({ block: 'nearest' });
  }, [nextLayer]);

  return (
    <div className="party-game">
      <section className="party-stage party-glass stairs-stage" aria-label="死亡阶梯游戏区">
        <div className="party-stage-heading">
          <h2>阶梯</h2>
          {stairs && <span>
            入场 {stairs.fee} 分 · 奖池 {stairs.pool} 分 · 前 {stairs.requiredLayers} 层禁止提前兑现
          </span>}
        </div>
        {canStart && (isHost ? (
          <form className="party-toolbar stairs-setup" onSubmit={(event) => {
            event.preventDefault();
            send('party_start', { fee: Number(fee), layers: Number(layers), requiredLayers: Number(requiredLayers) });
          }}>
            <label>每人入场积分<input type="number" min="1" max={maxFee} required value={fee}
              onChange={(event) => setFee(event.target.value)} /></label>
            <label>阶梯数量<input type="number" min={minLayers} max={maxLayers} required value={layers}
              onChange={(event) => setLayers(event.target.value)} /></label>
            <label>禁止提前兑现层数<input type="number" min="1" max={layers} required value={requiredLayers}
              onChange={(event) => setRequiredLayers(event.target.value)} /></label>
            <button type="submit" disabled={!connected || online.length < 2}>{stairs ? '开始新局' : '开始游戏'}</button>
          </form>
        ) : <p>等待主持人设置入场积分和阶梯数量。</p>)}
        {canStart && online.length < 2 && <p>至少需要 2 人入场。</p>}
        {turn && <div className="party-stage-heading" role="status">
          <strong>第 {stairs.round} 轮 · {turn.id === self.id ? '轮到你' : `轮到 ${turn.nickname}`} · 第 {turn.depth + 1} 层</strong>
          <TurnClock key={stairs.actionId} remainingMs={stairs.remainingMs} />
        </div>}
        {stairs?.last && !stairs.result?.winner && <p role="status">{lastAction(stairs.last)}</p>}
        {stairs?.result && <p role="status">{stairs.result.winner
          ? `${stairs.result.winner} 率先抵达终点，获得 ${stairs.result.reward} 倍率积分和 ${stairs.result.dividend} 奖池分红。系统回收 ${stairs.result.system} 分。`
          : `本局无人抵达终点，奖池 ${stairs.result.system} 分归系统。`}</p>}
        {stairs && <ol className="stairs-steps" aria-label="阶梯地图">
          {stairs.steps.map((bombSide, index) => (
            <li key={index} ref={index === nextLayer ? activeRow : null} data-current={index === nextLayer}>
              <span className="stairs-layer">
                第 {index + 1} 层 <strong aria-label={`通过后倍率 ${stairs.layerMultipliers[index].toFixed(1)} 倍`}>
                  {stairs.layerMultipliers[index].toFixed(1)}×
                </strong>
              </span>
              {SIDES.map((name, side) => {
                const bomb = bombSide === side;
                const waived = myTurn && index === nextLayer && repairWaived && bombSide !== null && !bomb;
                const repair = bombSide !== null && !bomb && !waived ? index + 1 : 0;
                return <button key={name} type="button" data-bomb={bomb}
                  disabled={!myTurn || index !== nextLayer || bomb || cannotAffordRepair}
                  aria-label={`第 ${index + 1} 层 ${name}${bomb ? ' 已炸毁' : repair ? ` 修理 ${repair} 分` : ''}`}
                  onClick={() => act('step', side)}>
                  {name}{bomb ? ' · 已炸毁' : waived ? ' · 免修' : repair ? ` · 修理 ${repair} 分` : ''}
                </button>;
              })}
            </li>
          ))}
        </ol>}
        {cannotAffordRepair && <p role="status">可用积分不足，修理需要 {nextLayer + 1} 分。</p>}
        {(stairs?.hand.length > 0 || stairs?.usedCard) && <section className="stairs-hand" aria-label="你的道具牌">
          <div className="party-stage-heading">
            <strong>你的道具牌 · 剩余 {stairs.hand.length} 张</strong><span>{stairs.usedCard ? '本轮已出牌' : '每轮可用一张'}</span>
          </div>
          {myTurn && stairs.peekSide !== null && <span role="status">透视结果：第 {nextLayer + 1} 层{SIDES[stairs.peekSide]}有雷。</span>}
          {myTurn && !stairs.usedCard && stairs.hand.some(({ id }) => id === 'swap') && swapTargets.length > 0 &&
            <label>换位对象 <select value={targetId}
              onChange={(event) => setSwapTarget({ actionId: stairs.actionId, id: event.target.value })}>
              <option value="">选择本轮尚未行动的玩家</option>
              {swapTargets.map(({ id, nickname }) => <option key={id} value={id}>{nickname}</option>)}
            </select></label>}
          <div className="stairs-cards">
            {stairs.hand.map(({ id, name, description }) => {
              const unavailable = id === 'swap' ? !targetId : id === 'repair' ? !revealed : revealed;
              return <button key={id} type="button" disabled={!myTurn || Boolean(stairs.usedCard) || unavailable}
                onClick={() => useCard(id)}>
                <strong>{name}</strong>
                <span>{description}</span>
              </button>;
            })}
          </div>
        </section>}
        {!canStart && player?.status === 'playing' && <div className="party-toolbar">
          <span>当前倍率 {stairs.multiplier.toFixed(1)}×</span>
          <button type="button" disabled={!myTurn || !canCash} onClick={() => act('cash')}>
            {canCash ? `见好就收 · ${stairs.cashValue} 分`
              : stairs.requiredLayers === stairs.steps.length ? '本局须走到终点'
                : `通过前 ${stairs.requiredLayers} 层后可兑现`}
          </button>
        </div>}
        <details>
          <summary>玩法</summary>
          <p>主持人一同入场。每人开局随机获得三张道具牌，整局不补发。每轮开始时，仍在场的玩家重新随机排序。轮到你时可以先使用一张牌，再走一层或兑现。使用换位牌后，由对方立即行动，你稍后在对方原来的顺位行动。每次行动限时 {turnSeconds} 秒。</p>
          <p>每层左右各一砖。通过主持人设定的层数后，轮到你时可以按当前倍率兑现入场积分。若设为总层数，须走到终点。</p>
          <p>入场费在开局时计入奖池。踩雷出局时，入场费留在奖池，可用积分保留。地图只公开炸毁的砖，走旁边的砖需按层数支付修理积分。主持人使用无限积分，仍按规则向奖池缴纳入场费和修理费。首先到达终点的玩家获得倍率积分和向下取整的一半奖池，余下归系统。此时仍在阶梯上的玩家结束本局。</p>
        </details>
      </section>
      <div className="party-side">
        <section className="party-roster party-glass" aria-label="玩家与行动顺序">
          <div className="party-stage-heading"><h2>玩家</h2><span>你的可用积分 {balance}</span></div>
          <div className="party-players">
            {playerList.map((member) => {
              const index = !canStart ? stairs?.order.indexOf(member.id) ?? -1 : -1;
              const played = stairs?.players.find(({ id }) => id === member.id);
              return (
                <span key={member.id} data-offline={!online.some(({ id }) => id === member.id)}>
                  {index >= 0 && `#${index + 1} `}{member.nickname}
                  {index >= 0 && (index === stairs.turnIndex ? ' · 行动中' : index < stairs.turnIndex ? ' · 已行动' : '')}
                  {played && ` · ${played.status === 'playing' ? `已过 ${played.depth} 层` : STATUS[played.status]}`}
                </span>
              );
            })}
          </div>
        </section>
        <section className="party-guesses party-glass" aria-label="公屏聊天">
          <div className="party-stage-heading"><h2>公屏</h2></div>
          <Messages entries={stairsMessages} placeholder="暂无聊天消息" />
          <PublicChatForm mode="stairs" send={send} placeholder="输入聊天内容" disabled={!connected}
            onSubmit={(text, done) => send('party_stairs_chat', { text }, done)} />
        </section>
      </div>
    </div>
  );
}
