import { useEffect, useRef } from 'react';

const randomBetween = (min, max) => min + Math.random() * (max - min);

export default function ProfileMeteors() {
  const layerRef = useRef(null);

  useEffect(() => {
    const layer = layerRef.current;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timeout;

    function scheduleMeteor() {
      timeout = window.setTimeout(() => {
        if (!document.hidden && !reducedMotion.matches && layer.clientWidth && layer.clientHeight) {
          const angle = randomBetween(25, 50);
          const slope = Math.tan(angle * Math.PI / 180);
          const x = randomBetween(0.08, 0.98) * layer.clientWidth;
          const y = randomBetween(0.18, 0.82) * layer.clientHeight;
          const start = Math.max((y + 25) / slope, layer.clientWidth - x + 25);
          const end = Math.max(x + 105, (layer.clientHeight - y + 30) / slope);
          const transform = (distance) =>
            `translate(${x + distance}px, ${y - distance * slope}px) rotate(${-angle}deg)`;

          const meteor = document.createElement('span');
          meteor.className = 'df-profile-meteor';
          meteor.style.width = `${randomBetween(42, 105)}px`;
          meteor.style.height = `${randomBetween(0.8, 2)}px`;
          layer.append(meteor);

          const brightness = randomBetween(0.65, 1);
          const length = start + end;
          const animation = meteor.animate([
            { transform: transform(start), opacity: 0 },
            { transform: transform(start - length * 0.12), opacity: brightness, offset: 0.12 },
            { transform: transform(-end + length * 0.18), opacity: brightness, offset: 0.82 },
            { transform: transform(-end), opacity: 0 },
          ], length / randomBetween(135, 240) * 1000);
          animation.onfinish = () => meteor.remove();
        }
        scheduleMeteor();
      }, randomBetween(900, 1700));
    }

    scheduleMeteor();
    return () => {
      window.clearTimeout(timeout);
      layer.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      layer.replaceChildren();
    };
  }, []);

  return <span ref={layerRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]" />;
}
