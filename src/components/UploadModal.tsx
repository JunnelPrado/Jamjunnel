import { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  HardDriveUpload,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Album, Memory, Person } from '../types';
import {
  compressImageToDataUrl,
  enhanceImageFileToHd,
  extractVideoPoster,
  saveMediaBlob,
  saveThumbnail,
} from '../lib/mediaVault';
import {
  reverseGeocodeLocation,
  searchLocations,
  type LocationSuggestion,
} from '../lib/locationApi';
import { makeId, normalizeTags, simpleChecksum } from '../utils/archive';
import { MAX_CLOUD_VIDEO_BYTES } from '../lib/firebase';
import { computeHdTargetSize, HD_VIDEO_FILTER_CLASS } from '../utils/studio';

interface UploadModalProps {
  open: boolean;
  albums: Album[];
  people: Person[];
  privateMode?: boolean;
  onClose: () => void;
  onCreated: (memory: Memory, thumbDataUrl?: string, mediaBlob?: Blob) => void | Promise<void>;
}

export function UploadModal({
  open,
  albums,
  people,
  privateMode = false,
  onClose,
  onCreated,
}: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState('Warm');
  const [capturedAt, setCapturedAt] = useState(new Date().toISOString().slice(0, 10));
  const [albumId, setAlbumId] = useState(albums[0]?.id || '');
  const [tagsText, setTagsText] = useState('');
  const [personIds, setPersonIds] = useState<string[]>(
    privateMode ? [] : people.slice(0, 2).map((p) => p.id)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hdEnabled, setHdEnabled] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaMeta, setMediaMeta] = useState<{ width: number; height: number; durationSec?: number } | null>(null);

  // Location search state
  const [locationResults, setLocationResults] = useState<LocationSuggestion[]>([]);
  const [locationMenuOpen, setLocationMenuOpen] = useState(false);
  const [locationSearching, setLocationSearching] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [selectedCoords, setSelectedCoords] = useState<{ lat: number; lon: number } | null>(null);
  const skipNextSearchRef = useRef(false);
  const locationBoxRef = useRef<HTMLDivElement | null>(null);

  // AI title suggestions state (admin upload modal)
  const [titleAiBusy, setTitleAiBusy] = useState(false);
  const [titleAiError, setTitleAiError] = useState<string | null>(null);
  const [titleAiSuggestions, setTitleAiSuggestions] = useState<string[]>([]);

  // AI caption suggestions state
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);

  // Cache compressed image / extracted video poster frame per selected File
  const previewCacheRef = useRef<{ file: File; dataUrl: string } | null>(null);

  // Live preview URL + real intrinsic media dimensions for attached photo/video
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      setMediaMeta(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setMediaMeta(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!locationMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (locationBoxRef.current && !locationBoxRef.current.contains(e.target as Node)) {
        setLocationMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [locationMenuOpen]);

  useEffect(() => {
    if (!open) return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const q = location.trim();
    if (q.length < 2) {
      setLocationResults([]);
      setLocationSearching(false);
      setLocationError(null);
      return;
    }
    if (!locationMenuOpen) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLocationSearching(true);
      setLocationError(null);
      try {
        const results = await searchLocations(q, controller.signal);
        setLocationResults(results);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setLocationError('Could not search locations right now.');
          setLocationResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLocationSearching(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [location, locationMenuOpen, open]);

  if (!open) return null;

  const togglePerson = (id: string) => {
    setPersonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSelectLocation = (item: LocationSuggestion) => {
    skipNextSearchRef.current = true;
    setLocation(item.label);
    setSelectedCoords(
      Number.isFinite(item.lat) && Number.isFinite(item.lon) && (item.lat !== 0 || item.lon !== 0)
        ? { lat: item.lat, lon: item.lon }
        : null
    );
    setLocationResults([]);
    setLocationMenuOpen(false);
    setLocationError(null);
  };

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError('Location access is not supported in this browser.');
      return;
    }
    setLocatingGps(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setSelectedCoords({ lat, lon });
        try {
          const label = await reverseGeocodeLocation(lat, lon);
          if (label) {
            skipNextSearchRef.current = true;
            setLocation(label);
            setLocationMenuOpen(false);
          } else {
            skipNextSearchRef.current = true;
            setLocation(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
            setLocationMenuOpen(false);
          }
        } catch {
          skipNextSearchRef.current = true;
          setLocation(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
          setLocationMenuOpen(false);
        } finally {
          setLocatingGps(false);
        }
      },
      (geoErr) => {
        if (geoErr?.code === 1) {
          setLocationError(
            'Browser blocked GPS access here. Allow Location in site settings (or tap Search above to pick a place on Google Maps).'
          );
        } else if (geoErr?.code === 3) {
          setLocationError('GPS timed out. Try again outdoors or search a place above.');
        } else {
          setLocationError('Could not read your GPS signal right now. Search a place above instead.');
        }
        setLocatingGps(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  const getMediaPreviewDataUrl = async (): Promise<string | undefined> => {
    if (!file) return undefined;
    if (previewCacheRef.current?.file === file) {
      return previewCacheRef.current.dataUrl;
    }
    try {
      let dataUrl: string | undefined;
      if (file.type.startsWith('image/')) {
        const preview = await compressImageToDataUrl(file, 512, 0.65);
        dataUrl = preview.dataUrl;
      } else if (file.type.startsWith('video/')) {
        const poster = await extractVideoPoster(file);
        dataUrl = poster.dataUrl;
      }
      if (dataUrl) {
        previewCacheRef.current = { file, dataUrl };
      }
      return dataUrl;
    } catch {
      return undefined;
    }
  };

  const handleSuggestTitles = async () => {
    setTitleAiBusy(true);
    setTitleAiError(null);
    try {
      const imageDataUrl = await getMediaPreviewDataUrl();
      const res = await fetch('/api/ai/suggest-titles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          fileName: file?.name,
          mediaType: file?.type.startsWith('video/') ? 'video' : 'photo',
          location,
          mood,
          tags: tagsText,
          capturedAt,
          existingTitle: title,
          caption,
          avoidTitles: titleAiSuggestions,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('AI title suggestions require the app server with Gemini configured.');
      }
      const data = (await res.json()) as { suggestions?: string[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate title suggestions right now.');
      }
      const items = Array.isArray(data.suggestions)
        ? data.suggestions.filter((s) => typeof s === 'string' && s.trim().length > 0)
        : [];
      if (items.length === 0) {
        throw new Error('No title suggestions returned. Please try again.');
      }
      setTitleAiSuggestions(items);
    } catch (err: any) {
      setTitleAiError(err?.message || 'Could not generate title suggestions right now.');
    } finally {
      setTitleAiBusy(false);
    }
  };

  const handleSuggestCaptions = async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      const imageDataUrl = await getMediaPreviewDataUrl();
      const res = await fetch('/api/ai/suggest-captions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          location,
          mood,
          tags: tagsText,
          capturedAt,
          existingCaption: caption,
          imageDataUrl,
          mediaType: file?.type.startsWith('video/') ? 'video' : 'photo',
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('AI caption suggestions require the app server with Gemini configured.');
      }
      const data = (await res.json()) as { suggestions?: string[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate caption suggestions right now.');
      }
      const items = Array.isArray(data.suggestions)
        ? data.suggestions.filter((s) => typeof s === 'string' && s.trim().length > 0)
        : [];
      if (items.length === 0) {
        throw new Error('No suggestions returned. Please try again.');
      }
      setAiSuggestions(items);
    } catch (err: any) {
      setAiError(err?.message || 'Could not generate caption suggestions right now.');
    } finally {
      setAiBusy(false);
    }
  };

  const resetForm = () => {
    setFile(null);
    setTitle('');
    setCaption('');
    setLocation('');
    setTagsText('');
    setHdEnabled(false);
    setMediaMeta(null);
    setLocationResults([]);
    setLocationMenuOpen(false);
    setLocationError(null);
    setSelectedCoords(null);
    previewCacheRef.current = null;
    setTitleAiSuggestions([]);
    setTitleAiError(null);
    setAiSuggestions([]);
    setAiError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !file) {
      setError('Provide a title or select a photo/video file.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = makeId('mem');
      const isVideo = file?.type.startsWith('video/') || false;
      let width = 1600;
      let height = 1200;
      let durationSec = 0;
      let dataUrl = '';
      let mimeType = file?.type || 'image/jpeg';
      let sizeBytes = file?.size || 1250000;
      let mediaBlobToSync: Blob | undefined;

      if (file) {
        if (isVideo) {
          const poster = await extractVideoPoster(file, { hdEnabled });
          dataUrl = poster.dataUrl;
          width = poster.width;
          height = poster.height;
          durationSec = poster.durationSec;
          await saveMediaBlob(id, file);
          await saveThumbnail(id, dataUrl);
          if (file.size <= MAX_CLOUD_VIDEO_BYTES) {
            mediaBlobToSync = file;
          }
        } else {
          const enhanced = await enhanceImageFileToHd(
            file,
            hdEnabled,
            MAX_CLOUD_VIDEO_BYTES,
            720000
          );
          dataUrl = enhanced.thumbDataUrl;
          width = enhanced.width;
          height = enhanced.height;
          if (hdEnabled && enhanced.hdBlob) {
            mimeType = 'image/jpeg';
            sizeBytes = enhanced.hdBlob.size;
            await saveMediaBlob(id, enhanced.hdBlob);
            mediaBlobToSync = enhanced.hdBlob;
          } else {
            await saveMediaBlob(id, file);
          }
          await saveThumbnail(id, dataUrl);
        }
      }

      const willUploadChunks = Boolean(mediaBlobToSync && mediaBlobToSync.size <= MAX_CLOUD_VIDEO_BYTES);
      const cameraLabel = file && hdEnabled ? (isVideo ? 'HD Video' : 'HD Photo') : undefined;
      const mergedTags = normalizeTags([
        ...tagsText.split(','),
        ...(file && hdEnabled ? ['hd'] : []),
      ]);

      const memory: Memory = {
        id,
        title: title.trim() || file?.name.replace(/\.[^.]+$/, '') || 'Untitled Memory',
        caption: caption.trim(),
        mediaType: isVideo ? 'video' : 'photo',
        mimeType,
        capturedAt,
        location: location.trim(),
        mood,
        albumId: privateMode ? null : albumId || null,
        tags: mergedTags,
        personIds: privateMode ? [] : personIds,
        faces: [],
        isFavorite: false,
        durationSec,
        sizeBytes,
        width,
        height,
        ...(cameraLabel ? { cameraLabel } : {}),
        assetKey: privateMode ? `vault:${id}` : `cloud:${id}`,
        hasCloudThumb: Boolean(dataUrl),
        hasCloudVideoChunks: willUploadChunks,
        cloudVideoChunkCount: 0,
        cloudSynced: false,
        checksum: simpleChecksum(`${id}:${title}:${sizeBytes}:${hdEnabled ? 'hd' : 'sd'}`),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

      await onCreated(memory, dataUrl || undefined, mediaBlobToSync);
      resetForm();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save memory.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close upload dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] animate-fade-in"
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
              {privateMode ? 'Post to Your Gallery' : 'Add & Publish Memory'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {privateMode
                ? 'Shows inside your Gallery when signed in with this Gmail account only. It will not appear on the main public page or in other accounts.'
                : 'Published to the archive and visible on the main public webpage.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Photo or Video Attachment
            </span>
            <button
              type="button"
              onClick={() => setHdEnabled((prev) => !prev)}
              aria-pressed={hdEnabled}
              aria-label={hdEnabled ? 'Turn HD off for attached media' : 'Turn HD on for attached media'}
              title={
                hdEnabled
                  ? 'HD is ON — enhances photo resolution & sharpness, sharpens video poster, and keeps video lossless'
                  : 'HD is OFF — click to enhance attached photo or video in HD'
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                hdEnabled
                  ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <svg
                viewBox="0 0 24 18"
                fill="none"
                aria-hidden="true"
                className="h-4 w-5 shrink-0"
              >
                <rect
                  x="1"
                  y="1"
                  width="22"
                  height="16"
                  rx="3.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
                <text
                  x="12"
                  y="12.2"
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="8.8"
                  fontWeight="700"
                  fontFamily="system-ui, -apple-system, sans-serif"
                  letterSpacing="0.02em"
                >
                  HD
                </text>
              </svg>
              <span>{hdEnabled ? 'HD On' : 'HD Off'}</span>
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-5 text-center transition-colors hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-[#60A5FA]">
            <HardDriveUpload className="h-5 w-5 text-slate-400" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {file ? file.name : 'Choose a photo or video file'}
            </div>
            <div className="text-xs text-slate-400">
              {hdEnabled
                ? 'HD active: photos upscale & sharpen up to 2400 px; videos keep original quality with HD clarity.'
                : privateMode
                ? 'Stored privately in your account and displayed only in your Gallery.'
                : 'Stored securely with automatic preview generation.'}
            </div>
            <input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const nextFile = e.target.files?.[0] || null;
                setFile(nextFile);
                previewCacheRef.current = null;
                setTitleAiSuggestions([]);
                setTitleAiError(null);
                setAiSuggestions([]);
                setAiError(null);
              }}
            />
          </label>

          {file && previewUrl && (() => {
            const isVideoFile = file.type.startsWith('video/');
            const targetDims =
              mediaMeta && !isVideoFile
                ? computeHdTargetSize(mediaMeta.width, mediaMeta.height, hdEnabled)
                : null;
            return (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                <div className="relative flex max-h-56 items-center justify-center overflow-hidden bg-black">
                  {isVideoFile ? (
                    <video
                      src={previewUrl}
                      controls
                      playsInline
                      onLoadedMetadata={(ev) => {
                        const v = ev.currentTarget;
                        if (v.videoWidth && v.videoHeight) {
                          setMediaMeta({
                            width: v.videoWidth,
                            height: v.videoHeight,
                            durationSec: Math.round(v.duration || 0),
                          });
                        }
                      }}
                      className={`max-h-56 w-full object-contain bg-black transition-[filter] duration-200 ${
                        hdEnabled ? HD_VIDEO_FILTER_CLASS : ''
                      }`}
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={file.name}
                      onLoad={(ev) => {
                        const im = ev.currentTarget;
                        if (im.naturalWidth && im.naturalHeight) {
                          setMediaMeta({
                            width: im.naturalWidth,
                            height: im.naturalHeight,
                          });
                        }
                      }}
                      className={`max-h-56 w-full object-contain bg-black transition-[filter] duration-200 ${
                        hdEnabled ? HD_VIDEO_FILTER_CLASS : ''
                      }`}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 dark:bg-slate-900 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-mono tabular-nums truncate">
                    {mediaMeta
                      ? isVideoFile
                        ? `${mediaMeta.width}×${mediaMeta.height} px${mediaMeta.durationSec ? ` · ${mediaMeta.durationSec}s` : ''}`
                        : targetDims && hdEnabled && (targetDims.width !== mediaMeta.width || targetDims.height !== mediaMeta.height)
                        ? `${mediaMeta.width}×${mediaMeta.height} → ${targetDims.width}×${targetDims.height} px`
                        : `${targetDims ? `${targetDims.width}×${targetDims.height}` : `${mediaMeta.width}×${mediaMeta.height}`} px`
                      : 'Analyzing media…'}
                  </span>
                  <span className={hdEnabled ? 'font-medium text-[#1E40AF] dark:text-[#60A5FA]' : 'text-slate-400'}>
                    {hdEnabled
                      ? isVideoFile
                        ? 'HD clarity & lossless video'
                        : 'HD sharpening & full-res sync'
                      : 'Standard quality'}
                  </span>
                </div>
              </div>
            );
          })()}

          {file && file.type.startsWith('video/') && file.size > MAX_CLOUD_VIDEO_BYTES && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              This video is over 4 MB, so its {hdEnabled ? 'HD poster image' : 'poster image'} will sync to other devices while the full video plays locally on this device. Trim or compress under 4 MB for full cross-device playback.
            </p>
          )}
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="memory-title-input"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Title
              </label>
              {!privateMode && (
                <button
                  type="button"
                  onClick={handleSuggestTitles}
                  disabled={titleAiBusy}
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] transition-colors hover:bg-blue-100 disabled:opacity-60 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD] dark:hover:bg-blue-500/20"
                >
                  {titleAiBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>{titleAiBusy ? 'Generating…' : 'Suggest with AI'}</span>
                </button>
              )}
            </div>
            <input
              id="memory-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Late Afternoon Harbor Walk"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {!privateMode && titleAiError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                {titleAiError}
              </p>
            )}
            {!privateMode && titleAiSuggestions.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-700/80 dark:bg-slate-900/60">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {file
                      ? `Inspired by your ${file.type.startsWith('video/') ? 'video' : 'photo'} — tap to use`
                      : 'Tap a title to use it'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSuggestTitles}
                      disabled={titleAiBusy}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-60 dark:text-[#60A5FA]"
                    >
                      <RefreshCw className={`h-3 w-3 ${titleAiBusy ? 'animate-spin' : ''}`} />
                      <span>More</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Hide title suggestions"
                      onClick={() => setTitleAiSuggestions([])}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {titleAiSuggestions.map((suggestion, idx) => (
                    <button
                      key={`${idx}-${suggestion.slice(0, 12)}`}
                      type="button"
                      onClick={() => {
                        setTitle(suggestion);
                        setTitleAiSuggestions([]);
                      }}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:border-[#1E40AF] hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-[#60A5FA] dark:hover:bg-blue-500/10"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Captured Date
            </label>
            <input
              type="date"
              value={capturedAt}
              onChange={(e) => setCapturedAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {!privateMode && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Album
              </label>
              <select
                value={albumId}
                onChange={(e) => setAlbumId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div ref={locationBoxRef} className="relative">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="memory-location-input"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Location
              </label>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locatingGps}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-60 dark:text-[#60A5FA]"
              >
                {locatingGps ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <LocateFixed className="h-3 w-3" />
                )}
                <span>{locatingGps ? 'Locating…' : 'Use current'}</span>
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="memory-location-input"
                type="text"
                value={location}
                autoComplete="off"
                onFocus={() => setLocationMenuOpen(true)}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setSelectedCoords(null);
                  setLocationMenuOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setLocationMenuOpen(false);
                }}
                placeholder="Search city or landmark…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-8 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {locationSearching ? (
                <Loader2 className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
              ) : location ? (
                <button
                  type="button"
                  aria-label="Clear location"
                  onClick={() => {
                    setLocation('');
                    setSelectedCoords(null);
                    setLocationResults([]);
                    setLocationError(null);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {locationMenuOpen && location.trim().length >= 2 && (locationSearching || locationResults.length > 0 || !locationError) && (
              <div
                role="listbox"
                aria-label="Location suggestions"
                className="absolute left-0 right-0 z-20 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                {locationSearching && locationResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                    Searching places…
                  </div>
                ) : locationResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                    No matching places found. You can keep what you typed.
                  </div>
                ) : (
                  locationResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      onClick={() => handleSelectLocation(item)}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1E40AF] dark:text-[#60A5FA]" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                          {item.name}
                        </div>
                        {item.subtitle && (
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}

            {locationError && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{locationError}</p>
            )}
          </div>

          <div className={privateMode ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Mood
            </label>
            <input
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {(selectedCoords || location.trim().length >= 3) && (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-200/80 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                <MapPin className="h-3 w-3 shrink-0 text-[#1E40AF] dark:text-[#60A5FA]" />
                <span className="truncate">{location.trim() || `${selectedCoords!.lat.toFixed(4)}, ${selectedCoords!.lon.toFixed(4)}`}</span>
              </span>
              <a
                href={
                  selectedCoords
                    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selectedCoords.lat},${selectedCoords.lon}`)}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.trim())}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0 dark:text-[#60A5FA]"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <iframe
              title="Location map preview"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={
                selectedCoords
                  ? `https://maps.google.com/maps?q=${encodeURIComponent(`${selectedCoords.lat},${selectedCoords.lon}`)}&z=14&output=embed`
                  : `https://maps.google.com/maps?q=${encodeURIComponent(location.trim())}&z=13&output=embed`
              }
              className="h-40 w-full border-0 bg-slate-100 dark:bg-slate-800"
            />
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="memory-caption-input"
              className="text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Caption
            </label>
            <button
              type="button"
              onClick={handleSuggestCaptions}
              disabled={aiBusy}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] transition-colors hover:bg-blue-100 disabled:opacity-60 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD] dark:hover:bg-blue-500/20"
            >
              {aiBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>{aiBusy ? 'Generating…' : 'Suggest with AI'}</span>
            </button>
          </div>
          <textarea
            id="memory-caption-input"
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Brief story behind this moment…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />

          {aiError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {aiError}
            </p>
          )}

          {aiSuggestions.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-700/80 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Tap a caption to use it
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSuggestCaptions}
                    disabled={aiBusy}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E40AF] hover:underline disabled:opacity-60 dark:text-[#60A5FA]"
                  >
                    <RefreshCw className={`h-3 w-3 ${aiBusy ? 'animate-spin' : ''}`} />
                    <span>More</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Hide caption suggestions"
                    onClick={() => setAiSuggestions([])}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                {aiSuggestions.map((suggestion, idx) => (
                  <button
                    key={`${idx}-${suggestion.slice(0, 12)}`}
                    type="button"
                    onClick={() => {
                      setCaption(suggestion);
                      setAiSuggestions([]);
                    }}
                    className="block w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:border-[#1E40AF] hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-[#60A5FA] dark:hover:bg-blue-500/10"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Tags (comma separated)
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="travel, sunset, candid"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        {!privateMode && (
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Featured People
            </div>
            <div className="flex flex-wrap gap-2">
              {people.map((p) => {
                const active = personIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePerson(p.id)}
                    className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
          >
            {saving
              ? 'Saving…'
              : privateMode
              ? 'Post Privately'
              : 'Publish Memory'}
          </button>
        </div>
      </form>
    </div>
  );
}
