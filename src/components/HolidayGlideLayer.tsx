import { useMemo } from 'react';
import {
  generateGlideParticles,
  getHolidayTheme,
  type HolidayStickerId,
} from '../utils/holiday';

interface HolidayGlideLayerProps {
  enabled: boolean;
  stickerId?: HolidayStickerId | null;
}

export function HolidayGlideLayer({ enabled, stickerId }: HolidayGlideLayerProps) {
  const theme = useMemo(() => getHolidayTheme(stickerId), [stickerId]);
  const particles = useMemo(
    () => generateGlideParticles(20, 20261227, stickerId),
    [stickerId]
  );

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[15] overflow-hidden select-none"
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className={`animate-snow-glide absolute -top-6 inline-flex items-center justify-center ${theme.particleClass}`}
          style={
            {
              left: `${p.leftPct}%`,
              fontSize: `${p.sizePx}px`,
              '--flake-duration': `${p.durationSec}s`,
              '--flake-delay': `${p.delaySec}s`,
              '--flake-drift': `${p.driftPx}px`,
              '--flake-opacity': `${p.opacity}`,
            } as React.CSSProperties
          }
        >
          {p.symbol}
        </span>
      ))}
    </div>
  );
}
