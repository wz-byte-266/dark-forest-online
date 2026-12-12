export default function PlayingCard({ as: Element = 'li', rank, symbol, red = false, ...props }) {
  return (
    <Element className="playing-card" data-hidden={!rank} data-red={red}
      aria-label={rank ? undefined : '暗牌'} {...props}>
      {rank ? <>{rank}{symbol && <span aria-hidden="true">{symbol}</span>}</> : '✦'}
    </Element>
  );
}
