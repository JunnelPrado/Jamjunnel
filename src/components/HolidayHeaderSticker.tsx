import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ResolvedHolidayGreeting } from '../types';
import { generateBurstParticles, getHolidayTheme, getStickerById } from '../utils/holiday';
import { HolidayStickerArt } from './HolidayStickerArt';

interface HolidayHeaderStickerProps {
  greeting: ResolvedHolidayGreeting | null;
  popoverAlign?: 'left' | 'right';
}

export function HolidayHeaderSticker({
  greeting,
  popoverAlign = 'right',
}: HolidayHeaderStickerProps) {
  const [open, setOpen] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const burstParticles = useMemo(
    () =>
      burstKey > 0
        ? generateBurstParticles(14, 100 + burstKey * 37, greeting?.stickerId)
        : [],
    [burstKey, greeting?.stickerId]
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!greeting) return null;

  const activeSticker = getStickerById(greeting.stickerId);
  const theme = getHolidayTheme(greeting.stickerId);

  const handleStickerClick = () => {
    setPopKey((k) => k + 1);
    setBurstKey((k) => k + 1);
    setOpen((prev) => !prev);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      <button
        type="button"
        onClick={handleStickerClick}
        aria-expanded={open}
        aria-label={`${greeting.greeting} — click to read holiday greeting`}
        title={greeting.greeting}
        className={`group relative inline-flex h-8 w-8 sm:h-10 sm:w-auto items-center justify-center gap-1.5 sm:pl-1.5 md:pr-3 sm:pr-1.5 rounded-xl border border-slate-200/90 bg-white/95 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] dark:border-slate-700/80 dark:bg-slate-900/90 overflow-visible ${theme.hoverBorderClass}`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
        >
          <span className={`animate-shimmer-sweep block h-full w-1/3 bg-gradient-to-r from-transparent ${theme.shimmerClass} to-transparent`} />
        </span>

        <span
          key={popKey}
          className={`relative z-10 inline-flex items-center justify-center shrink-0 ${
            popKey > 0 ? 'animate-sticker-pop' : 'animate-sticker-float'
          }`}
        >
          <HolidayStickerArt
            id={activeSticker.id}
            className="h-6 w-6 sm:h-8 sm:w-8 drop-shadow-sm transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6"
          />
          <span
            aria-hidden="true"
            className={`animate-twinkle pointer-events-none absolute -top-0.5 -right-0.5 text-[9px] ${theme.twinkleClass}`}
          >
            ✦
          </span>
        </span>

        <span className="hidden md:flex flex-col items-start leading-none text-left">
          <span className="text-[11px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {greeting.holidayName}
          </span>
          <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {greeting.seasonLabel || 'Holiday Season'}
          </span>
        </span>

        {burstKey > 0 && (
          <span
            key={`burst-${burstKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 z-50"
          >
            {burstParticles.map((bp) => (
              <span
                key={bp.id}
                className="animate-confetti-burst absolute -left-1.5 -top-1.5 text-sm font-bold"
                style={
                  {
                    color: bp.color,
                    '--bx': `${bp.dxPx}px`,
                    '--by': `${bp.dyPx}px`,
                    '--br': `${bp.rotDeg}deg`,
                    '--bs': `${bp.scale}`,
                  } as React.CSSProperties
                }
              >
                {bp.symbol}
              </span>
            ))}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Holiday Season Greeting"
          className={`animate-modal-in absolute ${
            popoverAlign === 'left' ? 'left-0' : 'right-0'
          } top-[calc(100%+10px)] z-50 w-[min(320px,calc(100vw-24px))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-[#111827]`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="animate-sticker-float shrink-0">
                <HolidayStickerArt id={activeSticker.id} className="h-12 w-12" />
              </div>
              <div className="min-w-0">
                {greeting.seasonLabel.trim() && (
                  <p className={`text-[11px] font-medium ${theme.labelClass}`}>
                    {greeting.seasonLabel}
                  </p>
                )}
                <h2 className="font-[family-name:var(--font-display)] text-base font-semibold leading-snug text-slate-900 dark:text-slate-50">
                  {greeting.greeting}
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close holiday greeting"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              About this holiday
            </p>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
              {greeting.about}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
