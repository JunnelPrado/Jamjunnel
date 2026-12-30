import type { MemorySoundtrack } from '../types';

export type CollageLayoutId =
  | 'single'
  | 'split-v'
  | 'split-h'
  | 'grid-3-left'
  | 'strip-3'
  | 'grid-4'
  | 'polaroid-2'
  | 'magazine-3';

export type AspectRatioId = '1:1' | '4:3' | '4:5' | '16:9' | '9:16';

export type FilterPresetId =
  | 'original'
  | 'golden'
  | 'film'
  | 'coastal'
  | 'mono'
  | 'vintage'
  | 'vivid'
  | 'soft';

export interface ImageAdjustments {
  preset: FilterPresetId;
  brightness: number; // 50..150 (default 100)
  contrast: number; // 50..150 (default 100)
  saturation: number; // 0..200 (default 100)
  warmth: number; // -50..50 (default 0)
  blur: number; // 0..10 px (default 0)
  vignette: number; // 0..100 (default 0)
  rotateDeg: number; // -180..180 (default 0)
  flipH: boolean;
  flipV: boolean;
}

export interface LayoutSlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
  rotationDeg?: number;
  polaroidFrame?: boolean;
}

export interface CollageLayoutSpec {
  id: CollageLayoutId;
  label: string;
  slots: number;
  description: string;
}

export type StudioMode = 'admin' | 'private';

export interface StudioPostValidationInput {
  isAuthorizedAdmin: boolean;
  isSignedIn?: boolean;
  mode?: StudioMode;
  title: string;
  slotCount: number;
  hasRenderedImage: boolean;
}

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  preset: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  blur: 0,
  vignette: 0,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
};

export const FILTER_PRESETS: Record<
  FilterPresetId,
  { label: string; brightness: number; contrast: number; saturation: number; warmth: number; vignette: number }
> = {
  original: { label: 'Original', brightness: 100, contrast: 100, saturation: 100, warmth: 0, vignette: 0 },
  golden: { label: 'Golden Hour', brightness: 106, contrast: 106, saturation: 118, warmth: 24, vignette: 18 },
  film: { label: 'Film Warm', brightness: 102, contrast: 112, saturation: 92, warmth: 18, vignette: 24 },
  coastal: { label: 'Coastal', brightness: 105, contrast: 104, saturation: 114, warmth: -14, vignette: 8 },
  mono: { label: 'Monochrome', brightness: 102, contrast: 118, saturation: 0, warmth: 0, vignette: 22 },
  vintage: { label: 'Matte Film', brightness: 104, contrast: 90, saturation: 78, warmth: 22, vignette: 28 },
  vivid: { label: 'Crisp Vivid', brightness: 104, contrast: 114, saturation: 132, warmth: 4, vignette: 10 },
  soft: { label: 'Soft Fade', brightness: 108, contrast: 88, saturation: 88, warmth: 10, vignette: 12 },
};

export const COLLAGE_LAYOUTS: CollageLayoutSpec[] = [
  { id: 'single', label: 'Single', slots: 1, description: 'Full-frame photo editor' },
  { id: 'split-v', label: 'Side by Side', slots: 2, description: '2 vertical columns' },
  { id: 'split-h', label: 'Top & Bottom', slots: 2, description: '2 horizontal rows' },
  { id: 'polaroid-2', label: 'Dual Prints', slots: 2, description: 'Overlapping tilted prints' },
  { id: 'grid-3-left', label: 'Feature Left', slots: 3, description: '1 tall + 2 stacked' },
  { id: 'magazine-3', label: 'Editorial', slots: 3, description: 'Hero top + 2 below' },
  { id: 'strip-3', label: 'Film Strip', slots: 3, description: '3 equal vertical panels' },
  { id: 'grid-4', label: '2×2 Grid', slots: 4, description: 'Balanced 4-photo grid' },
];

export const ASPECT_RATIO_DIMENSIONS: Record<AspectRatioId, { width: number; height: number; label: string }> = {
  '1:1': { width: 1080, height: 1080, label: '1:1 Square' },
  '4:3': { width: 1200, height: 900, label: '4:3 Landscape' },
  '4:5': { width: 1080, height: 1350, label: '4:5 Portrait' },
  '16:9': { width: 1280, height: 720, label: '16:9 Wide' },
  '9:16': { width: 900, height: 1600, label: '9:16 Story' },
};

export const ASIA_MUSIC_REGIONS = [
  'All Asia',
  'Philippines (OPM / P-Pop)',
  'Korea (K-Pop)',
  'Japan (J-Pop)',
  'Thailand / SEA',
  'Taiwan / C-Pop',
] as const;

export function canUseAdminStudio(isAuthorizedAdmin: boolean): boolean {
  return isAuthorizedAdmin === true;
}

export function canUseStudio(
  isAuthorizedAdmin: boolean,
  isSignedIn = false,
  mode: StudioMode = 'admin'
): boolean {
  return mode === 'private' ? isSignedIn === true : isAuthorizedAdmin === true;
}

export function canAttachMusicToPost(isAuthorizedAdmin: boolean): boolean {
  return isAuthorizedAdmin === true;
}

export function assertAdminStudioAccess(
  isAuthorizedAdmin: boolean,
  action = 'use the Creative Studio'
): void {
  if (!isAuthorizedAdmin) {
    throw new Error(`Only authorized admins can ${action}.`);
  }
}

export function validateStudioPostPayload(input: StudioPostValidationInput): {
  ok: boolean;
  error?: string;
} {
  const mode: StudioMode = input.mode === 'private' ? 'private' : 'admin';
  if (!canUseStudio(input.isAuthorizedAdmin, Boolean(input.isSignedIn), mode)) {
    return {
      ok: false,
      error:
        mode === 'private'
          ? 'Please sign in with your account to save edited photos to your Gallery.'
          : 'Only authorized admins can edit and post from the Studio.',
    };
  }
  if (!input.hasRenderedImage || input.slotCount <= 0) {
    return {
      ok: false,
      error:
        mode === 'private'
          ? 'Add at least one photo before saving to your Gallery.'
          : 'Add at least one photo before publishing to the main page.',
    };
  }
  if (!input.title.trim()) {
    return {
      ok: false,
      error:
        mode === 'private'
          ? 'Enter a title before saving to your Gallery.'
          : 'Enter a title (or use AI Suggest) before publishing.',
    };
  }
  return { ok: true };
}

export function getLayoutSlotCount(layoutId: CollageLayoutId): number {
  return COLLAGE_LAYOUTS.find((l) => l.id === layoutId)?.slots ?? 1;
}

export function getCanvasDimensions(
  ratio: AspectRatioId,
  hdEnabled = false
): { width: number; height: number } {
  const spec = ASPECT_RATIO_DIMENSIONS[ratio] || ASPECT_RATIO_DIMENSIONS['4:3'];
  const multiplier = hdEnabled ? 2 : 1;
  return { width: spec.width * multiplier, height: spec.height * multiplier };
}

export function getHdUploadConfig(hdEnabled: boolean): { maxSide: number; quality: number } {
  return hdEnabled ? { maxSide: 2400, quality: 0.94 } : { maxSide: 1280, quality: 0.85 };
}

export function getHdCameraLabel(slotCount: number, hdEnabled: boolean): string {
  const base = slotCount > 1 ? `Studio Collage (${slotCount} photos)` : 'Studio Edit';
  return hdEnabled ? `${base} · HD` : base;
}

export const HD_VIDEO_FILTER_CLASS = 'contrast-[1.06] saturate-[1.06] brightness-[1.02]';

export function computeHdTargetSize(
  width: number,
  height: number,
  hdEnabled: boolean
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width || 1));
  const safeH = Math.max(1, Math.round(height || 1));
  const longEdge = Math.max(safeW, safeH);

  let scale = 1;
  if (hdEnabled) {
    if (longEdge < 1920) {
      // Smart upscale smaller photos up to 2x (capped at 1920px) for genuine HD output
      scale = Math.min(2, 1920 / longEdge);
    } else if (longEdge > 2400) {
      scale = 2400 / longEdge;
    }
  } else if (longEdge > 1280) {
    scale = 1280 / longEdge;
  }

  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function isHdMemory(memory: { tags?: string[]; cameraLabel?: string | null }): boolean {
  if (Array.isArray(memory.tags) && memory.tags.some((t) => t.toLowerCase() === 'hd')) {
    return true;
  }
  return Boolean(memory.cameraLabel && /\bHD\b/.test(memory.cameraLabel));
}

export function computeCollageRects(
  layoutId: CollageLayoutId,
  width: number,
  height: number,
  gap: number
): LayoutSlotRect[] {
  const safeGap = Math.max(0, Math.min(48, Math.round(gap)));
  const innerW = Math.max(10, width - safeGap * 2);
  const innerH = Math.max(10, height - safeGap * 2);

  switch (layoutId) {
    case 'single':
      return [{ x: safeGap, y: safeGap, w: innerW, h: innerH }];

    case 'split-v': {
      const colW = (innerW - safeGap) / 2;
      return [
        { x: safeGap, y: safeGap, w: colW, h: innerH },
        { x: safeGap + colW + safeGap, y: safeGap, w: colW, h: innerH },
      ];
    }

    case 'split-h': {
      const rowH = (innerH - safeGap) / 2;
      return [
        { x: safeGap, y: safeGap, w: innerW, h: rowH },
        { x: safeGap, y: safeGap + rowH + safeGap, w: innerW, h: rowH },
      ];
    }

    case 'polaroid-2': {
      const cardW = width * 0.56;
      const cardH = height * 0.66;
      return [
        {
          x: width * 0.08,
          y: height * 0.14,
          w: cardW,
          h: cardH,
          rotationDeg: -4.5,
          polaroidFrame: true,
        },
        {
          x: width * 0.36,
          y: height * 0.2,
          w: cardW,
          h: cardH,
          rotationDeg: 4,
          polaroidFrame: true,
        },
      ];
    }

    case 'grid-3-left': {
      const leftW = (innerW - safeGap) * 0.58;
      const rightW = innerW - safeGap - leftW;
      const rightH = (innerH - safeGap) / 2;
      return [
        { x: safeGap, y: safeGap, w: leftW, h: innerH },
        { x: safeGap + leftW + safeGap, y: safeGap, w: rightW, h: rightH },
        { x: safeGap + leftW + safeGap, y: safeGap + rightH + safeGap, w: rightW, h: rightH },
      ];
    }

    case 'magazine-3': {
      const topH = (innerH - safeGap) * 0.6;
      const botH = innerH - safeGap - topH;
      const halfW = (innerW - safeGap) / 2;
      return [
        { x: safeGap, y: safeGap, w: innerW, h: topH },
        { x: safeGap, y: safeGap + topH + safeGap, w: halfW, h: botH },
        { x: safeGap + halfW + safeGap, y: safeGap + topH + safeGap, w: halfW, h: botH },
      ];
    }

    case 'strip-3': {
      const colW = (innerW - safeGap * 2) / 3;
      return [
        { x: safeGap, y: safeGap, w: colW, h: innerH },
        { x: safeGap + colW + safeGap, y: safeGap, w: colW, h: innerH },
        { x: safeGap + (colW + safeGap) * 2, y: safeGap, w: colW, h: innerH },
      ];
    }

    case 'grid-4': {
      const colW = (innerW - safeGap) / 2;
      const rowH = (innerH - safeGap) / 2;
      return [
        { x: safeGap, y: safeGap, w: colW, h: rowH },
        { x: safeGap + colW + safeGap, y: safeGap, w: colW, h: rowH },
        { x: safeGap, y: safeGap + rowH + safeGap, w: colW, h: rowH },
        { x: safeGap + colW + safeGap, y: safeGap + rowH + safeGap, w: colW, h: rowH },
      ];
    }

    default:
      return [{ x: safeGap, y: safeGap, w: innerW, h: innerH }];
  }
}

export function buildCssFilterString(adj: ImageAdjustments, hdEnabled = false): string {
  const contrastBoost = hdEnabled ? 3 : 0;
  const satBoost = hdEnabled ? 4 : 0;
  const b = Math.max(20, Math.min(200, adj.brightness));
  const c = Math.max(20, Math.min(200, adj.contrast + contrastBoost));
  const s = Math.max(0, Math.min(240, adj.saturation + satBoost));
  const sepia = adj.warmth > 0 ? Math.min(60, adj.warmth * 0.9) : 0;
  const hueRotate = adj.warmth < 0 ? Math.max(-25, adj.warmth * 0.45) : 0;
  const parts = [`brightness(${b}%)`, `contrast(${c}%)`, `saturate(${s}%)`];
  if (sepia > 0.5) parts.push(`sepia(${sepia.toFixed(1)}%)`);
  if (Math.abs(hueRotate) > 0.5) parts.push(`hue-rotate(${hueRotate.toFixed(1)}deg)`);
  if (adj.blur > 0.05) parts.push(`blur(${Math.min(12, adj.blur).toFixed(1)}px)`);
  return parts.join(' ');
}

/**
 * Pure 3x3 unsharp-mask edge sharpening pass over an RGBA pixel buffer.
 * Returns a new Uint8ClampedArray with sharpened RGB channels and untouched alpha.
 */
export function computeUnsharpMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 0.35
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels);
  if (
    amount <= 0 ||
    width < 3 ||
    height < 3 ||
    pixels.length < width * height * 4
  ) {
    return out;
  }

  const strength = Math.min(2, amount);
  const rowStride = width * 4;

  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * rowStride;
    for (let x = 1; x < width - 1; x++) {
      const i = rowOff + x * 4;
      const top = i - rowStride;
      const bot = i + rowStride;

      for (let ch = 0; ch < 3; ch++) {
        const center = pixels[i + ch];
        // Weighted 3x3 Gaussian-like blur kernel (sum = 16)
        const blur =
          (pixels[top + ch - 4] +
            2 * pixels[top + ch] +
            pixels[top + ch + 4] +
            2 * pixels[i + ch - 4] +
            4 * center +
            2 * pixels[i + ch + 4] +
            pixels[bot + ch - 4] +
            2 * pixels[bot + ch] +
            pixels[bot + ch + 4]) /
          16;
        const sharpened = center + strength * (center - blur);
        out[i + ch] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : Math.round(sharpened);
      }
      out[i + 3] = pixels[i + 3];
    }
  }

  return out;
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSoundtrack(
  track: MemorySoundtrack | null | undefined
): MemorySoundtrack | null {
  if (!track || typeof track !== 'object') return null;
  const title = typeof track.title === 'string' ? track.title.trim().slice(0, 140) : '';
  const artist = typeof track.artist === 'string' ? track.artist.trim().slice(0, 140) : '';
  if (!title || !artist) return null;

  const volume =
    typeof track.volume === 'number' && Number.isFinite(track.volume)
      ? Math.max(0, Math.min(1, Number(track.volume.toFixed(2))))
      : 0.75;
  const startSec =
    typeof track.startSec === 'number' && Number.isFinite(track.startSec)
      ? Math.max(0, Math.min(28, Math.round(track.startSec)))
      : 0;
  const displayStyle: MemorySoundtrack['displayStyle'] =
    track.displayStyle === 'minimal' || track.displayStyle === 'ambient'
      ? track.displayStyle
      : 'card';

  return {
    title,
    artist,
    ...(typeof track.region === 'string' && track.region.trim()
      ? { region: track.region.trim().slice(0, 80) }
      : {}),
    ...(typeof track.vibe === 'string' && track.vibe.trim()
      ? { vibe: track.vibe.trim().slice(0, 220) }
      : {}),
    ...(isSafeHttpUrl(track.previewUrl) ? { previewUrl: track.previewUrl.trim() } : {}),
    ...(isSafeHttpUrl(track.artworkUrl) ? { artworkUrl: track.artworkUrl.trim() } : {}),
    ...(isSafeHttpUrl(track.trackViewUrl) ? { trackViewUrl: track.trackViewUrl.trim() } : {}),
    ...(isSafeHttpUrl(track.sourceUrl) ? { sourceUrl: track.sourceUrl.trim() } : {}),
    volume,
    startSec,
    loop: track.loop !== false,
    displayStyle,
  };
}
