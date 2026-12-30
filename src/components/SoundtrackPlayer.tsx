import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { MemorySoundtrack } from '../types';

interface SoundtrackPlayerProps {
  soundtrack: MemorySoundtrack;
  compact?: boolean;
  darkSurface?: boolean;
}

export function SoundtrackPlayer({
  soundtrack,
  compact = false,
  darkSurface = false,
}: SoundtrackPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(30);
  const [playError, setPlayError] = useState<string | null>(null);

  const canPlay = Boolean(soundtrack.previewUrl);
  const startSec = Math.max(0, Math.min(28, soundtrack.startSec ?? 0));
  const targetVolume = Math.max(0, Math.min(1, soundtrack.volume ?? 0.75));

  useEffect(() => {
    const audio = audioRef.current;
    setPlaying(false);
    setProgress(0);
    setPlayError(null);
    if (audio) {
      audio.pause();
      audio.currentTime = startSec;
      audio.volume = muted ? 0 : targetVolume;
      audio.loop = soundtrack.loop !== false;
    }
  }, [soundtrack.previewUrl, soundtrack.title, startSec, soundtrack.loop, muted, targetVolume]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.volume = muted ? 0 : targetVolume;
    }
  }, [muted, targetVolume]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !canPlay) return;
    setPlayError(null);
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    try {
      if (audio.currentTime < startSec || audio.currentTime >= (audio.duration || 30) - 0.2) {
        audio.currentTime = startSec;
      }
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setPlayError('Tap play again to listen to this track preview.');
    }
  };

  const handleScrub = (nextSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = nextSec;
    setProgress(nextSec);
  };

  const pct = duration > 0 ? Math.min(100, Math.max(0, (progress / duration) * 100)) : 0;

  const containerCls = darkSurface
    ? 'border-white/15 bg-white/10 text-white'
    : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100';

  const mutedTextCls = darkSurface
    ? 'text-slate-300'
    : 'text-slate-500 dark:text-slate-400';

  return (
    <div className={`rounded-xl border ${compact ? 'p-2.5' : 'p-3'} ${containerCls}`}>
      {canPlay && (
        <audio
          ref={audioRef}
          src={soundtrack.previewUrl}
          preload="none"
          loop={soundtrack.loop !== false}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            if (startSec > 0 && e.currentTarget.currentTime < startSec) {
              e.currentTarget.currentTime = startSec;
            }
          }}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
        />
      )}

      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
          {soundtrack.artworkUrl ? (
            <img
              src={soundtrack.artworkUrl}
              alt={`${soundtrack.title} cover art`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <Music2 className={`h-4 w-4 ${mutedTextCls}`} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold leading-snug">
            {soundtrack.title}
          </div>
          <div className={`truncate text-[11px] leading-snug ${mutedTextCls}`}>
            {soundtrack.artist}
            {soundtrack.region ? ` · ${soundtrack.region}` : ''}
          </div>
          {!compact && soundtrack.vibe && (
            <div className={`mt-0.5 truncate text-[10.5px] ${mutedTextCls}`}>
              {soundtrack.vibe}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canPlay && (
            <>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? `Pause ${soundtrack.title}` : `Play ${soundtrack.title}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1E40AF] text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
              </button>
              {!compact && (
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                    darkSurface
                      ? 'hover:bg-white/10 text-slate-200'
                      : 'hover:bg-slate-200/70 text-slate-600 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
              )}
            </>
          )}
          {(soundtrack.trackViewUrl || soundtrack.sourceUrl) && (
            <a
              href={soundtrack.trackViewUrl || soundtrack.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open ${soundtrack.title} externally`}
              title="Open track link"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                darkSurface
                  ? 'hover:bg-white/10 text-slate-200'
                  : 'hover:bg-slate-200/70 text-slate-500 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {canPlay && (
        <div className="mt-2.5 flex items-center gap-2">
          <span className={`font-mono text-[10px] tabular-nums ${mutedTextCls}`}>
            0:{String(Math.floor(progress)).padStart(2, '0')}
          </span>
          <div className="relative flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#1E40AF] dark:bg-[#60A5FA]"
              style={{ width: `${pct}%` }}
            />
            <input
              type="range"
              min={0}
              max={Math.max(1, duration)}
              step={0.1}
              value={progress}
              onChange={(e) => handleScrub(Number(e.target.value))}
              aria-label="Audio progress"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
          <span className={`font-mono text-[10px] tabular-nums ${mutedTextCls}`}>
            0:{String(Math.floor(duration)).padStart(2, '0')}
          </span>
        </div>
      )}

      {!canPlay && (
        <p className={`mt-1.5 text-[10.5px] ${mutedTextCls}`}>
          Audio preview unavailable for this track — use the link button to listen externally.
        </p>
      )}
      {playError && (
        <p className="mt-1 text-[10.5px] text-amber-600 dark:text-amber-300">{playError}</p>
      )}
    </div>
  );
}
