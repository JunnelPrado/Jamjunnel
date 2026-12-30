import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countMaskedPixels,
  dilateMask,
  getMaskBounds,
  inpaintMaskedRegion,
  stampBrushOnMask,
  stampLineOnMask,
} from './objectRemover.ts';

function makeSolidImage(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

function makeVerticalGradient(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const t = y / Math.max(1, h - 1);
    const r = Math.round(60 + t * 140);
    const g = Math.round(110 + t * 100);
    const b = Math.round(210 - t * 60);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

function drawRect(
  buf: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number
): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * w + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
    }
  }
}

function meanAbsError(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  mask: Uint8Array
): number {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 0) continue;
    sum += Math.abs(a[i * 4] - b[i * 4]);
    sum += Math.abs(a[i * 4 + 1] - b[i * 4 + 1]);
    sum += Math.abs(a[i * 4 + 2] - b[i * 4 + 2]);
    count += 3;
  }
  return count > 0 ? sum / count : 0;
}

test('stampBrushOnMask paints and unmasks circular regions with bounds clamping', () => {
  const w = 20;
  const h = 20;
  const mask = new Uint8Array(w * h);
  const added = stampBrushOnMask(mask, w, h, 0, 0, 3, 1);
  assert.ok(added > 0);
  assert.equal(mask[0], 1);
  assert.equal(countMaskedPixels(mask), added);

  const removed = stampBrushOnMask(mask, w, h, 0, 0, 3, 0);
  assert.equal(removed, added);
  assert.equal(countMaskedPixels(mask), 0);
});

test('stampLineOnMask creates continuous strokes across fast drags', () => {
  const w = 40;
  const h = 10;
  const mask = new Uint8Array(w * h);
  stampLineOnMask(mask, w, h, 2, 5, 37, 5, 2, 1);
  for (let x = 2; x <= 37; x++) {
    assert.equal(mask[5 * w + x], 1, `Expected continuous pixel at x=${x}`);
  }
});

test('dilateMask expands mask outward and leaves radius=0 unchanged', () => {
  const w = 21;
  const h = 21;
  const mask = new Uint8Array(w * h);
  mask[10 * w + 10] = 1;

  const same = dilateMask(mask, w, h, 0);
  assert.equal(countMaskedPixels(same), 1);

  const expanded = dilateMask(mask, w, h, 2);
  assert.equal(expanded[10 * w + 12], 1);
  assert.equal(expanded[8 * w + 10], 1);
  assert.equal(expanded[10 * w + 13], 0);
  assert.ok(countMaskedPixels(expanded) > 1);

  const bounds = getMaskBounds(expanded, w, h);
  assert.deepEqual(bounds, { minX: 8, minY: 8, maxX: 12, maxY: 12, width: 5, height: 5 });
});

test('inpaintMaskedRegion cleanly removes dark person silhouette from uniform background', () => {
  const w = 48;
  const h = 48;
  const clean = makeSolidImage(w, h, 180, 205, 230, 222);
  const dirty = new Uint8ClampedArray(clean);
  const mask = new Uint8Array(w * h);

  // Dark foreground person silhouette in the center
  drawRect(dirty, w, 19, 14, 28, 36, 20, 18, 22);
  for (let y = 14; y <= 36; y++) {
    for (let x = 19; x <= 28; x++) {
      mask[y * w + x] = 1;
    }
  }

  const errBefore = meanAbsError(dirty, clean, mask);
  const repaired = inpaintMaskedRegion(dirty, mask, w, h, { dilation: 2, iterations: 16 });
  const errAfter = meanAbsError(repaired, clean, mask);

  assert.ok(errBefore > 150, `Expected large initial error, got ${errBefore}`);
  assert.ok(errAfter < 2.0, `Expected near-exact clean fill, got ${errAfter}`);

  // Alpha strictly preserved everywhere
  for (let i = 0; i < w * h; i++) {
    assert.equal(repaired[i * 4 + 3], 222);
  }

  // Strictly unmasked pixels well outside dilation radius are byte-for-byte identical
  assert.equal(repaired[(2 * w + 2) * 4], dirty[(2 * w + 2) * 4]);
  assert.equal(repaired[(2 * w + 2) * 4 + 1], dirty[(2 * w + 2) * 4 + 1]);
  assert.equal(repaired[(2 * w + 2) * 4 + 2], dirty[(2 * w + 2) * 4 + 2]);
});

test('inpaintMaskedRegion seamlessly reconstructs gradient sky behind large object', () => {
  const w = 80;
  const h = 80;
  const clean = makeVerticalGradient(w, h);
  const dirty = new Uint8ClampedArray(clean);
  const mask = new Uint8Array(w * h);

  // Large dark person silhouette spanning vertical gradient
  drawRect(dirty, w, 30, 20, 48, 56, 15, 15, 18);
  for (let y = 20; y <= 56; y++) {
    for (let x = 30; x <= 48; x++) {
      mask[y * w + x] = 1;
    }
  }

  const errBefore = meanAbsError(dirty, clean, mask);
  const repaired = inpaintMaskedRegion(dirty, mask, w, h, {
    dilation: 2,
    iterations: 20,
    patchRadius: 4,
    featherRadius: 2,
  });
  const errAfter = meanAbsError(repaired, clean, mask);

  assert.ok(errBefore > 100);
  assert.ok(errAfter < 12.0, `Expected smooth gradient reconstruction, got error ${errAfter}`);
});

test('inpaintMaskedRegion safely handles empty mask, full mask, and tiny images', () => {
  const clean = makeSolidImage(6, 6, 100, 150, 200);
  const emptyMask = new Uint8Array(36);
  const outEmpty = inpaintMaskedRegion(clean, emptyMask, 6, 6);
  assert.deepEqual(Array.from(outEmpty), Array.from(clean));

  const fullMask = new Uint8Array(36).fill(1);
  const outFull = inpaintMaskedRegion(clean, fullMask, 6, 6);
  assert.deepEqual(Array.from(outFull), Array.from(clean));

  const tinyMask = new Uint8Array(4);
  tinyMask[0] = 1;
  const tiny = makeSolidImage(2, 2, 50, 100, 150);
  tiny[0] = 250;
  const outTiny = inpaintMaskedRegion(tiny, tinyMask, 2, 2, { dilation: 0 });
  assert.equal(outTiny[0], 50);
});
