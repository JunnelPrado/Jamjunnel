import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Heart, Loader2, Lock, MapPin, Trash2, X } from 'lucide-react';
import type { Album, Memory } from '../types';
import { formatShortDate } from '../utils/archive';
import { loadMediaBlob } from '../lib/mediaVault';
import { loadPublicVideoUrl } from '../lib/firebase';
import { MemoryMedia } from './MemoryMedia';

interface PublicLightboxModalProps {
  memory: Memory | null;
  albums: Album[];
  privateVaultUid?: string | null;
  isPrivateOwned?: boolean;
  onToggleFavorite?: (memory: Memory) => void;
  onDeleteMemory?: (memoryId: string) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

export function PublicLightboxModal({
  memory,
  albums,
  privateVaultUid = null,
  isPrivateOwned = false,
  onToggleFavorite,
  onDeleteMemory,
  onClose,
  onPrev,
  onNext,
}: PublicLightboxModalProps) {
  const [showFaces, setShowFaces] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let revokeUrl: string | null = null;
    setVideoUrl(null);
    setVideoLoading(false);

    if (!memory || memory.mediaType !== 'video' || memory.isMotionReel) {
      return;
    }

    const resolveVideo = async () => {
      setVideoLoading(true);
      try {
        const localBlob = await loadMediaBlob(memory.id);
        if (!active) return;
        if (localBlob && localBlob.type.startsWith('video/')) {
          const url = URL.createObjectURL(localBlob);
          revokeUrl = url;
          setVideoUrl(url);
          return;
        }
        if (memory.hasCloudVideoChunks && (memory.cloudVideoChunkCount || 0) > 0) {
          const cloudUrl = await loadPublicVideoUrl(
            memory.id,
            memory.cloudVideoChunkCount || 0,
            memory.mimeType
          );
          if (active && cloudUrl) {
            setVideoUrl(cloudUrl);
          }
        }
      } finally {
        if (active) setVideoLoading(false);
      }
    };

    void resolveVideo();

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [memory]);

  if (!memory) return null;

  const album = memory.albumId ? albums.find((a) => a.id === memory.albumId) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close memory viewer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-label={memory.title}
        className="relative z-10 grid w-full max-w-5xl max-h-[90vh] grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="relative lg:col-span-8 bg-slate-950 flex items-center justify-center min-h-[260px] max-h-[54vh] lg:max-h-[90vh] p-4 sm:p-6 overflow-hidden">
          <div
            className="relative max-h-full max-w-full w-full overflow-hidden rounded-lg bg-black"
            style={{
              aspectRatio:
                memory.width && memory.height ? `${memory.width} / ${memory.height}` : '16 / 9',
            }}
          >
            {memory.mediaType === 'video' && videoUrl ? (
              <video
                src={videoUrl}
                controls
                playsInline
                className="h-full w-full object-contain bg-black"
              />
            ) : (
              <>
                <MemoryMedia
                  memory={memory}
                  privateVaultUid={isPrivateOwned ? privateVaultUid : null}
                  className="w-full h-full"
                  showBadge={false}
                  autoCycleReel
                />
                {memory.mediaType === 'video' && videoLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white text-xs gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading video…</span>
                  </div>
                )}
              </>
            )}

            {memory.mediaType !== 'video' &&
              showFaces &&
              memory.faces.map((face) => {
                const [ymin, xmin, ymax, xmax] = face.box;
                return (
                  <div
                    key={face.id}
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      height: `${(ymax - ymin) / 10}%`,
                      width: `${(xmax - xmin) / 10}%`,
                    }}
                    className="pointer-events-none absolute border-2 border-[#60A5FA] rounded-sm"
                  >
                    <span className="absolute -top-6 left-0 rounded bg-[#1E40AF] px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap">
                      {face.label}
                    </span>
                  </div>
                );
              })}
          </div>

          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous memory"
              className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur-sm hover:bg-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next memory"
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur-sm hover:bg-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          {memory.mediaType !== 'video' && memory.faces.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFaces((v) => !v)}
              className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900"
            >
              {showFaces ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showFaces ? 'Hide faces' : `Show faces (${memory.faces.length})`}
            </button>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col max-h-[36vh] lg:max-h-[90vh] overflow-y-auto p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isPrivateOwned ? (
                <span className="inline-flex items-center gap-1 text-[#1E40AF] dark:text-[#60A5FA]">
                  <Lock className="h-3 w-3" />
                  <span>Only in your Gallery · {formatShortDate(memory.capturedAt)}</span>
                </span>
              ) : (
                <>
                  {formatShortDate(memory.capturedAt)}
                  {album ? ` · ${album.title}` : ''}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              {memory.title}
            </h2>
            {memory.location && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {memory.location}
              </p>
            )}
          </div>

          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {memory.caption || 'No story recorded for this memory yet.'}
          </p>

          {memory.tags.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400 mb-2">
                Tags
              </div>
              <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {memory.tags.map((t) => `#${t}`).join(' · ')}
              </div>
            </div>
          )}

          {(memory.cameraLabel || memory.exifSummary || memory.mood) && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              {memory.mood && <div>Mood · {memory.mood}</div>}
              {memory.cameraLabel && (
                <div className="font-mono text-[11px]">
                  {memory.cameraLabel}
                  {memory.exifSummary ? ` · ${memory.exifSummary}` : ''}
                </div>
              )}
            </div>
          )}

          {isPrivateOwned && (onToggleFavorite || onDeleteMemory) && (
            <div className="mt-auto flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              {onToggleFavorite ? (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(memory)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Heart className={`h-3.5 w-3.5 ${memory.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                  <span>{memory.isFavorite ? 'Favorited' : 'Favorite'}</span>
                </button>
              ) : (
                <span />
              )}
              {onDeleteMemory && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMemory(memory.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
