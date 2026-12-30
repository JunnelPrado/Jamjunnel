import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertAdminStudioAccess,
  buildCssFilterString,
  canAttachMusicToPost,
  canUseAdminStudio,
  canUseStudio,
  computeCollageRects,
  computeHdTargetSize,
  computeUnsharpMask,
  DEFAULT_ADJUSTMENTS,
  getCanvasDimensions,
  getHdCameraLabel,
  getHdUploadConfig,
  getLayoutSlotCount,
  isHdMemory,
  sanitizeSoundtrack,
  validateStudioPostPayload,
} from './studio';

describe('admin studio access gating', () => {
  it('allows studio editing and music attachment strictly for authorized admins', () => {
    assert.equal(canUseAdminStudio(true), true);
    assert.equal(canUseAdminStudio(false), false);
    assert.equal(canAttachMusicToPost(true), true);
    assert.equal(canAttachMusicToPost(false), false);
    assert.doesNotThrow(() => assertAdminStudioAccess(true));
    assert.throws(() => assertAdminStudioAccess(false), /Only authorized admins/i);
  });

  it('validates studio post payloads and blocks non-admin or empty posts', () => {
    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: false,
        title: 'My Collage',
        slotCount: 2,
        hasRenderedImage: true,
      }).ok,
      false
    );
    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: true,
        title: '   ',
        slotCount: 2,
        hasRenderedImage: true,
      }).ok,
      false
    );
    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: true,
        title: 'Weekend Collage',
        slotCount: 0,
        hasRenderedImage: false,
      }).ok,
      false
    );
    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: true,
        title: 'Weekend Collage',
        slotCount: 3,
        hasRenderedImage: true,
      }).ok,
      true
    );
  });

  it('allows private Photo Studio only for signed-in users without granting admin access', () => {
    assert.equal(canUseStudio(false, false, 'private'), false);
    assert.equal(canUseStudio(false, true, 'private'), true);
    assert.equal(canUseStudio(false, true, 'admin'), false);
    assert.equal(canUseStudio(true, false, 'admin'), true);

    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: false,
        isSignedIn: false,
        mode: 'private',
        title: 'Beach Edit',
        slotCount: 1,
        hasRenderedImage: true,
      }).ok,
      false
    );
    assert.equal(
      validateStudioPostPayload({
        isAuthorizedAdmin: false,
        isSignedIn: true,
        mode: 'private',
        title: 'Beach Edit',
        slotCount: 1,
        hasRenderedImage: true,
      }).ok,
      true
    );
  });
});

describe('collage geometry and canvas presets', () => {
  it('computes non-empty positive rectangles matching each layout slot count', () => {
    const layouts = [
      'single',
      'split-v',
      'split-h',
      'polaroid-2',
      'grid-3-left',
      'magazine-3',
      'strip-3',
      'grid-4',
    ] as const;
    for (const id of layouts) {
      const rects = computeCollageRects(id, 1200, 900, 16);
      assert.equal(rects.length, getLayoutSlotCount(id), `Slot mismatch for ${id}`);
      for (const r of rects) {
        assert.ok(r.w > 100 && r.h > 100, `Tiny rect in ${id}`);
        assert.ok(r.x >= 0 && r.y >= 0, `Negative origin in ${id}`);
      }
    }
  });

  it('returns accurate dimensions for aspect ratios', () => {
    assert.deepEqual(getCanvasDimensions('1:1'), { width: 1080, height: 1080 });
    assert.deepEqual(getCanvasDimensions('9:16'), { width: 900, height: 1600 });
  });
});

describe('filter string and soundtrack sanitizer', () => {
  it('builds valid CSS filter strings from adjustments', () => {
    const neutral = buildCssFilterString(DEFAULT_ADJUSTMENTS);
    assert.equal(neutral, 'brightness(100%) contrast(100%) saturate(100%)');

    const warm = buildCssFilterString({
      ...DEFAULT_ADJUSTMENTS,
      brightness: 108,
      contrast: 112,
      saturation: 90,
      warmth: 20,
      blur: 2,
    });
    assert.match(warm, /sepia\(/);
    assert.match(warm, /blur\(2\.0px\)/);
  });

  it('sanitizes valid soundtracks and strips unsafe URLs', () => {
    assert.equal(sanitizeSoundtrack(null), null);
    assert.equal(sanitizeSoundtrack({ title: 'Only Title', artist: '' }), null);

    const clean = sanitizeSoundtrack({
      title: 'Pantropiko',
      artist: 'BINI',
      region: 'Philippines (OPM / P-Pop)',
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a',
      artworkUrl: 'javascript:alert(1)',
      volume: 1.5,
      startSec: 40,
      loop: true,
      displayStyle: 'card',
    });
    assert.ok(clean);
    assert.equal(clean.previewUrl, 'https://audio-ssl.itunes.apple.com/preview.m4a');
    assert.equal(clean.artworkUrl, undefined);
    assert.equal(clean.volume, 1);
    assert.equal(clean.startSec, 28);
  });
});

describe('HD enhancement logic', () => {
  it('doubles canvas dimensions and upgrades upload config and labels when HD is on', () => {
    assert.deepEqual(getCanvasDimensions('1:1', false), { width: 1080, height: 1080 });
    assert.deepEqual(getCanvasDimensions('1:1', true), { width: 2160, height: 2160 });
    assert.deepEqual(getCanvasDimensions('4:3', true), { width: 2400, height: 1800 });
    assert.deepEqual(getCanvasDimensions('16:9', true), { width: 2560, height: 1440 });

    assert.deepEqual(getHdUploadConfig(false), { maxSide: 1280, quality: 0.85 });
    assert.deepEqual(getHdUploadConfig(true), { maxSide: 2400, quality: 0.94 });

    assert.equal(getHdCameraLabel(1, false), 'Studio Edit');
    assert.equal(getHdCameraLabel(1, true), 'Studio Edit · HD');
    assert.equal(getHdCameraLabel(3, false), 'Studio Collage (3 photos)');
    assert.equal(getHdCameraLabel(3, true), 'Studio Collage (3 photos) · HD');
  });

  it('adds subtle optical clarity to CSS filter string only when HD is enabled', () => {
    assert.equal(
      buildCssFilterString(DEFAULT_ADJUSTMENTS, false),
      'brightness(100%) contrast(100%) saturate(100%)'
    );
    assert.equal(
      buildCssFilterString(DEFAULT_ADJUSTMENTS, true),
      'brightness(100%) contrast(103%) saturate(104%)'
    );
  });

  it('sharpens edge contrast while keeping flat regions and alpha intact', () => {
    // 3x3 RGBA buffer: dark neighbors (100) around bright center (180), alpha = 200
    const edgePixels = new Uint8ClampedArray([
      100, 100, 100, 200,  100, 100, 100, 200,  100, 100, 100, 200,
      100, 100, 100, 200,  180, 180, 180, 200,  100, 100, 100, 200,
      100, 100, 100, 200,  100, 100, 100, 200,  100, 100, 100, 200,
    ]);
    const sharpened = computeUnsharpMask(edgePixels, 3, 3, 0.5);
    const centerIdx = (1 * 3 + 1) * 4;
    assert.ok(sharpened[centerIdx] > edgePixels[centerIdx], 'Center edge pixel should brighten');
    assert.equal(sharpened[centerIdx + 3], 200, 'Alpha channel must be preserved');

    // No-op when amount <= 0
    const untouched = computeUnsharpMask(edgePixels, 3, 3, 0);
    assert.deepEqual(Array.from(untouched), Array.from(edgePixels));

    // Flat buffer remains unchanged
    const flat = new Uint8ClampedArray(3 * 3 * 4).fill(120);
    const flatOut = computeUnsharpMask(flat, 3, 3, 0.6);
    assert.deepEqual(Array.from(flatOut), Array.from(flat));

    // Tiny image (< 3x3) returns safe copy without throwing
    const tiny = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    assert.deepEqual(Array.from(computeUnsharpMask(tiny, 2, 1, 0.5)), Array.from(tiny));
  });

  it('computes smart HD target dimensions and detects HD memories accurately', () => {
    // Low-res photo upscales up to 2x capped at 1920px when HD is on
    assert.deepEqual(computeHdTargetSize(800, 600, true), { width: 1600, height: 1200 });
    assert.deepEqual(computeHdTargetSize(1200, 900, true), { width: 1920, height: 1440 });
    // Very large photo preserves crisp 2400px HD long edge
    assert.deepEqual(computeHdTargetSize(4000, 3000, true), { width: 2400, height: 1800 });
    // Standard mode caps at 1280px
    assert.deepEqual(computeHdTargetSize(4000, 3000, false), { width: 1280, height: 960 });
    assert.deepEqual(computeHdTargetSize(800, 600, false), { width: 800, height: 600 });

    assert.equal(isHdMemory({ tags: ['hd', 'travel'] }), true);
    assert.equal(isHdMemory({ tags: [], cameraLabel: 'HD Video' }), true);
    assert.equal(isHdMemory({ tags: ['beach'], cameraLabel: 'Studio Edit' }), false);
  });
});

