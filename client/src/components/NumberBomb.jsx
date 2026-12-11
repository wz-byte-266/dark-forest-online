import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Messages, PublicChatForm } from './PartyMessages';

const MODES = { casual: '娱乐模式', stake: '赌注模式' };
const formatScore = (value) => value.toLocaleString('zh-CN', { maximumFractionDigits: 4 });

function IntegerField({ label, value, onChange, disabled }) {
  return (
    <label>{label}
      <input type="text" required pattern="-?[0-9]{1,100}" maxLength={101} autoComplete="off"
        value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} />
    </label>
  );
}

function GuessSlider({ low, high, number, setNumber, disabled }) {
  const minimum = BigInt(low);
  const span = BigInt(high) - minimum;
  const steps = span > 1000n ? 1000n : span;
  const typed = /^-?\d{1,100}$/.test(number) ? BigInt(number) - minimum : 0n;
  const offset = typed < 0n ? 0n : typed > span ? span : typed;
  const position = span ? (offset * steps + span / 2n) / span : 0n;
  return (
    <label className="bomb-slider">
      拖动选数
      <input type="range" min="0" max={Number(steps)} value={Number(position)}
        aria-valuetext={number || low} disabled={disabled || span === 0n}
        onChange={(event) => setNumber(String(minimum + BigInt(event.target.value) * span / steps))} />
    </label>
  );
}

function NumberForm({ low, high, setting, staking, disabled, submit }) {
  const [number, setNumber] = useState(setting ? '' : low);
  const [minimum, setMinimum] = useState(low);
  const [maximum, setMaximum] = useState(high);
  const [stake, setStake] = useState('');
  return (
    <form className="party-form bomb-form" onSubmit={(event) => {
      event.preventDefault();
      submit({
        number,
        ...(setting ? { low: minimum, high: maximum } : {}),
        ...(staking ? { stake: Number(stake) } : {}),
      });
    }}>
      {setting && <>
        <IntegerField label="最小值" value={minimum} onChange={setMinimum} disabled={disabled} />
        <IntegerField label="最大值" value={maximum} onChange={setMaximum} disabled={disabled} />
      </>}
      <IntegerField label={setting ? '炸弹数字' : '你的猜测'} value={number} onChange={setNumber} disabled={disabled} />
      {staking && <label>
        每人参与积分
        <input type="number" inputMode="numeric" required min="1" max={Number.MAX_SAFE_INTEGER} step="1"
          value={stake} onChange={(event) => setStake(event.target.value)} disabled={disabled} />
      </label>}
      {!setting && <GuessSlider low={low} high={high} number={number} setNumber={setNumber} disabled={disabled} />}
      <button type="submit" disabled={disabled}>{setting ? '确认设题' : '提交猜测'}</button>
    </form>
  );
}

export default function NumberBomb({ party, self, connected, isHost, send }) {
  const { bomb, bombMessages = [], members = [], canStart, canEnd, endedByHost, balance } = party;
  const { round, players, roundNumber, variant, lastHit, results } = bomb ?? {};
  const [selectedMode, setSelectedMode] = useState('casual');
  const staking = variant === 'stake';
  const isSetter = round?.setterId === self.id;
  const me = players?.find(({ id }) => id === self.id);
  const setter = players?.find(({ id }) => id === round.setterId);
  const turn = players?.find(({ id }) => id === round.turnId);
  const online = members.filter((member) => member.connected).length;
  const act = (action, payload = {}, done) => send(`party_bomb_${action}`, { roundId: round.id, ...payload }, done);

  return (
    <div className="party-game bomb-game">
      <section className="party-stage party-glass bomb-stage" aria-label="数字炸弹">
        <div className="party-stage-heading">
          <h2>{bomb && !results ? `第 ${roundNumber} / ${players.length} 回合` : '数字炸弹'}</h2>
          {bomb && <span>{MODES[variant]}{staking && ` · 积分池 ${bomb.pool}`}</span>}
          {canEnd && <button type="button" disabled={!connected} onClick={() => send('party_end', {})}>
            <Flag size={15} /> 结束大局
          </button>}
        </div>
        {lastHit && <p role="status">
          第 {lastHit.roundNumber} 回合 · {lastHit.nickname} 猜中炸弹 {lastHit.number}
          {!staking && `，获得 10 积分，其余玩家各得 1 积分`}
        </p>}
        {results && <>
          <h3>{endedByHost ? '主持人已结束大局' : '大局结束'}</h3>
          {bomb.refunded && <p className="party-muted">本局累计贡献值均为 0，参与积分已退回。</p>}
          {staking && <table className="bomb-results">
            <thead><tr><th>玩家</th><th>累计贡献值</th><th>{bomb.refunded ? '退回积分' : '分得积分'}</th></tr></thead>
            <tbody>{results.map(({ id, nickname, contribution, points }) => (
              <tr key={id}><td>{nickname}</td><td>{formatScore(contribution)}</td><td>{points}</td></tr>
            ))}</tbody>
          </table>}
        </>}
        {canStart && <>
          {isHost ? <>
            <div className="party-toolbar" role="group" aria-label="游戏模式">
              {Object.entries(MODES).map(([id, title]) => <button type="button" key={id}
                aria-pressed={selectedMode === id} onClick={() => setSelectedMode(id)}>{title}</button>)}
            </div>
            <p className="party-muted">{selectedMode === 'casual'
              ? '免费参与。每回合猜中炸弹得 10 积分，其余玩家各得 1 积分。'
              : '每回合由设题者定参与费，猜数者付费报名。安全猜测按范围缩减比例积累贡献值，踩中炸弹者本回合贡献清零。大局结束后按累计贡献值分池。'}</p>
            <div><button type="button" disabled={!connected || online < 2}
              onClick={() => send('party_start', { variant: selectedMode })}>{bomb ? '开始新局' : '开始游戏'}</button></div>
          </> : <p className="party-muted">等待主持人开始游戏</p>}
          {online < 2 && <p className="party-muted">至少 2 人才能开始</p>}
        </>}
        {round && !results && <>
          <p>{setter.nickname} 设题{!setter.connected && ' · 等待重连'}</p>
          {round.secret !== null && <p className="party-answer">你的炸弹数字 · <strong>{round.secret}</strong></p>}
          {!me && <p className="party-muted">你正在观战，下一大局可参与。</p>}
          {round.phase === 'setup' && (isSetter
            ? <NumberForm key={round.id} low={round.low} high={round.high} setting staking={staking}
              disabled={!connected} submit={(payload, done) => act('set', payload, done)} />
            : <p className="party-muted">等待设题者设定炸弹数字</p>)}
          {round.phase === 'enroll' && <>
            <p>每人 {round.stake} 积分 · {players.filter(({ paid }) => paid).length} 人已报名</p>
            {isSetter && <div><button type="button" disabled={!connected || !players.some(({ paid, connected }) => paid && connected)}
              onClick={() => act('launch')}>结束报名并开始猜数</button></div>}
            {me && !isSetter && (me.paid ? <p>已报名，等待开始猜数</p> : <div>
              <button type="button" disabled={!connected || (!isHost && balance < round.stake)} onClick={() => act('pay')}>
                {!isHost && balance < round.stake ? '积分不足' : `支付 ${round.stake} 积分参与`}
              </button>
            </div>)}
          </>}
          {round.phase !== 'setup' && <p className="bomb-range" aria-live="polite">{round.low} ～ {round.high}</p>}
          {round.phase === 'guess' && <>
            <p className="party-muted">{turn ? (turn.id === self.id ? '轮到你猜数' : `轮到 ${turn.nickname} 猜数`) : '等待猜数玩家重连'}</p>
            {staking && me && !me.paid && !isSetter && <p className="party-muted">本回合报名已结束</p>}
            {turn?.id === self.id && <NumberForm key={`${round.id}-${round.guessCount}`}
              low={round.low} high={round.high} disabled={!connected}
              submit={(payload) => act('guess', { ...payload, guessCount: round.guessCount })} />}
          </>}
        </>}
      </section>
      <div className="party-side">
        <section className="party-roster party-glass" aria-label="玩家">
          <div className="party-stage-heading"><h2>玩家 <span>{members.length} / 15</span></h2></div>
          <div className="party-players">
            {members.map(({ id, nickname, connected }) => <span key={id} data-offline={!connected}>
              {nickname}{round && !results && (id === round.setterId ? ' · 设题' : players.some((player) => player.id === id && player.paid) ? ' · 已报名' : '')}
            </span>)}
          </div>
        </section>
        <section className="party-guesses party-glass" aria-label="数字炸弹公屏">
          <div className="party-stage-heading"><h2>公屏</h2></div>
          <Messages placeholder="暂无公屏消息" entries={bombMessages.map((entry) => ({
            ...entry,
            text: entry.kind === 'guess' ? `猜 ${entry.number} · 炸弹更${entry.higher ? '大' : '小'}`
              : entry.kind === 'hit' ? `猜中炸弹 ${entry.number}` : entry.text,
          }))} />
          <PublicChatForm mode="bomb" send={send} placeholder="发送公屏消息" disabled={!connected}
            onSubmit={(text, done) => send('party_bomb_chat', { text }, done)} />
        </section>
      </div>
    </div>
  );
}
