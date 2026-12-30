import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Download,
  Eraser,
  ExternalLink,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Lock,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import type { Album, Memory, MemorySoundtrack, Person } from '../types';
import {
  ASPECT_RATIO_DIMENSIONS,
  ASIA_MUSIC_REGIONS,
  buildCssFilterString,
  canUseStudio,
  COLLAGE_LAYOUTS,
  computeCollageRects,
  computeUnsharpMask,
  DEFAULT_ADJUSTMENTS,
  FILTER_PRESETS,
  getCanvasDimensions,
  getHdCameraLabel,
  getHdUploadConfig,
  getLayoutSlotCount,
  sanitizeSoundtrack,
  validateStudioPostPayload,
  type AspectRatioId,
  type CollageLayoutId,
  type FilterPresetId,
  type ImageAdjustments,
  type StudioMode,
} from '../utils/studio';
import {
  countMaskedPixels,
  dilateMask,
  inpaintMaskedRegion,
  stampLineOnMask,
} from '../utils/objectRemover';
import { makeId, normalizeTags, resolveAssetKey, simpleChecksum } from '../utils/archive';
import { compressImageToDataUrl, loadThumbnail } from '../lib/mediaVault';
import {
  loadPublicThumbnail,
  loadUserPrivateThumbnail,
  MAX_CLOUD_VIDEO_BYTES,
} from '../lib/firebase';
import { SoundtrackPlayer } from './SoundtrackPlayer';

interface StudioSlot {
  id: string;
  src: string;
  label: string;
  zoom: number;
  offsetX: number; // -1..1
  offsetY: number; // -1..1
}

type OverlayFont = 'display' | 'sans' | 'mono';
type OverlayBoxStyle = 'none' | 'dark' | 'light';

interface TextOverlay {
  id: string;
  text: string;
  x: number; // 0..1
  y: number; // 0..1
  size: number; // px relative to 1080 base width
  color: string;
  font: OverlayFont;
  boxStyle: OverlayBoxStyle;
  align: 'left' | 'center' | 'right';
}

type StampShape = 'heart' | 'star' | 'sparkle' | 'pin' | 'frame';

interface StampOverlay {
  id: string;
  shape: StampShape;
  x: number; // 0..1
  y: number; // 0..1
  size: number; // px relative to 1080 base width
  color: string;
}

interface StudioSnapshot {
  layout: CollageLayoutId;
  aspectRatio: AspectRatioId;
  gap: number;
  radius: number;
  bgColor: string;
  slots: StudioSlot[];
  adjustments: ImageAdjustments;
  textOverlays: TextOverlay[];
  stamps: StampOverlay[];
}

interface MusicTrackCandidate extends MemorySoundtrack {
  key: string;
}

type StudioTab = 'layout' | 'adjust' | 'text' | 'erase' | 'music' | 'post';

interface StudioViewProps {
  memories: Memory[];
  albums: Album[];
  people: Person[];
  isAuthorizedAdmin: boolean;
  isSignedIn?: boolean;
  mode?: StudioMode;
  privateVaultUid?: string | null;
  seedMemory?: Memory | null;
  onClearSeed?: () => void;
  onOpenLogin: () => void;
  onPublish: (memory: Memory, thumbDataUrl: string, hdBlob?: Blob) => Promise<void>;
  onViewPublicSite: () => void;
  onBack?: () => void;
}

const BG_SWATCHES = [
  { hex: '#FFFFFF', label: 'Pure White' },
  { hex: '#F6F4EF', label: 'Warm Paper' },
  { hex: '#E5E7EB', label: 'Mist Gray' },
  { hex: '#0B0F17', label: 'Obsidian' },
  { hex: '#1E3A5F', label: 'Coastal Navy' },
  { hex: '#F3E8E2', label: 'Soft Sand' },
];

const TEXT_COLORS = ['#FFFFFF', '#0F172A', '#FEF3C7', '#93C5FD', '#FCA5A5', '#D1FAE5'];

const STAMP_ITEMS: Array<{ shape: StampShape; label: string }> = [
  { shape: 'heart', label: 'Heart' },
  { shape: 'star', label: 'Star' },
  { shape: 'sparkle', label: 'Sparkle' },
  { shape: 'pin', label: 'Location Pin' },
  { shape: 'frame', label: 'Hairline Frame' },
];

const INITIAL_SNAPSHOT: StudioSnapshot = {
  layout: 'single',
  aspectRatio: '4:3',
  gap: 16,
  radius: 14,
  bgColor: '#FFFFFF',
  slots: [],
  adjustments: DEFAULT_ADJUSTMENTS,
  textOverlays: [],
  stamps: [],
};

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawStampShape(
  ctx: CanvasRenderingContext2D,
  stamp: StampOverlay,
  canvasW: number,
  canvasH: number
) {
  const scale = canvasW / 1080;
  const cx = stamp.x * canvasW;
  const cy = stamp.y * canvasH;
  const sz = Math.max(18, stamp.size * scale);

  ctx.save();
  ctx.fillStyle = stamp.color;
  ctx.strokeStyle = stamp.color;

  if (stamp.shape === 'frame') {
    const pad = Math.max(16, sz * 0.65);
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.globalAlpha = 0.85;
    ctx.strokeRect(pad, pad, canvasW - pad * 2, canvasH - pad * 2);
    ctx.restore();
    return;
  }

  ctx.translate(cx, cy);
  if (stamp.shape === 'heart') {
    const s = sz * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.72);
    ctx.bezierCurveTo(-s * 1.25, s * 0.05, -s * 1.05, -s * 0.95, 0, -s * 0.3);
    ctx.bezierCurveTo(s * 1.05, -s * 0.95, s * 1.25, s * 0.05, 0, s * 0.72);
    ctx.fill();
  } else if (stamp.shape === 'star') {
    const outer = sz * 0.55;
    const inner = sz * 0.24;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outer : inner;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (stamp.shape === 'sparkle') {
    const outer = sz * 0.58;
    const inner = sz * 0.16;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outer : inner;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (stamp.shape === 'pin') {
    const r = sz * 0.34;
    ctx.beginPath();
    ctx.arc(0, -r * 0.45, r, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineTo(0, sz * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = stamp.color.toLowerCase() === '#ffffff' ? '#0F172A' : '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -r * 0.45, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function LayoutWireframe({ id }: { id: CollageLayoutId }) {
  const rects = computeCollageRects(id, 44, 34, 3);
  return (
    <svg viewBox="0 0 44 34" className="h-7 w-9 shrink-0" aria-hidden="true">
      {rects.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.w}
          height={r.h}
          rx={2}
          transform={
            r.rotationDeg
              ? `rotate(${r.rotationDeg} ${r.x + r.w / 2} ${r.y + r.h / 2})`
              : undefined
          }
          className="fill-current opacity-80"
        />
      ))}
    </svg>
  );
}

export function StudioView({
  memories,
  albums,
  people,
  isAuthorizedAdmin,
  isSignedIn = false,
  mode = 'admin',
  privateVaultUid = null,
  seedMemory = null,
  onClearSeed,
  onOpenLogin,
  onPublish,
  onViewPublicSite,
  onBack,
}: StudioViewProps) {
  const isPrivateMode = mode === 'private';
  const hasStudioAccess = canUseStudio(isAuthorizedAdmin, isSignedIn, mode);

  const [state, setState] = useState<StudioSnapshot>(INITIAL_SNAPSHOT);
  const [history, setHistory] = useState<StudioSnapshot[]>([]);
  const [future, setFuture] = useState<StudioSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<StudioTab>('layout');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [selectedStampId, setSelectedStampId] = useState<string | null>(null);
  const [archivePickerOpen, setArchivePickerOpen] = useState(false);
  const [hdEnabled, setHdEnabled] = useState(false);

  // Loaded HTMLImageElement cache by src
  const [imgCache, setImgCache] = useState<Record<string, HTMLImageElement>>({});
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const eraseMaskRef = useRef<{
    slotId: string;
    src: string;
    width: number;
    height: number;
    mask: Uint8Array;
  } | null>(null);
  const eraseStrokeRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const dragRef = useRef<{
    kind: 'text' | 'stamp' | 'slot';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Background people & object remover state
  const [eraseTool, setEraseTool] = useState<'paint' | 'unmask'>('paint');
  const [brushSize, setBrushSize] = useState(34);
  const [eraseDilation, setEraseDilation] = useState(3);
  const [maskPixelCount, setMaskPixelCount] = useState(0);
  const [eraseBusy, setEraseBusy] = useState(false);
  const [eraseStatus, setEraseStatus] = useState<string | null>(null);
  const [eraseError, setEraseError] = useState<string | null>(null);
  const [eraseCompareSlot, setEraseCompareSlot] = useState<{
    slotId: string;
    originalSrc: string;
    cleanedSrc: string;
  } | null>(null);
  const [showingOriginal, setShowingOriginal] = useState(false);

  // Post metadata
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState('Warm');
  const [capturedAt, setCapturedAt] = useState(new Date().toISOString().slice(0, 10));
  const [albumId, setAlbumId] = useState(albums[0]?.id || '');
  const [tagsText, setTagsText] = useState('collage, studio');
  const [personIds, setPersonIds] = useState<string[]>(people.slice(0, 2).map((p) => p.id));

  // AI title / caption state
  const [titleAiBusy, setTitleAiBusy] = useState(false);
  const [titleAiError, setTitleAiError] = useState<string | null>(null);
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [captionAiBusy, setCaptionAiBusy] = useState(false);
  const [captionAiError, setCaptionAiError] = useState<string | null>(null);
  const [captionSuggestions, setCaptionSuggestions] = useState<string[]>([]);

  // Music state (Latest & Viral Asia)
  const [soundtrack, setSoundtrack] = useState<MemorySoundtrack | null>(null);
  const [musicRegion, setMusicRegion] = useState<string>(ASIA_MUSIC_REGIONS[0]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [musicSuggestions, setMusicSuggestions] = useState<MusicTrackCandidate[]>([]);
  const [musicSources, setMusicSources] = useState<Array<{ url: string; title?: string }>>([]);
  const [musicSearch, setMusicSearch] = useState('');
  const [searchResults, setSearchResults] = useState<MusicTrackCandidate[]>([]);
  const [searchingMusic, setSearchingMusic] = useState(false);
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);
  const autoSuggestedForCountRef = useRef<number>(0);

  // Publishing state
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState<string | null>(null);

  const commit = useCallback((updater: (prev: StudioSnapshot) => StudioSnapshot) => {
    setState((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [state, ...f.slice(0, 24)]);
    setState(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-24), state]);
    setState(next);
  };

  // Load seed memory if opened via "Edit in Studio"
  useEffect(() => {
    if (!seedMemory || !hasStudioAccess) return;
    let cancelled = false;
    (async () => {
      const direct = resolveAssetKey(seedMemory.assetKey, seedMemory.id);
      let src = direct;
      if (!src) {
        if (isPrivateMode && privateVaultUid) {
          src =
            (await loadUserPrivateThumbnail(privateVaultUid, seedMemory.id)) ||
            (await loadThumbnail(seedMemory.id)) ||
            '';
        } else {
          src =
            (await loadThumbnail(seedMemory.id)) ||
            (await loadPublicThumbnail(seedMemory.id)) ||
            '';
        }
      }
      if (cancelled || !src) return;
      commit((prev) => ({
        ...prev,
        layout: 'single',
        slots: [{ id: makeId('slot'), src, label: seedMemory.title, zoom: 1, offsetX: 0, offsetY: 0 }],
      }));
      setTitle(seedMemory.title ? `${seedMemory.title} (Edit)` : '');
      setCaption(seedMemory.caption || '');
      setLocation(seedMemory.location || '');
      setMood(seedMemory.mood || 'Warm');
      setAlbumId(isPrivateMode ? '' : seedMemory.albumId || albums[0]?.id || '');
      setTagsText((seedMemory.tags || []).join(', '));
      setPersonIds(isPrivateMode ? [] : seedMemory.personIds || []);
      if (seedMemory.soundtrack) setSoundtrack(sanitizeSoundtrack(seedMemory.soundtrack));
      setSelectedSlotIdx(0);
      setEraseCompareSlot(null);
      setShowingOriginal(false);
      onClearSeed?.();
    })();
    return () => {
      cancelled = true;
    };
  }, [seedMemory, hasStudioAccess, isPrivateMode, privateVaultUid, albums, commit, onClearSeed]);

  // Keep HTMLImageElement cache synced with slots
  useEffect(() => {
    const needed = state.slots.map((s) => s.src).filter((s) => s && !imgCache[s]);
    if (needed.length === 0) return;
    needed.forEach((src) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        setImgCache((prev) => (prev[src] ? prev : { ...prev, [src]: img }));
      };
      img.src = src;
    });
  }, [state.slots, imgCache]);

  // Stop audition preview when leaving Studio
  useEffect(() => {
    return () => {
      auditionAudioRef.current?.pause();
    };
  }, []);

  const maxSlots = getLayoutSlotCount(state.layout);
  const resMultiplier = hdEnabled ? 2 : 1;
  const canvasDims = useMemo(
    () => getCanvasDimensions(state.aspectRatio, hdEnabled),
    [state.aspectRatio, hdEnabled]
  );
  const slotRects = useMemo(
    () =>
      computeCollageRects(
        state.layout,
        canvasDims.width,
        canvasDims.height,
        state.gap * resMultiplier
      ),
    [state.layout, canvasDims.width, canvasDims.height, state.gap, resMultiplier]
  );

  // Render live HTML5 Canvas
  const drawCanvas = useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      scaleFactor = 1,
      opts?: { applySharpen?: boolean }
    ) => {
      const w = Math.max(1, Math.round(canvasDims.width * scaleFactor));
      const h = Math.max(1, Math.round(canvasDims.height * scaleFactor));
      if (targetCanvas.width !== w) targetCanvas.width = w;
      if (targetCanvas.height !== h) targetCanvas.height = h;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      const visualScale = scaleFactor * resMultiplier;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = hdEnabled ? 'high' : 'medium';

      ctx.save();
      ctx.fillStyle = state.bgColor;
      ctx.fillRect(0, 0, w, h);

      const rects = computeCollageRects(state.layout, w, h, state.gap * visualScale);
      const filterStr = buildCssFilterString(state.adjustments, hdEnabled);

      rects.forEach((rect, idx) => {
        const slot = state.slots[idx];
        const cornerR = Math.min(state.radius * visualScale, rect.w / 2, rect.h / 2);

        ctx.save();
        if (rect.rotationDeg) {
          ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
          ctx.rotate((rect.rotationDeg * Math.PI) / 180);
          ctx.translate(-(rect.x + rect.w / 2), -(rect.y + rect.h / 2));
        }

        if (rect.polaroidFrame) {
          ctx.save();
          ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
          ctx.shadowBlur = 24 * visualScale;
          ctx.shadowOffsetY = 10 * visualScale;
          ctx.fillStyle = '#FFFFFF';
          drawRoundedRectPath(ctx, rect.x, rect.y, rect.w, rect.h, Math.max(4, cornerR * 0.4));
          ctx.fill();
          ctx.restore();
        }

        const padX = rect.polaroidFrame ? 16 * visualScale : 0;
        const padTop = rect.polaroidFrame ? 16 * visualScale : 0;
        const padBottom = rect.polaroidFrame ? 52 * visualScale : 0;
        const fx = rect.x + padX;
        const fy = rect.y + padTop;
        const fw = Math.max(10, rect.w - padX * 2);
        const fh = Math.max(10, rect.h - padTop - padBottom);

        drawRoundedRectPath(ctx, fx, fy, fw, fh, rect.polaroidFrame ? 4 : cornerR);
        ctx.clip();

        if (slot && imgCache[slot.src]) {
          const img = imgCache[slot.src];
          ctx.save();
          ctx.translate(fx + fw / 2, fy + fh / 2);
          if (state.adjustments.rotateDeg) {
            ctx.rotate((state.adjustments.rotateDeg * Math.PI) / 180);
          }
          ctx.scale(
            state.adjustments.flipH ? -1 : 1,
            state.adjustments.flipV ? -1 : 1
          );
          ctx.filter = filterStr;

          const coverScale = Math.max(fw / img.naturalWidth, fh / img.naturalHeight) * slot.zoom;
          const dw = img.naturalWidth * coverScale;
          const dh = img.naturalHeight * coverScale;
          const maxShiftX = Math.max(0, (dw - fw) / 2);
          const maxShiftY = Math.max(0, (dh - fh) / 2);
          const dx = -dw / 2 + slot.offsetX * maxShiftX;
          const dy = -dh / 2 + slot.offsetY * maxShiftY;
          ctx.drawImage(img, dx, dy, dw, dh);
          ctx.restore();
        } else {
          ctx.fillStyle = state.bgColor.toLowerCase() === '#0b0f17' ? '#1E293B' : '#E2E8F0';
          ctx.fillRect(fx, fy, fw, fh);
          ctx.fillStyle = state.bgColor.toLowerCase() === '#0b0f17' ? '#94A3B8' : '#64748B';
          ctx.font = `600 ${Math.round(24 * visualScale)}px "Plus Jakarta Sans", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`Slot ${idx + 1}`, fx + fw / 2, fy + fh / 2);
        }

        ctx.restore();
      });

      // Vignette overlay across whole composition
      if (state.adjustments.vignette > 0 && state.slots.length > 0) {
        const strength = Math.min(0.8, state.adjustments.vignette / 120);
        const grad = ctx.createRadialGradient(
          w / 2,
          h / 2,
          Math.min(w, h) * 0.25,
          w / 2,
          h / 2,
          Math.hypot(w, h) * 0.56
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${strength.toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Vector stamps
      state.stamps.forEach((stamp) => drawStampShape(ctx, stamp, w, h));

      // Text overlays
      const textScale = w / 1080;
      state.textOverlays.forEach((layer) => {
        if (!layer.text.trim()) return;
        const fontSize = Math.max(14, Math.round(layer.size * textScale));
        const fontFamily =
          layer.font === 'display'
            ? '"Fraunces", Georgia, serif'
            : layer.font === 'mono'
            ? '"JetBrains Mono", monospace'
            : '"Plus Jakarta Sans", system-ui, sans-serif';
        ctx.save();
        ctx.font = `600 ${fontSize}px ${fontFamily}`;
        ctx.textAlign = layer.align;
        ctx.textBaseline = 'middle';
        const lines = layer.text.split('\n');
        const lineHeight = fontSize * 1.24;
        const tx = layer.x * w;
        const ty = layer.y * h;
        const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 20);
        const blockH = lines.length * lineHeight;

        if (layer.boxStyle !== 'none') {
          const padX = fontSize * 0.55;
          const padY = fontSize * 0.3;
          let bx = tx - maxLineW / 2 - padX;
          if (layer.align === 'left') bx = tx - padX;
          if (layer.align === 'right') bx = tx - maxLineW - padX;
          const by = ty - blockH / 2 - padY;
          ctx.fillStyle =
            layer.boxStyle === 'dark' ? 'rgba(11, 15, 23, 0.72)' : 'rgba(255, 255, 255, 0.88)';
          drawRoundedRectPath(ctx, bx, by, maxLineW + padX * 2, blockH + padY * 2, fontSize * 0.25);
          ctx.fill();
        } else {
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 10 * textScale;
          ctx.shadowOffsetY = 2 * textScale;
        }

        ctx.fillStyle = layer.color;
        lines.forEach((line, idx) => {
          const ly = ty - ((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
          ctx.fillText(line, tx, ly);
        });
        ctx.restore();
      });

      ctx.restore();

      // Unsharp-mask edge sharpening pass when HD mode is enabled
      if (opts?.applySharpen && hdEnabled && state.slots.length > 0 && w >= 3 && h >= 3) {
        try {
          const imgData = ctx.getImageData(0, 0, w, h);
          const sharpened = computeUnsharpMask(imgData.data, w, h, 0.35);
          ctx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), w, h), 0, 0);
        } catch {
          // Skip pixel pass safely if an image source taints canvas readback
        }
      }
    },
    [canvasDims, state, imgCache, hdEnabled, resMultiplier]
  );

  useEffect(() => {
    if (canvasRef.current) {
      drawCanvas(canvasRef.current, 1, {
        applySharpen: hdEnabled && dragRef.current === null,
      });
    }
  }, [drawCanvas, hdEnabled]);

  const exportCanvasDataUrl = useCallback(
    (mime: 'image/jpeg' | 'image/png' = 'image/jpeg', maxChars = 720000): string => {
      const offscreen = document.createElement('canvas');
      if (mime === 'image/png') {
        drawCanvas(offscreen, 1, { applySharpen: hdEnabled });
        return offscreen.toDataURL('image/png');
      }
      drawCanvas(offscreen, 1, { applySharpen: hdEnabled });
      const qualities = hdEnabled ? [0.9, 0.84, 0.78, 0.72, 0.66] : [0.82, 0.68];
      let out = offscreen.toDataURL('image/jpeg', qualities[0]);
      for (let i = 1; i < qualities.length && out.length > maxChars; i++) {
        out = offscreen.toDataURL('image/jpeg', qualities[i]);
      }
      if (out.length > maxChars) {
        const downscale = hdEnabled ? 0.55 : 0.78;
        drawCanvas(offscreen, downscale, { applySharpen: false });
        out = offscreen.toDataURL('image/jpeg', 0.72);
        if (out.length > maxChars) {
          out = offscreen.toDataURL('image/jpeg', 0.62);
        }
      }
      return out;
    },
    [drawCanvas, hdEnabled]
  );

  const exportHdBlob = useCallback(async (): Promise<Blob | undefined> => {
    if (!hdEnabled || state.slots.length === 0) return undefined;
    const offscreen = document.createElement('canvas');
    drawCanvas(offscreen, 1, { applySharpen: true });
    const encode = (quality: number) =>
      new Promise<Blob | null>((resolve) =>
        offscreen.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
      );
    let blob = await encode(0.92);
    if (blob && blob.size > MAX_CLOUD_VIDEO_BYTES) {
      blob = await encode(0.84);
    }
    if (blob && blob.size > MAX_CLOUD_VIDEO_BYTES) {
      blob = await encode(0.75);
    }
    return blob && blob.size <= MAX_CLOUD_VIDEO_BYTES ? blob : undefined;
  }, [drawCanvas, hdEnabled, state.slots.length]);

  // Add uploaded photos from device
  const handleAddFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const { maxSide, quality } = getHdUploadConfig(hdEnabled);
    const loaded: StudioSlot[] = [];
    for (const f of files.slice(0, 4)) {
      try {
        const compressed = await compressImageToDataUrl(f, maxSide, quality);
        loaded.push({
          id: makeId('slot'),
          src: compressed.dataUrl,
          label: f.name.replace(/\.[^.]+$/, '').slice(0, 60),
          zoom: 1,
          offsetX: 0,
          offsetY: 0,
        });
      } catch {
        // skip unreadable file
      }
    }
    if (loaded.length === 0) return;
    commit((prev) => {
      const total = [...prev.slots, ...loaded].slice(0, 4);
      let nextLayout = prev.layout;
      if (prev.layout === 'single' && total.length === 2) nextLayout = 'split-v';
      if (total.length === 3 && getLayoutSlotCount(prev.layout) < 3) nextLayout = 'grid-3-left';
      if (total.length >= 4 && getLayoutSlotCount(prev.layout) < 4) nextLayout = 'grid-4';
      return { ...prev, layout: nextLayout, slots: total };
    });
    setSelectedSlotIdx(0);
    setPublishedSuccess(null);
  };

  // Add existing archive memory photo into studio
  const handleAddArchiveMemory = async (mem: Memory) => {
    let src = resolveAssetKey(mem.assetKey, mem.id);
    if (!src) {
      if (isPrivateMode && privateVaultUid) {
        src =
          (await loadUserPrivateThumbnail(privateVaultUid, mem.id)) ||
          (await loadThumbnail(mem.id)) ||
          '';
      } else {
        src = (await loadThumbnail(mem.id)) || (await loadPublicThumbnail(mem.id)) || '';
      }
    }
    if (!src) return;
    commit((prev) => {
      const nextSlots = [
        ...prev.slots,
        { id: makeId('slot'), src, label: mem.title, zoom: 1, offsetX: 0, offsetY: 0 },
      ].slice(0, 4);
      let nextLayout = prev.layout;
      if (prev.layout === 'single' && nextSlots.length === 2) nextLayout = 'split-v';
      if (nextSlots.length === 3 && getLayoutSlotCount(prev.layout) < 3) nextLayout = 'grid-3-left';
      if (nextSlots.length >= 4 && getLayoutSlotCount(prev.layout) < 4) nextLayout = 'grid-4';
      return { ...prev, layout: nextLayout, slots: nextSlots };
    });
    setArchivePickerOpen(false);
    setPublishedSuccess(null);
  };

  const handleSwapSlot = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= state.slots.length) return;
    commit((prev) => {
      const arr = [...prev.slots];
      const temp = arr[idx];
      arr[idx] = arr[target];
      arr[target] = temp;
      return { ...prev, slots: arr };
    });
    setSelectedSlotIdx(target);
  };

  // Canvas pointer dragging (text overlay, stamp, or slot photo pan)
  const getCanvasNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { nx, ny } = getCanvasNormPoint(e);
    if (selectedTextId) {
      const layer = state.textOverlays.find((l) => l.id === selectedTextId);
      if (layer && Math.hypot(layer.x - nx, layer.y - ny) < 0.18) {
        dragRef.current = {
          kind: 'text',
          id: layer.id,
          startX: nx,
          startY: ny,
          origX: layer.x,
          origY: layer.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    if (selectedStampId) {
      const stamp = state.stamps.find((s) => s.id === selectedStampId);
      if (stamp && stamp.shape !== 'frame' && Math.hypot(stamp.x - nx, stamp.y - ny) < 0.14) {
        dragRef.current = {
          kind: 'stamp',
          id: stamp.id,
          startX: nx,
          startY: ny,
          origX: stamp.x,
          origY: stamp.y,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
    // Otherwise select clicked collage slot and enable pan
    const px = nx * canvasDims.width;
    const py = ny * canvasDims.height;
    const hitIdx = slotRects.findIndex(
      (r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
    );
    if (hitIdx >= 0) {
      setSelectedSlotIdx(hitIdx);
      const slot = state.slots[hitIdx];
      if (slot) {
        dragRef.current = {
          kind: 'slot',
          id: slot.id,
          startX: nx,
          startY: ny,
          origX: slot.offsetX,
          origY: slot.offsetY,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { nx, ny } = getCanvasNormPoint(e);
    const dx = nx - drag.startX;
    const dy = ny - drag.startY;
    if (drag.kind === 'text') {
      setState((prev) => ({
        ...prev,
        textOverlays: prev.textOverlays.map((l) =>
          l.id === drag.id
            ? {
                ...l,
                x: Math.max(0.05, Math.min(0.95, drag.origX + dx)),
                y: Math.max(0.05, Math.min(0.95, drag.origY + dy)),
              }
            : l
        ),
      }));
    } else if (drag.kind === 'stamp') {
      setState((prev) => ({
        ...prev,
        stamps: prev.stamps.map((s) =>
          s.id === drag.id
            ? {
                ...s,
                x: Math.max(0.05, Math.min(0.95, drag.origX + dx)),
                y: Math.max(0.05, Math.min(0.95, drag.origY + dy)),
              }
            : s
        ),
      }));
    } else if (drag.kind === 'slot') {
      setState((prev) => ({
        ...prev,
        slots: prev.slots.map((s) =>
          s.id === drag.id
            ? {
                ...s,
                offsetX: Math.max(-1, Math.min(1, drag.origX - dx * 2.5)),
                offsetY: Math.max(-1, Math.min(1, drag.origY - dy * 2.5)),
              }
            : s
        ),
      }));
    }
  };

  const handlePointerUp = () => {
    const wasDragging = dragRef.current !== null;
    dragRef.current = null;
    if (wasDragging && hdEnabled && canvasRef.current) {
      drawCanvas(canvasRef.current, 1, { applySharpen: true });
    }
  };

  // --- Background People & Object Remover (Erase Tab) ---
  const clearEraseMask = useCallback(() => {
    eraseMaskRef.current = null;
    setMaskPixelCount(0);
    setEraseError(null);
    const mc = maskCanvasRef.current;
    if (mc) {
      const ctx = mc.getContext('2d');
      ctx?.clearRect(0, 0, mc.width, mc.height);
    }
  }, []);

  const ensureEraseMaskBuffer = useCallback(() => {
    const slot = state.slots[selectedSlotIdx];
    if (!slot) return null;
    const img = imgCache[slot.src];
    if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;

    const existing = eraseMaskRef.current;
    if (existing && existing.slotId === slot.id && existing.src === slot.src) {
      return existing;
    }

    // Working mask size matches slot photo aspect ratio capped at 900px long edge for crisp fast removal
    const maxEdge = 900;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(16, Math.round(img.naturalWidth * scale));
    const height = Math.max(16, Math.round(img.naturalHeight * scale));
    const created = {
      slotId: slot.id,
      src: slot.src,
      width,
      height,
      mask: new Uint8Array(width * height),
    };
    eraseMaskRef.current = created;
    setMaskPixelCount(0);
    return created;
  }, [state.slots, selectedSlotIdx, imgCache]);

  const mapNormToActiveSlotMaskPoint = useCallback(
    (nx: number, ny: number): { mx: number; my: number; maskBuf: NonNullable<ReturnType<typeof ensureEraseMaskBuffer>> } | null => {
      const slot = state.slots[selectedSlotIdx];
      const rect = slotRects[selectedSlotIdx];
      if (!slot || !rect) return null;
      const img = imgCache[slot.src];
      if (!img) return null;
      const maskBuf = ensureEraseMaskBuffer();
      if (!maskBuf) return null;

      const w = canvasDims.width;
      const h = canvasDims.height;
      const visualScale = w / 1080;
      const px = nx * w;
      const py = ny * h;

      // Center relative to slot rectangle
      let lx = px - (rect.x + rect.w / 2);
      let ly = py - (rect.y + rect.h / 2);

      // Undo polaroid frame rotation if present
      if (rect.rotationDeg) {
        const rad = (-rect.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rx = lx * cos - ly * sin;
        const ry = lx * sin + ly * cos;
        lx = rx;
        ly = ry;
      }

      const pad = rect.polaroidFrame ? 14 * visualScale : 0;
      const botPad = rect.polaroidFrame ? 46 * visualScale : 0;
      const fw = rect.w - pad * 2;
      const fh = rect.h - pad - botPad;
      if (rect.polaroidFrame) {
        ly -= (pad - botPad) / 2;
      }

      // Undo user rotate & flip adjustments
      if (state.adjustments.rotateDeg) {
        const rad = (-state.adjustments.rotateDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rx = lx * cos - ly * sin;
        const ry = lx * sin + ly * cos;
        lx = rx;
        ly = ry;
      }
      if (state.adjustments.flipH) lx = -lx;
      if (state.adjustments.flipV) ly = -ly;

      const coverScale = Math.max(fw / img.naturalWidth, fh / img.naturalHeight) * slot.zoom;
      const dw = img.naturalWidth * coverScale;
      const dh = img.naturalHeight * coverScale;
      const maxShiftX = Math.max(0, (dw - fw) / 2);
      const maxShiftY = Math.max(0, (dh - fh) / 2);

      const ix = (lx - slot.offsetX * maxShiftX + dw / 2) / coverScale;
      const iy = (ly - slot.offsetY * maxShiftY + dh / 2) / coverScale;

      if (ix < 0 || ix >= img.naturalWidth || iy < 0 || iy >= img.naturalHeight) {
        return null;
      }
      const mx = (ix / img.naturalWidth) * maskBuf.width;
      const my = (iy / img.naturalHeight) * maskBuf.height;
      return { mx, my, maskBuf };
    },
    [state.slots, selectedSlotIdx, slotRects, imgCache, canvasDims, state.adjustments, ensureEraseMaskBuffer]
  );

  // Renders translucent coral overlay strictly over painted mask pixels onto the overlay canvas
  const renderEraseOverlay = useCallback(() => {
    const mc = maskCanvasRef.current;
    if (!mc) return;
    if (mc.width !== canvasDims.width || mc.height !== canvasDims.height) {
      mc.width = canvasDims.width;
      mc.height = canvasDims.height;
    }
    const ctx = mc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, mc.width, mc.height);

    const buf = eraseMaskRef.current;
    const slot = state.slots[selectedSlotIdx];
    const rect = slotRects[selectedSlotIdx];
    if (!buf || !slot || !rect || buf.slotId !== slot.id || buf.src !== slot.src) return;
    const img = imgCache[slot.src];
    if (!img) return;

    // Build tiny mask tint bitmap and draw using the exact same slot transform as drawCanvas
    const tint = document.createElement('canvas');
    tint.width = buf.width;
    tint.height = buf.height;
    const tctx = tint.getContext('2d');
    if (!tctx) return;
    const idata = tctx.createImageData(buf.width, buf.height);
    const data = idata.data;
    for (let i = 0; i < buf.mask.length; i++) {
      if (buf.mask[i] > 0) {
        const p = i * 4;
        data[p] = 239;
        data[p + 1] = 68;
        data[p + 2] = 68;
        data[p + 3] = 148;
      }
    }
    tctx.putImageData(idata, 0, 0);

    const w = mc.width;
    const h = mc.height;
    const visualScale = w / 1080;
    const cornerR = state.radius * visualScale;

    ctx.save();
    ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
    if (rect.rotationDeg) ctx.rotate((rect.rotationDeg * Math.PI) / 180);
    const pad = rect.polaroidFrame ? 14 * visualScale : 0;
    const botPad = rect.polaroidFrame ? 46 * visualScale : 0;
    const fx = -rect.w / 2 + pad;
    const fy = -rect.h / 2 + pad;
    const fw = rect.w - pad * 2;
    const fh = rect.h - pad - botPad;
    drawRoundedRectPath(ctx, fx, fy, fw, fh, rect.polaroidFrame ? 4 : cornerR);
    ctx.clip();

    ctx.translate(fx + fw / 2, fy + fh / 2);
    if (state.adjustments.rotateDeg) ctx.rotate((state.adjustments.rotateDeg * Math.PI) / 180);
    ctx.scale(state.adjustments.flipH ? -1 : 1, state.adjustments.flipV ? -1 : 1);
    const coverScale = Math.max(fw / img.naturalWidth, fh / img.naturalHeight) * slot.zoom;
    const dw = img.naturalWidth * coverScale;
    const dh = img.naturalHeight * coverScale;
    const maxShiftX = Math.max(0, (dw - fw) / 2);
    const maxShiftY = Math.max(0, (dh - fh) / 2);
    ctx.drawImage(tint, -dw / 2 + slot.offsetX * maxShiftX, -dh / 2 + slot.offsetY * maxShiftY, dw, dh);
    ctx.restore();
  }, [canvasDims, state, selectedSlotIdx, slotRects, imgCache]);

  // Keep mask overlay synced whenever switching tabs, slots, or zoom/pan/rotate
  useEffect(() => {
    if (activeTab === 'erase') {
      renderEraseOverlay();
    } else if (maskCanvasRef.current) {
      const ctx = maskCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, maskCanvasRef.current.width, maskCanvasRef.current.height);
    }
  }, [activeTab, renderEraseOverlay]);

  // Clear mask if selected slot changes
  useEffect(() => {
    const slot = state.slots[selectedSlotIdx];
    if (eraseMaskRef.current && (!slot || eraseMaskRef.current.slotId !== slot.id)) {
      clearEraseMask();
    }
  }, [selectedSlotIdx, state.slots, clearEraseMask]);

  const handleErasePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (eraseBusy) return;
    // Allow clicking another collage slot when outside current slot
    const { nx, ny } = getCanvasNormPoint(e);
    const hit = mapNormToActiveSlotMaskPoint(nx, ny);
    if (!hit) {
      const px = nx * canvasDims.width;
      const py = ny * canvasDims.height;
      const otherIdx = slotRects.findIndex(
        (r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
      );
      if (otherIdx >= 0 && otherIdx !== selectedSlotIdx) {
        setSelectedSlotIdx(otherIdx);
      }
      return;
    }

    const maskRadius = Math.max(4, (brushSize / 1080) * Math.max(hit.maskBuf.width, hit.maskBuf.height) * 0.9);
    stampLineOnMask(
      hit.maskBuf.mask,
      hit.maskBuf.width,
      hit.maskBuf.height,
      hit.mx,
      hit.my,
      hit.mx,
      hit.my,
      maskRadius,
      eraseTool === 'paint' ? 1 : 0
    );
    eraseStrokeRef.current = { lastX: hit.mx, lastY: hit.my };
    setMaskPixelCount(countMaskedPixels(hit.maskBuf.mask));
    setEraseStatus(null);
    setEraseError(null);
    renderEraseOverlay();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleErasePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = eraseStrokeRef.current;
    if (!stroke || eraseBusy) return;
    const { nx, ny } = getCanvasNormPoint(e);
    const hit = mapNormToActiveSlotMaskPoint(nx, ny);
    if (!hit) return;

    const maskRadius = Math.max(4, (brushSize / 1080) * Math.max(hit.maskBuf.width, hit.maskBuf.height) * 0.9);
    stampLineOnMask(
      hit.maskBuf.mask,
      hit.maskBuf.width,
      hit.maskBuf.height,
      stroke.lastX,
      stroke.lastY,
      hit.mx,
      hit.my,
      maskRadius,
      eraseTool === 'paint' ? 1 : 0
    );
    stroke.lastX = hit.mx;
    stroke.lastY = hit.my;
    renderEraseOverlay();
  };

  const handleErasePointerUp = () => {
    if (!eraseStrokeRef.current) return;
    eraseStrokeRef.current = null;
    if (eraseMaskRef.current) {
      setMaskPixelCount(countMaskedPixels(eraseMaskRef.current.mask));
    }
  };

  const handleApplyObjectRemoval = async () => {
    const slot = state.slots[selectedSlotIdx];
    const buf = eraseMaskRef.current;
    if (!slot || !buf || buf.slotId !== slot.id || countMaskedPixels(buf.mask) === 0) {
      setEraseError('Paint over a background person or object first, then tap Remove.');
      return;
    }
    const img = imgCache[slot.src];
    if (!img) return;

    setEraseBusy(true);
    setEraseError(null);
    setEraseStatus(null);

    // Yield one frame so the spinner paints before running pixel synthesis
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

    try {
      const workW = buf.width;
      const workH = buf.height;

      // 1. Read pixels at fast working resolution
      const workCanvas = document.createElement('canvas');
      workCanvas.width = workW;
      workCanvas.height = workH;
      const wctx = workCanvas.getContext('2d');
      if (!wctx) throw new Error('Could not initialize image canvas.');
      wctx.drawImage(img, 0, 0, workW, workH);
      const srcData = wctx.getImageData(0, 0, workW, workH);

      // 2. Cleanly remove masked people/object using multi-scale harmonic + exemplar synthesis
      const repaired = inpaintMaskedRegion(srcData.data, buf.mask, workW, workH, {
        dilation: eraseDilation,
        iterations: 16,
        patchRadius: 4,
        featherRadius: 3,
        textureSynthesis: true,
      });

      wctx.putImageData(new ImageData(new Uint8ClampedArray(repaired), workW, workH), 0, 0);

      // 3. Composite ONLY the repaired masked region back onto full-resolution photo
      // so untouched pixels retain 100% original HD sharpness!
      const fullCanvas = document.createElement('canvas');
      const outW = img.naturalWidth;
      const outH = img.naturalHeight;
      fullCanvas.width = outW;
      fullCanvas.height = outH;
      const fctx = fullCanvas.getContext('2d');
      if (!fctx) throw new Error('Could not initialize export canvas.');
      fctx.drawImage(img, 0, 0, outW, outH);

      // Build soft feathered clip mask from the dilated working mask
      const expanded = eraseDilation > 0 ? dilateMask(buf.mask, workW, workH, eraseDilation) : buf.mask;
      const alphaMask = document.createElement('canvas');
      alphaMask.width = workW;
      alphaMask.height = workH;
      const actx = alphaMask.getContext('2d');
      if (actx) {
        const mImg = actx.createImageData(workW, workH);
        for (let i = 0; i < expanded.length; i++) {
          const p = i * 4;
          mImg.data[p] = 255;
          mImg.data[p + 1] = 255;
          mImg.data[p + 2] = 255;
          mImg.data[p + 3] = expanded[i] > 0 ? 255 : 0;
        }
        actx.putImageData(mImg, 0, 0);

        const patchCanvas = document.createElement('canvas');
        patchCanvas.width = outW;
        patchCanvas.height = outH;
        const pctx = patchCanvas.getContext('2d');
        if (pctx) {
          pctx.imageSmoothingEnabled = true;
          pctx.imageSmoothingQuality = 'high';
          pctx.drawImage(workCanvas, 0, 0, outW, outH);
          pctx.globalCompositeOperation = 'destination-in';
          pctx.drawImage(alphaMask, 0, 0, outW, outH);
          fctx.drawImage(patchCanvas, 0, 0);
        }
      } else {
        fctx.drawImage(workCanvas, 0, 0, outW, outH);
      }

      const cleanedSrc = fullCanvas.toDataURL('image/jpeg', hdEnabled ? 0.95 : 0.91);

      // Pre-load image cache entry before committing so swap is instant with zero flicker
      await new Promise<void>((resolve) => {
        const nextImg = new Image();
        nextImg.onload = () => {
          setImgCache((prev) => ({ ...prev, [cleanedSrc]: nextImg }));
          resolve();
        };
        nextImg.onerror = () => resolve();
        nextImg.src = cleanedSrc;
      });

      const originalSrc =
        eraseCompareSlot && eraseCompareSlot.slotId === slot.id
          ? eraseCompareSlot.originalSrc
          : slot.src;

      commit((prev) => ({
        ...prev,
        slots: prev.slots.map((s) => (s.id === slot.id ? { ...s, src: cleanedSrc } : s)),
      }));
      setEraseCompareSlot({ slotId: slot.id, originalSrc, cleanedSrc });
      setShowingOriginal(false);
      clearEraseMask();
      setEraseStatus('Removed cleanly. Paint again for another pass or use Undo anytime.');
    } catch (err: any) {
      setEraseError(err?.message || 'Could not clean the selected region. Try a smaller area.');
    } finally {
      setEraseBusy(false);
    }
  };

  const handleToggleCompareOriginal = () => {
    if (!eraseCompareSlot) return;
    const slot = state.slots.find((s) => s.id === eraseCompareSlot.slotId);
    if (!slot) return;
    const nextShowOrig = !showingOriginal;
    setShowingOriginal(nextShowOrig);
    setState((prev) => ({
      ...prev,
      slots: prev.slots.map((s) =>
        s.id === eraseCompareSlot.slotId
          ? { ...s, src: nextShowOrig ? eraseCompareSlot.originalSrc : eraseCompareSlot.cleanedSrc }
          : s
      ),
    }));
  };

  // Discover latest & viral Asia music using Google Search grounded endpoint
  const fetchViralAsiaMusic = useCallback(
    async (regionOverride?: string, isMore = false) => {
      const targetRegion = regionOverride || musicRegion;
      setMusicLoading(true);
      setMusicError(null);
      try {
        let previewImage: string | undefined;
        if (state.slots.length > 0 && canvasRef.current) {
          const small = document.createElement('canvas');
          const previewScale = Math.min(0.42, 520 / Math.max(canvasDims.width, canvasDims.height));
          drawCanvas(small, previewScale, { applySharpen: false });
          previewImage = small.toDataURL('image/jpeg', 0.62);
        }
        const res = await fetch('/api/ai/suggest-music', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: previewImage,
            region: targetRegion,
            mood,
            title,
            caption,
            avoidTracks: isMore ? musicSuggestions.map((t) => `${t.title} - ${t.artist}`) : [],
          }),
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          throw new Error('Live viral Asia music suggestions require the app server with Gemini configured.');
        }
        const data = (await res.json()) as {
          tracks?: Array<Omit<MusicTrackCandidate, 'key'>>;
          sources?: Array<{ url: string; title?: string }>;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load viral Asian songs right now.');
        }
        const list = (Array.isArray(data.tracks) ? data.tracks : []).map((t, i) => ({
          ...t,
          key: `${t.title}-${t.artist}-${i}`.toLowerCase(),
        }));
        if (list.length === 0) {
          throw new Error('No trending tracks matched right now. Try another region.');
        }
        setMusicSuggestions(list);
        setMusicSources(Array.isArray(data.sources) ? data.sources : []);
      } catch (err: any) {
        setMusicError(err?.message || 'Could not load viral Asian songs right now.');
      } finally {
        setMusicLoading(false);
      }
    },
    [musicRegion, state.slots.length, drawCanvas, mood, title, caption, musicSuggestions]
  );

  // Automatically suggest latest viral Asia music when admin opens Music tab with a photo loaded
  useEffect(() => {
    if (
      activeTab === 'music' &&
      isAuthorizedAdmin &&
      state.slots.length > 0 &&
      musicSuggestions.length === 0 &&
      !musicLoading &&
      !musicError &&
      autoSuggestedForCountRef.current !== state.slots.length
    ) {
      autoSuggestedForCountRef.current = state.slots.length;
      void fetchViralAsiaMusic();
    }
  }, [
    activeTab,
    isAuthorizedAdmin,
    state.slots.length,
    musicSuggestions.length,
    musicLoading,
    musicError,
    fetchViralAsiaMusic,
  ]);

  // Manual search for any song preview
  const handleSearchMusic = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = musicSearch.trim();
    if (q.length < 2) return;
    setSearchingMusic(true);
    setMusicError(null);
    try {
      const res = await fetch(`/api/music/search?q=${encodeURIComponent(q)}`);
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('Music search requires the app server.');
      }
      const data = (await res.json()) as {
        tracks?: Array<{ title: string; artist: string; previewUrl?: string; artworkUrl?: string; trackViewUrl?: string }>;
      };
      const rows: MusicTrackCandidate[] = (Array.isArray(data.tracks) ? data.tracks : []).map(
        (t, i) => ({
          ...t,
          region: 'Music Search',
          key: `search-${t.title}-${t.artist}-${i}`.toLowerCase(),
        })
      );
      setSearchResults(rows);
    } catch (err: any) {
      setMusicError(err?.message || 'Could not search songs right now.');
    } finally {
      setSearchingMusic(false);
    }
  };

  const toggleAudition = async (track: MusicTrackCandidate) => {
    if (!track.previewUrl) return;
    const audio = auditionAudioRef.current;
    if (!audio) return;
    if (previewKey === track.key) {
      audio.pause();
      setPreviewKey(null);
      return;
    }
    try {
      audio.src = track.previewUrl;
      audio.volume = 0.75;
      audio.currentTime = 0;
      await audio.play();
      setPreviewKey(track.key);
    } catch {
      setPreviewKey(null);
    }
  };

  const handleAttachTrack = (track: MusicTrackCandidate) => {
    auditionAudioRef.current?.pause();
    setPreviewKey(null);
    setSoundtrack(
      sanitizeSoundtrack({
        title: track.title,
        artist: track.artist,
        region: track.region,
        vibe: track.vibe,
        previewUrl: track.previewUrl,
        artworkUrl: track.artworkUrl,
        trackViewUrl: track.trackViewUrl,
        sourceUrl: track.sourceUrl,
        volume: soundtrack?.volume ?? 0.75,
        startSec: 0,
        loop: true,
        displayStyle: soundtrack?.displayStyle ?? 'card',
      })
    );
  };

  // AI Title & Caption suggestions using rendered canvas
  const handleSuggestTitles = async () => {
    setTitleAiBusy(true);
    setTitleAiError(null);
    try {
      let imageDataUrl: string | undefined;
      if (state.slots.length > 0 && canvasRef.current) {
        const small = document.createElement('canvas');
        const previewScale = Math.min(0.45, 520 / Math.max(canvasDims.width, canvasDims.height));
        drawCanvas(small, previewScale, { applySharpen: false });
        imageDataUrl = small.toDataURL('image/jpeg', 0.65);
      }
      const res = await fetch('/api/ai/suggest-titles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          mediaType: 'photo',
          location,
          mood,
          tags: tagsText,
          capturedAt,
          existingTitle: title,
          caption,
          avoidTitles: titleSuggestions,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('AI title suggestions require the app server with Gemini configured.');
      }
      const data = (await res.json()) as { suggestions?: string[]; error?: string };
      if (!res.ok || !Array.isArray(data.suggestions) || data.suggestions.length === 0) {
        throw new Error(data.error || 'Could not generate title suggestions.');
      }
      setTitleSuggestions(data.suggestions);
    } catch (err: any) {
      setTitleAiError(err?.message || 'Could not generate title suggestions.');
    } finally {
      setTitleAiBusy(false);
    }
  };

  const handleSuggestCaptions = async () => {
    setCaptionAiBusy(true);
    setCaptionAiError(null);
    try {
      let imageDataUrl: string | undefined;
      if (state.slots.length > 0 && canvasRef.current) {
        const small = document.createElement('canvas');
        const previewScale = Math.min(0.45, 520 / Math.max(canvasDims.width, canvasDims.height));
        drawCanvas(small, previewScale, { applySharpen: false });
        imageDataUrl = small.toDataURL('image/jpeg', 0.65);
      }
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
          mediaType: 'photo',
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('AI caption suggestions require the app server with Gemini configured.');
      }
      const data = (await res.json()) as { suggestions?: string[]; error?: string };
      if (!res.ok || !Array.isArray(data.suggestions) || data.suggestions.length === 0) {
        throw new Error(data.error || 'Could not generate caption suggestions.');
      }
      setCaptionSuggestions(data.suggestions);
    } catch (err: any) {
      setCaptionAiError(err?.message || 'Could not generate caption suggestions.');
    } finally {
      setCaptionAiBusy(false);
    }
  };

  const handleDownload = (mime: 'image/png' | 'image/jpeg') => {
    if (state.slots.length === 0) return;
    const dataUrl = exportCanvasDataUrl(mime, 12_000_000);
    const a = document.createElement('a');
    const hdSuffix = hdEnabled ? '-hd' : '';
    a.href = dataUrl;
    a.download = `${(title.trim() || 'studio-collage').toLowerCase().replace(/[^a-z0-9]+/g, '-')}${hdSuffix}.${mime === 'image/png' ? 'png' : 'jpg'}`;
    a.click();
  };

  const handlePublish = async () => {
    setPublishError(null);
    setPublishedSuccess(null);
    const validation = validateStudioPostPayload({
      isAuthorizedAdmin,
      isSignedIn,
      mode,
      title,
      slotCount: state.slots.length,
      hasRenderedImage: Boolean(canvasRef.current && state.slots.length > 0),
    });
    if (!validation.ok) {
      setPublishError(validation.error || 'Cannot save yet.');
      setActiveTab('post');
      return;
    }

    setPublishing(true);
    try {
      const thumbDataUrl = exportCanvasDataUrl('image/jpeg', 720000);
      const hdBlob = hdEnabled ? await exportHdBlob() : undefined;
      const id = makeId('mem');
      const cleanTrack = sanitizeSoundtrack(soundtrack);
      const memory: Memory = {
        id,
        title: title.trim(),
        caption: caption.trim(),
        mediaType: 'photo',
        mimeType: 'image/jpeg',
        capturedAt,
        location: location.trim(),
        mood: mood.trim() || 'Warm',
        albumId: isPrivateMode ? null : albumId || null,
        tags: normalizeTags([
          ...tagsText.split(','),
          ...(state.slots.length > 1 ? ['collage'] : []),
          ...(cleanTrack ? ['music'] : []),
          ...(hdEnabled ? ['hd'] : []),
        ]),
        personIds: isPrivateMode ? [] : personIds,
        faces: [],
        isFavorite: false,
        durationSec: 0,
        sizeBytes: hdBlob ? hdBlob.size : Math.round((thumbDataUrl.length * 3) / 4),
        width: canvasDims.width,
        height: canvasDims.height,
        cameraLabel: getHdCameraLabel(state.slots.length, hdEnabled),
        assetKey: isPrivateMode ? `vault:${id}` : `cloud:${id}`,
        hasCloudThumb: true,
        cloudSynced: false,
        checksum: simpleChecksum(`${id}:${title}:${state.slots.length}:${hdEnabled ? 'hd' : 'sd'}`),
        ...(cleanTrack ? { soundtrack: cleanTrack } : {}),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      await onPublish(memory, thumbDataUrl, hdBlob);
      setPublishedSuccess(
        isPrivateMode
          ? `"${memory.title}"${hdEnabled ? ' (HD)' : ''} is now saved in your private Gallery.`
          : `"${memory.title}"${hdEnabled ? ' (HD)' : ''} is now posted on the home page.`
      );
    } catch (err: any) {
      setPublishError(err?.message || 'Failed to save your creation.');
    } finally {
      setPublishing(false);
    }
  };

  // Hard access gate: admin-only in admin mode, signed-in only in private mode
  if (!hasStudioAccess) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
          <Lock className="h-5 w-5" />
        </div>
        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
          {isPrivateMode ? 'Sign In Required' : 'Admin Access Required'}
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          {isPrivateMode
            ? 'Sign in with your Gmail account to open Photo Studio, remove people from backgrounds, and save edits privately to your Gallery.'
            : 'Only authorized administrators can use the collage editor, attach trending Asian music, and post edits to the main webpage.'}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onOpenLogin}
            className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
          >
            {isPrivateMode ? 'Sign In' : 'Sign in as Admin'}
          </button>
          <button
            type="button"
            onClick={onBack || onViewPublicSite}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Back to Public Page
          </button>
        </div>
      </div>
    );
  }

  const activeSlot = state.slots[selectedSlotIdx] || null;
  const activeText = state.textOverlays.find((l) => l.id === selectedTextId) || null;
  const activeStamp = state.stamps.find((s) => s.id === selectedStampId) || null;
  const archivePhotos = memories.filter((m) => m.mediaType === 'photo' || m.hasCloudThumb);

  return (
    <div className="space-y-5">
      <audio
        ref={auditionAudioRef}
        onEnded={() => setPreviewKey(null)}
        className="hidden"
      />

      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-start gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Gallery"
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100">
              {isPrivateMode ? 'Photo Studio' : 'Creative Studio'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isPrivateMode
                ? 'Build collages, erase background people & objects, fine-tune color, add text, HD & music — saved privately to your Gallery.'
                : 'Build collages, erase background people & objects, fine-tune color, layer text, attach viral Asian music, and post straight to the home page.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label="Undo"
              title="Undo"
              className="inline-flex h-9 w-9 items-center justify-center text-slate-600 hover:text-slate-900 disabled:opacity-35 dark:text-slate-300 dark:hover:text-white"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              aria-label="Redo"
              title="Redo"
              className="inline-flex h-9 w-9 items-center justify-center border-l border-slate-200 text-slate-600 hover:text-slate-900 disabled:opacity-35 dark:border-slate-800 dark:text-slate-300 dark:hover:text-white"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleDownload('image/png')}
            disabled={state.slots.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export PNG</span>
          </button>

          <button
            type="button"
            onClick={() => setHdEnabled((prev) => !prev)}
            aria-pressed={hdEnabled}
            aria-label={hdEnabled ? 'Turn HD off' : 'Turn HD on'}
            title={
              hdEnabled
                ? 'HD is ON — 2× resolution with edge sharpening & micro-clarity'
                : 'HD is OFF — click to enable 2× HD resolution and sharpening'
            }
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              hdEnabled
                ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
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

          <button
            type="button"
            onClick={() => {
              if (!title.trim() || state.slots.length === 0) {
                setActiveTab('post');
                if (state.slots.length === 0) {
                  setPublishError('Add at least one photo before publishing.');
                }
                return;
              }
              void handlePublish();
            }}
            disabled={publishing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            {publishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            <span>
              {publishing
                ? isPrivateMode
                  ? 'Saving…'
                  : 'Publishing…'
                : isPrivateMode
                ? 'Save to My Gallery'
                : 'Post to Home Page'}
            </span>
          </button>
        </div>
      </div>

      {publishedSuccess && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <span>{publishedSuccess}</span>
          <button
            type="button"
            onClick={onBack || onViewPublicSite}
            className="font-semibold underline hover:no-underline"
          >
            {isPrivateMode ? 'Back to My Gallery' : 'View Main Webpage'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Canvas Stage */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-100/80 p-3 sm:p-5 dark:border-slate-800 dark:bg-[#080C13]">
            <div className="relative mx-auto flex max-h-[68vh] items-center justify-center overflow-hidden rounded-lg">
              <div className="relative inline-flex max-h-[64vh] max-w-full items-center justify-center">
                <canvas
                  ref={canvasRef}
                  onPointerDown={activeTab === 'erase' ? undefined : handlePointerDown}
                  onPointerMove={activeTab === 'erase' ? undefined : handlePointerMove}
                  onPointerUp={activeTab === 'erase' ? undefined : handlePointerUp}
                  onPointerCancel={activeTab === 'erase' ? undefined : handlePointerUp}
                  aria-label="Live photo and collage editor canvas"
                  className="max-h-[64vh] max-w-full cursor-grab active:cursor-grabbing rounded shadow-sm touch-none"
                  style={{ width: 'auto', height: 'auto' }}
                />
                {activeTab === 'erase' && state.slots.length > 0 && (
                  <canvas
                    ref={maskCanvasRef}
                    onPointerDown={handleErasePointerDown}
                    onPointerMove={handleErasePointerMove}
                    onPointerUp={handleErasePointerUp}
                    onPointerCancel={handleErasePointerUp}
                    aria-label="Paint over people or objects in the background to remove"
                    className="absolute inset-0 h-full w-full cursor-crosshair rounded touch-none"
                  />
                )}
              </div>
              {state.slots.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                  <ImagePlus className="h-7 w-7 text-slate-400" />
                  <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Start by adding photos for your edit or collage
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isPrivateMode
                      ? 'Upload up to 4 photos from your device or choose from your private Gallery.'
                      : 'Upload up to 4 photos from your device or choose from your archive.'}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                {canvasDims.width} × {canvasDims.height} px{hdEnabled ? ' · HD' : ''} · {state.slots.length}/{maxSlots} slot{maxSlots === 1 ? '' : 's'}
              </span>
              <span>
                {activeTab === 'erase'
                  ? 'Paint directly over background people or objects, then click Remove'
                  : 'Drag canvas to pan photos or move selected text & stamps'}
              </span>
            </div>
          </div>

          {/* Attached Soundtrack Bar */}
          {soundtrack && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Attached soundtrack (plays when visitors open this picture)</span>
                <button
                  type="button"
                  onClick={() => setSoundtrack(null)}
                  className="text-red-600 hover:underline dark:text-red-400"
                >
                  Remove song
                </button>
              </div>
              <SoundtrackPlayer soundtrack={soundtrack} />
            </div>
          )}
        </div>

        {/* Right Inspector */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] overflow-hidden">
          <div className="grid grid-cols-6 border-b border-slate-200 bg-slate-50/70 p-1 dark:border-slate-800 dark:bg-slate-900/60">
            {(
              [
                { id: 'layout', label: 'Layout', icon: LayoutGrid },
                { id: 'adjust', label: 'Adjust', icon: Sliders },
                { id: 'erase', label: 'Erase', icon: Eraser },
                { id: 'text', label: 'Text', icon: Type },
                { id: 'music', label: 'Music', icon: Music2 },
                { id: 'post', label: isPrivateMode ? 'Save' : 'Post', icon: Send },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#1E40AF] shadow-sm dark:bg-[#0F172A] dark:text-[#60A5FA]'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="max-h-[72vh] overflow-y-auto p-4 space-y-5">
            {/* ERASE / REMOVE PEOPLE & OBJECTS TAB */}
            {activeTab === 'erase' && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Remove People &amp; Objects
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Brush loosely over any person, photobomber, or unwanted object in the background, then tap Remove for a clean background fill.
                  </p>
                </div>

                {state.slots.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                    Add a photo first from the Layout tab to use the eraser brush.
                  </div>
                ) : (
                  <>
                    {state.slots.length > 1 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          Active Collage Slot
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {state.slots.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setSelectedSlotIdx(idx)}
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                                idx === selectedSlotIdx
                                  ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:text-[#93C5FD]'
                                  : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                              }`}
                            >
                              Slot {idx + 1}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEraseTool('paint')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          eraseTool === 'paint'
                            ? 'border-red-500 bg-red-50 text-red-700 dark:border-red-400 dark:bg-red-500/15 dark:text-red-300'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>Paint to Remove</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEraseTool('unmask')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                          eraseTool === 'unmask'
                            ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore Mask</span>
                      </button>
                    </div>

                    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-400">Brush Size</span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {brushSize} px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={brushSize}
                          onChange={(e) => setBrushSize(Number(e.target.value))}
                          className="w-full accent-[#1E40AF]"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-400">
                            Shadow &amp; Edge Expand
                          </span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {eraseDilation} px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={6}
                          value={eraseDilation}
                          onChange={(e) => setEraseDilation(Number(e.target.value))}
                          className="w-full accent-[#1E40AF]"
                        />
                      </div>
                    </div>

                    {eraseError && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                        {eraseError}
                      </p>
                    )}

                    {eraseStatus && (
                      <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                        {eraseStatus}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleApplyObjectRemoval()}
                      disabled={eraseBusy || maskPixelCount === 0}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-50 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                    >
                      {eraseBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      <span>
                        {eraseBusy
                          ? 'Removing cleanly…'
                          : 'Remove People / Objects'}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={clearEraseMask}
                        disabled={maskPixelCount === 0 || eraseBusy}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear Mask</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleCompareOriginal}
                        disabled={!eraseCompareSlot || eraseBusy}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{showingOriginal ? 'Show Cleaned' : 'Compare Before'}</span>
                      </button>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      Tip: Remove large crowds in two quick passes for the cleanest result. Only the brushed zone is blended — untouched areas keep full HD detail.
                    </p>
                  </>
                )}
              </div>
            )}
            {/* LAYOUT & COLLAGE TAB */}
            {activeTab === 'layout' && (
              <>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Photos
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Upload Photos</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          void handleAddFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setArchivePickerOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>From Archive</span>
                    </button>
                  </div>
                </div>

                {/* Slot Strip */}
                {state.slots.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Selected Photos
                      </span>
                      <button
                        type="button"
                        onClick={() => commit((p) => ({ ...p, slots: [] }))}
                        className="text-[11px] text-red-600 hover:underline dark:text-red-400"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {state.slots.map((slot, idx) => (
                        <div
                          key={slot.id}
                          onClick={() => setSelectedSlotIdx(idx)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => e.key === 'Enter' && setSelectedSlotIdx(idx)}
                          className={`flex items-center gap-2 rounded-lg border p-1.5 cursor-pointer transition-colors ${
                            selectedSlotIdx === idx
                              ? 'border-[#1E40AF] bg-blue-50/50 dark:border-[#60A5FA] dark:bg-blue-500/10'
                              : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900'
                          }`}
                        >
                          <img
                            src={slot.src}
                            alt={slot.label}
                            className="h-9 w-9 rounded object-cover shrink-0 bg-slate-200"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                              {idx + 1}. {slot.label}
                            </div>
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            {idx > 0 && (
                              <button
                                type="button"
                                aria-label="Move photo earlier"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSwapSlot(idx, -1);
                                }}
                                className="rounded p-1 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                              >
                                <ArrowLeftRight className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Remove photo"
                              onClick={(e) => {
                                e.stopPropagation();
                                commit((p) => ({
                                  ...p,
                                  slots: p.slots.filter((s) => s.id !== slot.id),
                                }));
                                setSelectedSlotIdx(0);
                              }}
                              className="rounded p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {activeSlot && (
                      <div className="pt-1">
                        <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          <span>Slot {selectedSlotIdx + 1} Zoom</span>
                          <span className="font-mono tabular-nums">{activeSlot.zoom.toFixed(2)}×</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={2.6}
                          step={0.05}
                          value={activeSlot.zoom}
                          onChange={(e) => {
                            const nextZoom = Number(e.target.value);
                            setState((prev) => ({
                              ...prev,
                              slots: prev.slots.map((s, i) =>
                                i === selectedSlotIdx ? { ...s, zoom: nextZoom } : s
                              ),
                            }));
                          }}
                          className="w-full accent-[#1E40AF]"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Collage Templates */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Collage Layout
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {COLLAGE_LAYOUTS.map((l) => {
                      const active = state.layout === l.id;
                      return (
                        <button
                          key={l.id}
                          type="button"
                          onClick={() => commit((p) => ({ ...p, layout: l.id }))}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#1E40AF] bg-blue-50/70 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/10 dark:text-[#93C5FD]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900'
                          }`}
                        >
                          <LayoutWireframe id={l.id} />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium">{l.label}</div>
                            <div className="truncate text-[10px] opacity-70">{l.slots} photo{l.slots === 1 ? '' : 's'}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Aspect Ratio */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Canvas Ratio
                  </div>
                  <div className="grid grid-cols-5 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                    {(Object.keys(ASPECT_RATIO_DIMENSIONS) as AspectRatioId[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => commit((p) => ({ ...p, aspectRatio: ratio }))}
                        className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          state.aspectRatio === ratio
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Spacing & Corners */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Spacing</span>
                      <span className="font-mono tabular-nums">{state.gap}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={state.gap}
                      onChange={(e) => setState((p) => ({ ...p, gap: Number(e.target.value) }))}
                      className="w-full accent-[#1E40AF]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Corners</span>
                      <span className="font-mono tabular-nums">{state.radius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={36}
                      value={state.radius}
                      onChange={(e) => setState((p) => ({ ...p, radius: Number(e.target.value) }))}
                      className="w-full accent-[#1E40AF]"
                    />
                  </div>
                </div>

                {/* Background Color */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Canvas Background
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {BG_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        aria-label={s.label}
                        title={s.label}
                        onClick={() => commit((p) => ({ ...p, bgColor: s.hex }))}
                        className={`h-7 w-7 rounded-full border transition-transform ${
                          state.bgColor.toLowerCase() === s.hex.toLowerCase()
                            ? 'scale-110 border-[#1E40AF] ring-2 ring-[#1E40AF]/30'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                    <label
                      title="Custom background color"
                      className="flex h-7 cursor-pointer items-center gap-1 rounded-full border border-slate-300 px-2 text-[10.5px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      <span>Custom</span>
                      <input
                        type="color"
                        value={state.bgColor}
                        onChange={(e) => setState((p) => ({ ...p, bgColor: e.target.value }))}
                        className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            {/* ADJUST & FILTERS TAB */}
            {activeTab === 'adjust' && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Filter Presets
                    </span>
                    <button
                      type="button"
                      onClick={() => commit((p) => ({ ...p, adjustments: DEFAULT_ADJUSTMENTS }))}
                      className="text-[11px] font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
                    >
                      Reset all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(FILTER_PRESETS) as FilterPresetId[]).map((presetKey) => {
                      const preset = FILTER_PRESETS[presetKey];
                      const active = state.adjustments.preset === presetKey;
                      return (
                        <button
                          key={presetKey}
                          type="button"
                          onClick={() =>
                            commit((p) => ({
                              ...p,
                              adjustments: {
                                ...p.adjustments,
                                preset: presetKey,
                                brightness: preset.brightness,
                                contrast: preset.contrast,
                                saturation: preset.saturation,
                                warmth: preset.warmth,
                                vignette: preset.vignette,
                              },
                            }))
                          }
                          className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors ${
                            active
                              ? 'border-[#1E40AF] bg-blue-50/70 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/10 dark:text-[#93C5FD]'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  {(
                    [
                      { key: 'brightness', label: 'Brightness', min: 50, max: 150, unit: '%' },
                      { key: 'contrast', label: 'Contrast', min: 50, max: 150, unit: '%' },
                      { key: 'saturation', label: 'Saturation', min: 0, max: 200, unit: '%' },
                      { key: 'warmth', label: 'Warmth', min: -50, max: 50, unit: '' },
                      { key: 'blur', label: 'Soft Blur', min: 0, max: 8, unit: 'px' },
                      { key: 'vignette', label: 'Vignette', min: 0, max: 100, unit: '%' },
                      { key: 'rotateDeg', label: 'Rotate', min: -180, max: 180, unit: '°' },
                    ] as const
                  ).map((ctrl) => (
                    <div key={ctrl.key}>
                      <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        <span>{ctrl.label}</span>
                        <span className="font-mono tabular-nums">
                          {state.adjustments[ctrl.key]}
                          {ctrl.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={ctrl.min}
                        max={ctrl.max}
                        step={ctrl.key === 'blur' ? 0.5 : 1}
                        value={state.adjustments[ctrl.key]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setState((p) => ({
                            ...p,
                            adjustments: { ...p.adjustments, [ctrl.key]: v },
                          }));
                        }}
                        className="w-full accent-[#1E40AF]"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({
                        ...p,
                        adjustments: {
                          ...p.adjustments,
                          rotateDeg: ((p.adjustments.rotateDeg - 90 + 180) % 360) - 180,
                        },
                      }))
                    }
                    className="inline-flex flex-col items-center gap-1 rounded-lg border border-slate-200 py-2 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>-90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({
                        ...p,
                        adjustments: {
                          ...p.adjustments,
                          rotateDeg: ((p.adjustments.rotateDeg + 90 + 180) % 360) - 180,
                        },
                      }))
                    }
                    className="inline-flex flex-col items-center gap-1 rounded-lg border border-slate-200 py-2 text-[10.5px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({
                        ...p,
                        adjustments: { ...p.adjustments, flipH: !p.adjustments.flipH },
                      }))
                    }
                    className={`inline-flex flex-col items-center gap-1 rounded-lg border py-2 text-[10.5px] font-medium ${
                      state.adjustments.flipH
                        ? 'border-[#1E40AF] bg-blue-50 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    <span>Flip H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commit((p) => ({
                        ...p,
                        adjustments: { ...p.adjustments, flipV: !p.adjustments.flipV },
                      }))
                    }
                    className={`inline-flex flex-col items-center gap-1 rounded-lg border py-2 text-[10.5px] font-medium ${
                      state.adjustments.flipV
                        ? 'border-[#1E40AF] bg-blue-50 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <FlipVertical2 className="h-3.5 w-3.5" />
                    <span>Flip V</span>
                  </button>
                </div>
              </>
            )}

            {/* TEXT & STAMPS TAB */}
            {activeTab === 'text' && (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Text Overlays
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const layer: TextOverlay = {
                          id: makeId('txt'),
                          text: 'Golden Moment',
                          x: 0.5,
                          y: 0.82,
                          size: 56,
                          color: '#FFFFFF',
                          font: 'display',
                          boxStyle: 'dark',
                          align: 'center',
                        };
                        commit((p) => ({ ...p, textOverlays: [...p.textOverlays, layer] }));
                        setSelectedTextId(layer.id);
                        setSelectedStampId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Text</span>
                    </button>
                  </div>

                  {state.textOverlays.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Add a caption, quote, or date stamp and drag it anywhere on the canvas.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {state.textOverlays.map((l) => (
                        <div
                          key={l.id}
                          onClick={() => {
                            setSelectedTextId(l.id);
                            setSelectedStampId(null);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              setSelectedTextId(l.id);
                              setSelectedStampId(null);
                            }
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer ${
                            selectedTextId === l.id
                              ? 'border-[#1E40AF] bg-blue-50/50 dark:border-[#60A5FA] dark:bg-blue-500/10'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {l.text || '(Empty text)'}
                          </span>
                          <button
                            type="button"
                            aria-label="Delete text layer"
                            onClick={(e) => {
                              e.stopPropagation();
                              commit((p) => ({
                                ...p,
                                textOverlays: p.textOverlays.filter((x) => x.id !== l.id),
                              }));
                              if (selectedTextId === l.id) setSelectedTextId(null);
                            }}
                            className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeText && (
                    <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-800">
                      <textarea
                        rows={2}
                        value={activeText.text}
                        onChange={(e) => {
                          const v = e.target.value;
                          setState((p) => ({
                            ...p,
                            textOverlays: p.textOverlays.map((l) =>
                              l.id === activeText.id ? { ...l, text: v } : l
                            ),
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['display', 'sans', 'mono'] as OverlayFont[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                textOverlays: p.textOverlays.map((l) =>
                                  l.id === activeText.id ? { ...l, font: f } : l
                                ),
                              }))
                            }
                            className={`rounded-md border py-1.5 text-[11px] font-medium ${
                              activeText.font === f
                                ? 'border-[#1E40AF] bg-blue-50 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/15 dark:text-[#93C5FD]'
                                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {f === 'display' ? 'Serif' : f === 'sans' ? 'Sans' : 'Mono'}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['none', 'dark', 'light'] as OverlayBoxStyle[]).map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                textOverlays: p.textOverlays.map((l) =>
                                  l.id === activeText.id ? { ...l, boxStyle: b } : l
                                ),
                              }))
                            }
                            className={`rounded-md border py-1.5 text-[11px] font-medium ${
                              activeText.boxStyle === b
                                ? 'border-[#1E40AF] bg-blue-50 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-blue-500/15 dark:text-[#93C5FD]'
                                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {b === 'none' ? 'No box' : b === 'dark' ? 'Dark scrim' : 'Light box'}
                          </button>
                        ))}
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                          <span>Font Size</span>
                          <span className="font-mono tabular-nums">{activeText.size}px</span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={120}
                          value={activeText.size}
                          onChange={(e) => {
                            const sz = Number(e.target.value);
                            setState((p) => ({
                              ...p,
                              textOverlays: p.textOverlays.map((l) =>
                                l.id === activeText.id ? { ...l, size: sz } : l
                              ),
                            }));
                          }}
                          className="w-full accent-[#1E40AF]"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {TEXT_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              setState((p) => ({
                                ...p,
                                textOverlays: p.textOverlays.map((l) =>
                                  l.id === activeText.id ? { ...l, color: hex } : l
                                ),
                              }))
                            }
                            className={`h-6 w-6 rounded-full border ${
                              activeText.color.toLowerCase() === hex.toLowerCase()
                                ? 'border-[#1E40AF] ring-2 ring-[#1E40AF]/30'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Vector Stamps */}
                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Accent Marks &amp; Frames
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STAMP_ITEMS.map((item) => (
                      <button
                        key={item.shape}
                        type="button"
                        onClick={() => {
                          const s: StampOverlay = {
                            id: makeId('stp'),
                            shape: item.shape,
                            x: item.shape === 'frame' ? 0.5 : 0.82,
                            y: item.shape === 'frame' ? 0.5 : 0.18,
                            size: item.shape === 'frame' ? 40 : 64,
                            color: '#FFFFFF',
                          };
                          commit((p) => ({ ...p, stamps: [...p.stamps, s] }));
                          setSelectedStampId(s.id);
                          setSelectedTextId(null);
                        }}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        + {item.label}
                      </button>
                    ))}
                  </div>
                  {activeStamp && (
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <input
                        type="range"
                        min={24}
                        max={160}
                        value={activeStamp.size}
                        onChange={(e) => {
                          const sz = Number(e.target.value);
                          setState((p) => ({
                            ...p,
                            stamps: p.stamps.map((s) =>
                              s.id === activeStamp.id ? { ...s, size: sz } : s
                            ),
                          }));
                        }}
                        className="flex-1 accent-[#1E40AF]"
                      />
                      <input
                        type="color"
                        value={activeStamp.color}
                        onChange={(e) => {
                          const c = e.target.value;
                          setState((p) => ({
                            ...p,
                            stamps: p.stamps.map((s) =>
                              s.id === activeStamp.id ? { ...s, color: c } : s
                            ),
                          }));
                        }}
                        className="h-7 w-7 cursor-pointer rounded border border-slate-300 bg-transparent p-0"
                      />
                      <button
                        type="button"
                        aria-label="Remove mark"
                        onClick={() => {
                          commit((p) => ({
                            ...p,
                            stamps: p.stamps.filter((s) => s.id !== activeStamp.id),
                          }));
                          setSelectedStampId(null);
                        }}
                        className="rounded-md p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* MUSIC TAB (LATEST & VIRAL IN ASIA) */}
            {activeTab === 'music' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Viral &amp; Latest in Asia
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchViralAsiaMusic(musicRegion, musicSuggestions.length > 0)}
                      disabled={musicLoading}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] hover:bg-blue-100 disabled:opacity-60 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD]"
                    >
                      {musicLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      <span>{musicLoading ? 'Finding…' : musicSuggestions.length > 0 ? 'Refresh' : 'Suggest Songs'}</span>
                    </button>
                  </div>

                  <select
                    aria-label="Asia music region"
                    value={musicRegion}
                    onChange={(e) => {
                      const next = e.target.value;
                      setMusicRegion(next);
                      void fetchViralAsiaMusic(next, false);
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {ASIA_MUSIC_REGIONS.map((region) => (
                      <option key={region} value={region}>
                        {region}
                      </option>
                    ))}
                  </select>
                </div>

                {musicError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    {musicError}
                  </p>
                )}

                {musicLoading && musicSuggestions.length === 0 && (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1E40AF] dark:text-[#60A5FA]" />
                    <span>Searching the latest viral songs across {musicRegion}…</span>
                  </div>
                )}

                {musicSuggestions.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Trending picks matched to your picture</span>
                      <button
                        type="button"
                        onClick={() => void fetchViralAsiaMusic(musicRegion, true)}
                        disabled={musicLoading}
                        className="inline-flex items-center gap-1 font-medium text-[#1E40AF] hover:underline disabled:opacity-50 dark:text-[#60A5FA]"
                      >
                        <RefreshCw className={`h-3 w-3 ${musicLoading ? 'animate-spin' : ''}`} />
                        <span>More</span>
                      </button>
                    </div>
                    {musicSuggestions.map((track) => {
                      const isAttached =
                        soundtrack?.title === track.title && soundtrack?.artist === track.artist;
                      const isPlaying = previewKey === track.key;
                      return (
                        <div
                          key={track.key}
                          className={`rounded-lg border p-2.5 space-y-2 transition-colors ${
                            isAttached
                              ? 'border-[#1E40AF] bg-blue-50/40 dark:border-[#60A5FA] dark:bg-blue-500/10'
                              : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                              {track.artworkUrl ? (
                                <img
                                  src={track.artworkUrl}
                                  alt={track.title}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Music2 className="h-4 w-4 text-slate-400" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {track.title}
                              </div>
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {track.artist}
                                {track.region ? ` · ${track.region}` : ''}
                              </div>
                              {track.vibe && (
                                <div className="truncate text-[10.5px] text-slate-400 dark:text-slate-500">
                                  {track.vibe}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {track.previewUrl && (
                              <button
                                type="button"
                                onClick={() => void toggleAudition(track)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                                <span>{isPlaying ? 'Stop' : 'Preview'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAttachTrack(track)}
                              className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                isAttached
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#1E40AF] text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]'
                              }`}
                            >
                              {isAttached && <Check className="h-3 w-3" />}
                              <span>{isAttached ? 'Attached' : 'Use Song'}</span>
                            </button>
                            {(track.trackViewUrl || track.sourceUrl) && (
                              <a
                                href={track.trackViewUrl || track.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${track.title}`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {musicSources.length > 0 && (
                      <div className="pt-1 text-[10.5px] text-slate-400 dark:text-slate-500 space-y-0.5">
                        <div>Verified chart sources:</div>
                        <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                          {musicSources.slice(0, 3).map((s, idx) => (
                            <a
                              key={s.url}
                              href={s.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline hover:text-slate-600 dark:hover:text-slate-300 truncate max-w-[200px]"
                            >
                              {s.title || `Source ${idx + 1}`}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Manual Search */}
                <form onSubmit={handleSearchMusic} className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Search Any Song
                  </div>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={musicSearch}
                        onChange={(e) => setMusicSearch(e.target.value)}
                        placeholder="Artist or song title…"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={searchingMusic}
                      className="rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {searchingMusic ? '…' : 'Find'}
                    </button>
                  </div>
                  {searchResults.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pt-1">
                      {searchResults.map((track) => (
                        <div
                          key={track.key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 dark:border-slate-800"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-[11.5px] font-medium text-slate-800 dark:text-slate-100">
                              {track.title}
                            </div>
                            <div className="truncate text-[10.5px] text-slate-500">{track.artist}</div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {track.previewUrl && (
                              <button
                                type="button"
                                onClick={() => void toggleAudition(track)}
                                aria-label={`Preview ${track.title}`}
                                className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                {previewKey === track.key ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAttachTrack(track)}
                              className="rounded bg-[#1E40AF] px-2 py-1 text-[10.5px] font-medium text-white hover:bg-[#1E3A8A]"
                            >
                              Use
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                {/* Attached track audio settings */}
                {soundtrack && (
                  <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Playback Settings
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="h-3 w-3" /> Volume
                        </span>
                        <span className="font-mono tabular-nums">{Math.round((soundtrack.volume ?? 0.75) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={soundtrack.volume ?? 0.75}
                        onChange={(e) =>
                          setSoundtrack((prev) =>
                            prev ? { ...prev, volume: Number(e.target.value) } : prev
                          )
                        }
                        className="w-full accent-[#1E40AF]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                        <span>Start clip at</span>
                        <span className="font-mono tabular-nums">0:{String(soundtrack.startSec ?? 0).padStart(2, '0')}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={25}
                        value={soundtrack.startSec ?? 0}
                        onChange={(e) =>
                          setSoundtrack((prev) =>
                            prev ? { ...prev, startSec: Number(e.target.value) } : prev
                          )
                        }
                        className="w-full accent-[#1E40AF]"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={soundtrack.loop !== false}
                        onChange={(e) =>
                          setSoundtrack((prev) =>
                            prev ? { ...prev, loop: e.target.checked } : prev
                          )
                        }
                        className="rounded accent-[#1E40AF]"
                      />
                      <span>Loop music while viewing picture</span>
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* POST TAB */}
            {activeTab === 'post' && (
              <div className="space-y-3.5">
                {publishError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    {publishError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="studio-title-input" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Title
                    </label>
                    <button
                      type="button"
                      onClick={handleSuggestTitles}
                      disabled={titleAiBusy}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#1E40AF] hover:bg-blue-100 disabled:opacity-60 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD]"
                    >
                      {titleAiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                      <span>Suggest with AI</span>
                    </button>
                  </div>
                  <input
                    id="studio-title-input"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Manila Sunset Weekend"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {titleAiError && <p className="text-[11px] text-red-600 dark:text-red-400">{titleAiError}</p>}
                  {titleSuggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {titleSuggestions.map((s, idx) => (
                        <button
                          key={`${idx}-${s}`}
                          type="button"
                          onClick={() => {
                            setTitle(s);
                            setTitleSuggestions([]);
                          }}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="studio-caption-input" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Caption
                    </label>
                    <button
                      type="button"
                      onClick={handleSuggestCaptions}
                      disabled={captionAiBusy}
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#1E40AF] hover:bg-blue-100 disabled:opacity-60 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD]"
                    >
                      {captionAiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                      <span>Suggest with AI</span>
                    </button>
                  </div>
                  <textarea
                    id="studio-caption-input"
                    rows={2}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Story behind this edited memory…"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {captionAiError && <p className="text-[11px] text-red-600 dark:text-red-400">{captionAiError}</p>}
                  {captionSuggestions.length > 0 && (
                    <div className="space-y-1">
                      {captionSuggestions.map((s, idx) => (
                        <button
                          key={`${idx}-${s.slice(0, 10)}`}
                          type="button"
                          onClick={() => {
                            setCaption(s);
                            setCaptionSuggestions([]);
                          }}
                          className="block w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] text-slate-700 hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={capturedAt}
                      onChange={(e) => setCapturedAt(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  {!isPrivateMode && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Album
                      </label>
                      <select
                        value={albumId}
                        onChange={(e) => setAlbumId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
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
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City or landmark"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Mood
                    </label>
                    <input
                      type="text"
                      value={mood}
                      onChange={(e) => setMood(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tags
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="collage, weekend, sunset"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>

                {people.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {people.map((p) => {
                      const active = personIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setPersonIds((prev) =>
                              prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:text-[#93C5FD]'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {soundtrack
                      ? `Music: ${soundtrack.title} — ${soundtrack.artist}`
                      : 'No music attached yet'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('music')}
                    className="font-medium text-[#1E40AF] hover:underline shrink-0 dark:text-[#60A5FA]"
                  >
                    {soundtrack ? 'Change' : 'Add Song'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePublish}
                  disabled={publishing}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                >
                  {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>
                    {publishing
                      ? isPrivateMode
                        ? 'Saving to My Gallery…'
                        : 'Publishing to Main Page…'
                      : isPrivateMode
                      ? 'Save to My Gallery'
                      : 'Post to Home Page'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Archive Photo Picker Modal */}
      {archivePickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close archive picker"
            onClick={() => setArchivePickerOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          />
          <div className="relative z-10 w-full max-w-2xl max-h-[82vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#0F172A]">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold text-slate-900 dark:text-slate-100">
                Choose Photo from Archive
              </h3>
              <button
                type="button"
                onClick={() => setArchivePickerOpen(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {archivePhotos.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No archive photos available yet. Upload photos from your device instead.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {archivePhotos.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handleAddArchiveMemory(m)}
                    className="group overflow-hidden rounded-lg border border-slate-200 text-left hover:border-[#1E40AF] dark:border-slate-800 dark:hover:border-[#60A5FA]"
                  >
                    <ArchiveThumb
                      mem={m}
                      privateVaultUid={isPrivateMode ? privateVaultUid : null}
                    />
                    <div className="truncate px-2 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                      {m.title}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ArchiveThumb({
  mem,
  privateVaultUid = null,
}: {
  mem: Memory;
  privateVaultUid?: string | null;
}) {
  const direct = resolveAssetKey(mem.assetKey, mem.id);
  const [src, setSrc] = useState(direct);
  useEffect(() => {
    let active = true;
    if (direct) {
      setSrc(direct);
      return;
    }
    (async () => {
      if (privateVaultUid) {
        const priv = await loadUserPrivateThumbnail(privateVaultUid, mem.id);
        if (active && priv) {
          setSrc(priv);
          return;
        }
      }
      const local = await loadThumbnail(mem.id);
      if (active && local) {
        setSrc(local);
        return;
      }
      if (!privateVaultUid) {
        const cloud = await loadPublicThumbnail(mem.id);
        if (active && cloud) setSrc(cloud);
      }
    })();
    return () => {
      active = false;
    };
  }, [mem.id, direct, privateVaultUid]);

  return (
    <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
      {src ? (
        <img
          src={src}
          alt={mem.title}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
        />
      ) : null}
    </div>
  );
}
