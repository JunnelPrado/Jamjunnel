import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Heart,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { Album, Memory } from '../types';
import { formatShortDate } from '../utils/archive';
import { HD_VIDEO_FILTER_CLASS, isHdMemory } from '../utils/studio';
import { loadMediaBlob } from '../lib/mediaVault';
import { loadPublicVideoUrl, loadUserPrivateVideoUrl } from '../lib/firebase';
import { MemoryMedia } from './MemoryMedia';
import { SoundtrackPlayer } from './SoundtrackPlayer';

interface PublicLightboxModalProps {
  memory: Memory | null;
  albums: Album[];
  privateVaultUid?: string | null;
  isPrivateOwned?: boolean;
  onToggleFavorite?: (memory: Memory) => void;
  onDeleteMemory?: (memoryId: string) => void;
  onEditInStudio?: (memory: Memory) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function getNativeFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement || doc.webkitFullscreenElement || null;
}

function exitNativeFullscreen() {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  if (!getNativeFullscreenElement()) return;
  try {
    const result = doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.();
    if (result && typeof result.catch === 'function') {
      result.catch(() => {});
    }
  } catch {
    // Ignore fullscreen exit errors in restricted iframes/browsers
  }
}

export function PublicLightboxModal({
  memory,
  albums,
  privateVaultUid = null,
  isPrivateOwned = false,
  onToggleFavorite,
  onDeleteMemory,
  onEditInStudio,
  onClose,
  onPrev,
  onNext,
}: PublicLightboxModalProps) {
  const [showFaces, setShowFaces] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [hdImageUrl, setHdImageUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const enteredNativeRef = useRef(false);

  const openFullscreen = useCallback(() => {
    setIsFullscreen(true);
    if (typeof document === 'undefined') return;
    const root = document.documentElement as FullscreenElement;
    if (getNativeFullscreenElement()) {
      enteredNativeRef.current = true;
      return;
    }
    try {
      const request = root.requestFullscreen?.() ?? root.webkitRequestFullscreen?.();
      if (request && typeof request.then === 'function') {
        request
          .then(() => {
            enteredNativeRef.current = true;
          })
          .catch(() => {
            enteredNativeRef.current = false;
          });
      }
    } catch {
      enteredNativeRef.current = false;
    }
  }, []);

  const exitFullscreen = useCallback(() => {
    setIsFullscreen(false);
    if (enteredNativeRef.current || getNativeFullscreenElement()) {
      enteredNativeRef.current = false;
      exitNativeFullscreen();
    }
  }, []);

  const handleClose = useCallback(() => {
    exitFullscreen();
    onClose();
  }, [exitFullscreen, onClose]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const activeEl = getNativeFullscreenElement();
      if (activeEl) {
        enteredNativeRef.current = true;
      } else if (enteredNativeRef.current) {
        enteredNativeRef.current = false;
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
    };
  }, []);

  useEffect(() => {
    if (!memory) {
      setIsFullscreen(false);
      if (enteredNativeRef.current || getNativeFullscreenElement()) {
        enteredNativeRef.current = false;
        exitNativeFullscreen();
      }
    }
  }, [memory]);

  useEffect(() => {
    return () => {
      if (enteredNativeRef.current || getNativeFullscreenElement()) {
        enteredNativeRef.current = false;
        exitNativeFullscreen();
      }
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        exitFullscreen();
      } else if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        e.stopPropagation();
        onPrev();
      } else if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        e.stopPropagation();
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyCapture, true);
    return () => window.removeEventListener('keydown', onKeyCapture, true);
  }, [isFullscreen, exitFullscreen, onPrev, onNext]);

  useEffect(() => {
    let active = true;
    let revokeUrl: string | null = null;
    setVideoUrl(null);
    setHdImageUrl(null);
    setVideoLoading(false);

    if (!memory || memory.isMotionReel) {
      return;
    }

    const resolveMedia = async () => {
      if (memory.mediaType === 'video') {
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
            const cloudUrl =
              isPrivateOwned && privateVaultUid
                ? await loadUserPrivateVideoUrl(
                    privateVaultUid,
                    memory.id,
                    memory.cloudVideoChunkCount || 0,
                    memory.mimeType
                  )
                : await loadPublicVideoUrl(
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
        return;
      }

      // Photo: seamlessly upgrade to full-resolution HD blob when saved locally or in cloud chunks
      const localPhotoBlob = await loadMediaBlob(memory.id);
      if (!active) return;
      if (localPhotoBlob && localPhotoBlob.type.startsWith('image/')) {
        const url = URL.createObjectURL(localPhotoBlob);
        revokeUrl = url;
        setHdImageUrl(url);
        return;
      }
      if (memory.hasCloudVideoChunks && (memory.cloudVideoChunkCount || 0) > 0) {
        const cloudUrl =
          isPrivateOwned && privateVaultUid
            ? await loadUserPrivateVideoUrl(
                privateVaultUid,
                memory.id,
                memory.cloudVideoChunkCount || 0,
                memory.mimeType || 'image/jpeg'
              )
            : await loadPublicVideoUrl(
                memory.id,
                memory.cloudVideoChunkCount || 0,
                memory.mimeType || 'image/jpeg'
              );
        if (active && cloudUrl) {
          setHdImageUrl(cloudUrl);
        }
      }
    };

    void resolveMedia();

    return () => {
      active = false;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [memory, isPrivateOwned, privateVaultUid]);

  if (!memory) return null;

  const album = memory.albumId ? albums.find((a) => a.id === memory.albumId) : null;
  const isVideo = memory.mediaType === 'video';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close memory viewer"
        onClick={handleClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-label={memory.title}
        className={`relative z-10 grid w-full max-w-5xl max-h-[90vh] grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] ${
          isFullscreen ? '' : 'overflow-hidden animate-modal-in'
        }`}
      >
        <div
          className={
            isFullscreen
              ? 'fixed inset-0 z-[70] flex flex-col bg-black'
              : 'relative lg:col-span-8 bg-slate-950 flex items-center justify-center min-h-[260px] max-h-[54vh] lg:max-h-[90vh] p-4 sm:p-6 overflow-hidden'
          }
        >
          {isFullscreen && (
            <div className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/90 px-4 py-3 text-white">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{memory.title}</div>
                <div className="text-[11px] text-slate-400">
                  {formatShortDate(memory.capturedAt)}
                  {album ? ` · ${album.title}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={exitFullscreen}
                aria-label="Exit full screen"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 transition-colors"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Exit full screen</span>
              </button>
            </div>
          )}

          <div
            className={
              isFullscreen
                ? 'relative flex flex-1 min-h-0 w-full items-center justify-center p-2 sm:p-4 overflow-hidden'
                : 'relative max-h-full max-w-full w-full overflow-hidden rounded-lg bg-black'
            }
            style={
              isFullscreen
                ? undefined
                : {
                    aspectRatio:
                      memory.width && memory.height
                        ? `${memory.width} / ${memory.height}`
                        : '16 / 9',
                  }
            }
          >
            {isVideo && videoUrl ? (
              <video
                src={videoUrl}
                controls
                playsInline
                className={`h-full w-full object-contain bg-black ${
                  isHdMemory(memory) ? HD_VIDEO_FILTER_CLASS : ''
                }`}
              />
            ) : (
              <>
                {!isVideo && hdImageUrl ? (
                  <img
                    src={hdImageUrl}
                    alt={memory.title}
                    className={`h-full w-full bg-black ${isFullscreen ? 'object-contain' : 'object-cover'}`}
                  />
                ) : (
                  <MemoryMedia
                    memory={memory}
                    privateVaultUid={isPrivateOwned ? privateVaultUid : null}
                    className={isFullscreen ? 'w-full h-full bg-black' : 'w-full h-full'}
                    showBadge={false}
                    autoCycleReel
                    fit={isFullscreen ? 'contain' : 'cover'}
                  />
                )}
                {!isVideo && !isFullscreen && (
                  <button
                    type="button"
                    onClick={openFullscreen}
                    aria-label="View image in full screen"
                    className="absolute inset-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                  />
                )}
                {isVideo && videoLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white text-xs gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading video…</span>
                  </div>
                )}
              </>
            )}

            {!isFullscreen &&
              !isVideo &&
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

          {!isFullscreen && (
            <button
              type="button"
              onClick={openFullscreen}
              aria-label="Full screen"
              className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900 transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Full screen</span>
            </button>
          )}

          {onPrev && (
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous memory"
              className={`absolute left-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-white backdrop-blur-sm transition-colors ${
                isFullscreen
                  ? 'bg-black/65 border border-white/15 hover:bg-black/85'
                  : 'bg-slate-950/70 hover:bg-slate-900'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label="Next memory"
              className={`absolute right-3 top-1/2 z-20 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-white backdrop-blur-sm transition-colors ${
                isFullscreen
                  ? 'bg-black/65 border border-white/15 hover:bg-black/85'
                  : 'bg-slate-950/70 hover:bg-slate-900'
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          {!isFullscreen && !isVideo && memory.faces.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFaces((v) => !v)}
              className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900"
            >
              {showFaces ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showFaces ? 'Hide faces' : `Show faces (${memory.faces.length})`}
            </button>
          )}

          {isFullscreen && memory.soundtrack && (
            <div className="relative z-20 shrink-0 border-t border-white/10 bg-black/90 px-4 py-2.5">
              <div className="mx-auto max-w-md">
                <SoundtrackPlayer soundtrack={memory.soundtrack} compact darkSurface />
              </div>
            </div>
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
              onClick={handleClose}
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

          {!isFullscreen && memory.soundtrack && (
            <div className="pt-1">
              <SoundtrackPlayer soundtrack={memory.soundtrack} compact />
            </div>
          )}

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

          {isPrivateOwned && (onToggleFavorite || onDeleteMemory || (onEditInStudio && !isVideo)) && (
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(memory)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Heart className={`h-3.5 w-3.5 ${memory.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
                    <span>{memory.isFavorite ? 'Favorited' : 'Favorite'}</span>
                  </button>
                )}
                {onEditInStudio && !isVideo && (
                  <button
                    type="button"
                    onClick={() => {
                      onEditInStudio(memory);
                      handleClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E40AF]/30 bg-[#1E40AF]/10 px-3 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-[#1E40AF]/15 dark:border-[#60A5FA]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD]"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>Edit in Studio</span>
                  </button>
                )}
              </div>
              {onDeleteMemory && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMemory(memory.id);
                    handleClose();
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
