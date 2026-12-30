import { useEffect, useMemo, useState } from 'react';
import { Film, Image as ImageIcon } from 'lucide-react';
import type { Memory } from '../types';
import { loadThumbnail } from '../lib/mediaVault';
import { loadPublicThumbnail, loadUserPrivateThumbnail } from '../lib/firebase';
import { formatDuration, resolveAssetKey } from '../utils/archive';

interface MemoryMediaProps {
  memory: Memory;
  className?: string;
  showBadge?: boolean;
  autoCycleReel?: boolean;
  privateVaultUid?: string | null;
  fit?: 'cover' | 'contain';
}

export function MemoryMedia({
  memory,
  className = '',
  showBadge = true,
  autoCycleReel = false,
  privateVaultUid = null,
  fit = 'cover',
}: MemoryMediaProps) {
  const directSrc = useMemo(
    () => resolveAssetKey(memory.assetKey, memory.id),
    [memory.assetKey, memory.id]
  );
  const resolvedFrames = useMemo(
    () =>
      (memory.reelFrames || [])
        .map((f) => resolveAssetKey(f))
        .filter((f): f is string => Boolean(f)),
    [memory.reelFrames]
  );

  const [src, setSrc] = useState<string>(directSrc);
  const [errored, setErrored] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    let active = true;
    setErrored(false);
    if (directSrc) {
      setSrc(directSrc);
      return;
    }
    setSrc('');
    (async () => {
      if (privateVaultUid) {
        const privateThumb = await loadUserPrivateThumbnail(privateVaultUid, memory.id);
        if (active && privateThumb) {
          setSrc(privateThumb);
          return;
        }
        const localThumb = await loadThumbnail(memory.id);
        if (active && localThumb) {
          setSrc(localThumb);
        }
        return;
      }
      const localThumb = await loadThumbnail(memory.id);
      if (active && localThumb) {
        setSrc(localThumb);
        return;
      }
      const cloudThumb = await loadPublicThumbnail(memory.id);
      if (active && cloudThumb) {
        setSrc(cloudThumb);
      }
    })();
    return () => {
      active = false;
    };
  }, [memory.id, directSrc, privateVaultUid]);

  useEffect(() => {
    if (!autoCycleReel || !memory.isMotionReel || !resolvedFrames.length) return;
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % resolvedFrames.length);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [autoCycleReel, memory.isMotionReel, resolvedFrames.length]);

  const activeSrc =
    autoCycleReel && memory.isMotionReel && resolvedFrames.length
      ? resolvedFrames[frameIdx % resolvedFrames.length]
      : src;

  return (
    <div
      className={`relative overflow-hidden ${
        fit === 'contain' ? 'bg-black' : 'bg-slate-100 dark:bg-slate-800/80'
      } ${className}`}
    >
      {activeSrc && !errored ? (
        <img
          src={activeSrc}
          alt={memory.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setErrored(true)}
          className={`h-full w-full ${
            fit === 'contain' ? 'object-contain' : 'object-cover'
          } transition-transform duration-500 ease-out`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-200 to-slate-100 text-slate-500 dark:from-slate-800 dark:to-slate-900 dark:text-slate-400">
          {memory.mediaType === 'video' ? (
            <Film className="h-6 w-6 opacity-70" />
          ) : (
            <ImageIcon className="h-6 w-6 opacity-70" />
          )}
        </div>
      )}

      {showBadge && memory.mediaType === 'video' && (
        <div className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-sm">
          <Film className="h-3 w-3" />
          <span>{formatDuration(memory.durationSec)}</span>
        </div>
      )}
    </div>
  );
}
