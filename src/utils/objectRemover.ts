/**
 * Pure client-side multi-scale background people & object removal engine.
 *
 * Pipeline:
 * 1. Disk mask dilation (`dilateMask`) engulfs halos, hair wisps, and cast shadows.
 * 2. Coarse-to-fine pyramid harmonic diffusion fills large silhouettes with seamless
 *    sky, wall, water, or bokeh color gradients matching all surrounding borders.
 * 3. Boundary-first exemplar patch synthesis matches nearby clean textures (foliage,
 *    grass, sand, pavement, grain) using RGB SSD over known pixels + spatial bias,
 *    blended smoothly via an adaptive local-variance gate.
 * 4. Feathered seam blending eliminates hard cutout edges while keeping every pixel
 *    outside the dilated mask byte-for-byte untouched and preserving alpha.
 */

export interface InpaintOptions {
  /** Pixels to expand the painted mask to engulf shadows & halos. Default: 3. */
  dilation?: number;
  /** Harmonic relaxation iterations at the working resolution. Default: 12. */
  iterations?: number;
  /** Half-width of exemplar texture patches in pixels (2..6). Default: 4. */
  patchRadius?: number;
  /** Soft seam feather width in pixels inside the dilated mask border. Default: 3. */
  featherRadius?: number;
  /** Whether to run exemplar texture synthesis on top of harmonic fill. Default: true. */
  textureSynthesis?: boolean;
}

export interface MaskBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Stamps a solid circular brush stroke onto a binary mask (`0` = keep, `1` = remove).
 * Returns the number of pixels whose value changed.
 */
export function stampBrushOnMask(
  mask: Uint8Array,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  value: 0 | 1 = 1
): number {
  if (width <= 0 || height <= 0 || radius <= 0) return 0;
  const r = Math.max(0.5, radius);
  const r2 = r * r;
  const x0 = clamp(Math.floor(cx - r), 0, width - 1);
  const x1 = clamp(Math.ceil(cx + r), 0, width - 1);
  const y0 = clamp(Math.floor(cy - r), 0, height - 1);
  const y1 = clamp(Math.ceil(cy + r), 0, height - 1);

  let changed = 0;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    const rowOffset = y * width;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy2 <= r2) {
        const idx = rowOffset + x;
        if (mask[idx] !== value) {
          mask[idx] = value;
          changed++;
        }
      }
    }
  }
  return changed;
}

/**
 * Stamps a continuous line stroke between two points on a binary mask so fast
 * pointer drags never leave gaps.
 */
export function stampLineOnMask(
  mask: Uint8Array,
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  value: 0 | 1 = 1
): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(1, radius * 0.25);
  const steps = Math.max(1, Math.ceil(dist / step));
  let changed = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    changed += stampBrushOnMask(mask, width, height, x0 + dx * t, y0 + dy * t, radius, value);
  }
  return changed;
}

/**
 * Counts how many pixels are currently marked for removal (`mask[i] > 0`).
 */
export function countMaskedPixels(mask: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] > 0) count++;
  }
  return count;
}

/**
 * Computes the tight bounding box around all masked pixels, or `null` if empty.
 */
export function getMaskBounds(
  mask: Uint8Array,
  width: number,
  height: number
): MaskBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Expands a binary mask outward by a circular Euclidean radius so shadows,
 * hair outlines, and anti-aliased edge halos are cleanly included in the repair.
 */
export function dilateMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  const out = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) out[i] = mask[i] > 0 ? 1 : 0;

  const r = Math.floor(radius);
  if (r <= 0 || width <= 0 || height <= 0) return out;

  // Precompute disk offsets once
  const offsets: Array<[number, number]> = [];
  const r2 = r * r;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= r2 && (dx !== 0 || dy !== 0)) {
        offsets.push([dx, dy]);
      }
    }
  }

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] === 0) continue;
      // Only dilate from boundary pixels for huge speedup on large masks
      const isInterior =
        x > 0 &&
        x < width - 1 &&
        y > 0 &&
        y < height - 1 &&
        mask[row + x - 1] > 0 &&
        mask[row + x + 1] > 0 &&
        mask[row - width + x] > 0 &&
        mask[row + width + x] > 0;
      if (isInterior) continue;

      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          out[ny * width + nx] = 1;
        }
      }
    }
  }

  return out;
}

interface PyramidLevel {
  width: number;
  height: number;
  /** Float RGB buffer (length = width * height * 3). */
  rgb: Float32Array;
  /** Binary hole mask (`1` = hole, `0` = known). */
  mask: Uint8Array;
}

function downsampleLevel(src: PyramidLevel): PyramidLevel {
  const w = Math.max(1, Math.floor(src.width / 2));
  const h = Math.max(1, Math.floor(src.height / 2));
  const rgb = new Float32Array(w * h * 3);
  const mask = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const sy0 = Math.min(src.height - 1, y * 2);
    const sy1 = Math.min(src.height - 1, sy0 + 1);
    for (let x = 0; x < w; x++) {
      const sx0 = Math.min(src.width - 1, x * 2);
      const sx1 = Math.min(src.width - 1, sx0 + 1);

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let knownCount = 0;

      const coords = [
        sy0 * src.width + sx0,
        sy0 * src.width + sx1,
        sy1 * src.width + sx0,
        sy1 * src.width + sx1,
      ];

      for (let k = 0; k < 4; k++) {
        const ci = coords[k];
        if (src.mask[ci] === 0) {
          sr += src.rgb[ci * 3];
          sg += src.rgb[ci * 3 + 1];
          sb += src.rgb[ci * 3 + 2];
          knownCount++;
        }
      }

      const di = y * w + x;
      if (knownCount > 0) {
        rgb[di * 3] = sr / knownCount;
        rgb[di * 3 + 1] = sg / knownCount;
        rgb[di * 3 + 2] = sb / knownCount;
        mask[di] = 0;
      } else {
        mask[di] = 1;
      }
    }
  }

  return { width: w, height: h, rgb, mask };
}

/**
 * Seeds every hole pixel in a level via outward iterative neighbor averaging so
 * Gauss-Seidel harmonic diffusion converges rapidly from a clean initial state.
 */
function seedHoleFromNeighbors(level: PyramidLevel): void {
  const { width, height, rgb, mask } = level;
  const filled = new Uint8Array(width * height);
  for (let i = 0; i < filled.length; i++) filled[i] = mask[i] === 0 ? 1 : 0;

  let remaining = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i] === 1) remaining++;
  if (remaining === 0) return;

  const maxPasses = width + height;
  const nextFilled: number[] = [];

  for (let pass = 0; pass < maxPasses && remaining > 0; pass++) {
    nextFilled.length = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const i = row + x;
        if (filled[i] === 1) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let wt = 0;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const ni = ny * width + nx;
            if (filled[ni] === 1) {
              const w = dx === 0 || dy === 0 ? 1.0 : 0.707;
              sr += rgb[ni * 3] * w;
              sg += rgb[ni * 3 + 1] * w;
              sb += rgb[ni * 3 + 2] * w;
              wt += w;
            }
          }
        }

        if (wt > 0) {
          rgb[i * 3] = sr / wt;
          rgb[i * 3 + 1] = sg / wt;
          rgb[i * 3 + 2] = sb / wt;
          nextFilled.push(i);
        }
      }
    }

    if (nextFilled.length === 0) break;
    for (let k = 0; k < nextFilled.length; k++) {
      filled[nextFilled[k]] = 1;
    }
    remaining -= nextFilled.length;
  }
}

/**
 * Runs 8-neighbor harmonic Gauss-Seidel relaxation strictly over hole pixels.
 * Produces smooth, seamless sky/wall/water/bokeh gradients even across large silhouettes.
 */
function relaxHarmonic(
  rgb: Float32Array,
  mask: Uint8Array,
  width: number,
  height: number,
  iterations: number,
  bounds?: MaskBounds
): void {
  const x0 = bounds ? Math.max(0, bounds.minX - 1) : 0;
  const y0 = bounds ? Math.max(0, bounds.minY - 1) : 0;
  const x1 = bounds ? Math.min(width - 1, bounds.maxX + 1) : width - 1;
  const y1 = bounds ? Math.min(height - 1, bounds.maxY + 1) : height - 1;

  for (let iter = 0; iter < iterations; iter++) {
    const forward = (iter & 1) === 0;
    const ys = forward ? y0 : y1;
    const ye = forward ? y1 + 1 : y0 - 1;
    const yStep = forward ? 1 : -1;
    const xs = forward ? x0 : x1;
    const xe = forward ? x1 + 1 : x0 - 1;
    const xStep = forward ? 1 : -1;

    for (let y = ys; y !== ye; y += yStep) {
      const row = y * width;
      for (let x = xs; x !== xe; x += xStep) {
        const i = row + x;
        if (mask[i] === 0) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let wt = 0;

        if (x > 0) {
          const ni = i - 1;
          sr += rgb[ni * 3];
          sg += rgb[ni * 3 + 1];
          sb += rgb[ni * 3 + 2];
          wt += 1;
        }
        if (x < width - 1) {
          const ni = i + 1;
          sr += rgb[ni * 3];
          sg += rgb[ni * 3 + 1];
          sb += rgb[ni * 3 + 2];
          wt += 1;
        }
        if (y > 0) {
          const ni = i - width;
          sr += rgb[ni * 3];
          sg += rgb[ni * 3 + 1];
          sb += rgb[ni * 3 + 2];
          wt += 1;
        }
        if (y < height - 1) {
          const ni = i + width;
          sr += rgb[ni * 3];
          sg += rgb[ni * 3 + 1];
          sb += rgb[ni * 3 + 2];
          wt += 1;
        }
        // Subtle diagonal terms suppress axis-aligned banding on angled horizons
        if (x > 0 && y > 0) {
          const ni = i - width - 1;
          sr += rgb[ni * 3] * 0.5;
          sg += rgb[ni * 3 + 1] * 0.5;
          sb += rgb[ni * 3 + 2] * 0.5;
          wt += 0.5;
        }
        if (x < width - 1 && y > 0) {
          const ni = i - width + 1;
          sr += rgb[ni * 3] * 0.5;
          sg += rgb[ni * 3 + 1] * 0.5;
          sb += rgb[ni * 3 + 2] * 0.5;
          wt += 0.5;
        }
        if (x > 0 && y < height - 1) {
          const ni = i + width - 1;
          sr += rgb[ni * 3] * 0.5;
          sg += rgb[ni * 3 + 1] * 0.5;
          sb += rgb[ni * 3 + 2] * 0.5;
          wt += 0.5;
        }
        if (x < width - 1 && y < height - 1) {
          const ni = i + width + 1;
          sr += rgb[ni * 3] * 0.5;
          sg += rgb[ni * 3 + 1] * 0.5;
          sb += rgb[ni * 3 + 2] * 0.5;
          wt += 0.5;
        }

        if (wt > 0) {
          rgb[i * 3] = sr / wt;
          rgb[i * 3 + 1] = sg / wt;
          rgb[i * 3 + 2] = sb / wt;
        }
      }
    }
  }
}

/**
 * Upsamples hole pixel colors from a coarser level using bilinear interpolation.
 */
function upsampleHoleFromCoarse(coarse: PyramidLevel, fine: PyramidLevel): void {
  const { width: fw, height: fh, rgb: frgb, mask: fmask } = fine;
  const { width: cw, height: ch, rgb: crgb } = coarse;
  const scaleX = cw / fw;
  const scaleY = ch / fh;

  for (let y = 0; y < fh; y++) {
    const cy = clamp((y + 0.5) * scaleY - 0.5, 0, ch - 1);
    const y0 = Math.floor(cy);
    const y1 = Math.min(ch - 1, y0 + 1);
    const ty = cy - y0;

    const row = y * fw;
    for (let x = 0; x < fw; x++) {
      const i = row + x;
      if (fmask[i] === 0) continue;

      const cx = clamp((x + 0.5) * scaleX - 0.5, 0, cw - 1);
      const x0 = Math.floor(cx);
      const x1 = Math.min(cw - 1, x0 + 1);
      const tx = cx - x0;

      const i00 = (y0 * cw + x0) * 3;
      const i10 = (y0 * cw + x1) * 3;
      const i01 = (y1 * cw + x0) * 3;
      const i11 = (y1 * cw + x1) * 3;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      frgb[i * 3] = crgb[i00] * w00 + crgb[i10] * w10 + crgb[i01] * w01 + crgb[i11] * w11;
      frgb[i * 3 + 1] =
        crgb[i00 + 1] * w00 + crgb[i10 + 1] * w10 + crgb[i01 + 1] * w01 + crgb[i11 + 1] * w11;
      frgb[i * 3 + 2] =
        crgb[i00 + 2] * w00 + crgb[i10 + 2] * w10 + crgb[i01 + 2] * w01 + crgb[i11 + 2] * w11;
    }
  }
}

/**
 * Computes approximate Euclidean distance from every hole pixel to the nearest
 * known pixel using a 2-pass chamfer distance transform (0 outside the mask).
 */
function computeHoleBorderDistance(
  mask: Uint8Array,
  width: number,
  height: number
): Float32Array {
  const INF = 1e6;
  const dist = new Float32Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    dist[i] = mask[i] === 0 ? 0 : INF;
  }

  // Forward pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x > 0 && dist[i - 1] + 1 < d) d = dist[i - 1] + 1;
      if (y > 0 && dist[i - width] + 1 < d) d = dist[i - width] + 1;
      if (x > 0 && y > 0 && dist[i - width - 1] + 1.414 < d) d = dist[i - width - 1] + 1.414;
      if (x < width - 1 && y > 0 && dist[i - width + 1] + 1.414 < d) d = dist[i - width + 1] + 1.414;
      dist[i] = d;
    }
  }

  // Backward pass
  for (let y = height - 1; y >= 0; y--) {
    const row = y * width;
    for (let x = width - 1; x >= 0; x--) {
      const i = row + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x < width - 1 && dist[i + 1] + 1 < d) d = dist[i + 1] + 1;
      if (y < height - 1 && dist[i + width] + 1 < d) d = dist[i + width] + 1;
      if (x < width - 1 && y < height - 1 && dist[i + width + 1] + 1.414 < d) {
        d = dist[i + width + 1] + 1.414;
      }
      if (x > 0 && y < height - 1 && dist[i + width - 1] + 1.414 < d) {
        d = dist[i + width - 1] + 1.414;
      }
      dist[i] = d;
    }
  }

  return dist;
}

/**
 * Estimates the local texture standard deviation inside the clean ring surrounding
 * the masked object. Returns a value roughly in `0..80`.
 */
function estimateRingTextureStd(
  rgb: Float32Array,
  mask: Uint8Array,
  width: number,
  height: number,
  bounds: MaskBounds
): number {
  const pad = clamp(Math.round(Math.max(bounds.width, bounds.height) * 0.25), 8, 28);
  const x0 = Math.max(0, bounds.minX - pad);
  const x1 = Math.min(width - 1, bounds.maxX + pad);
  const y0 = Math.max(0, bounds.minY - pad);
  const y1 = Math.min(height - 1, bounds.maxY + pad);

  let diffSum = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / 48));

  for (let y = y0; y <= y1; y += step) {
    const row = y * width;
    for (let x = x0; x <= x1; x += step) {
      const i = row + x;
      if (mask[i] !== 0) continue;
      if (x + 1 <= x1 && mask[i + 1] === 0) {
        const dr = rgb[i * 3] - rgb[(i + 1) * 3];
        const dg = rgb[i * 3 + 1] - rgb[(i + 1) * 3 + 1];
        const db = rgb[i * 3 + 2] - rgb[(i + 1) * 3 + 2];
        diffSum += Math.abs(dr) + Math.abs(dg) + Math.abs(db);
        count += 3;
      }
      if (y + 1 <= y1 && mask[i + width] === 0) {
        const dr = rgb[i * 3] - rgb[(i + width) * 3];
        const dg = rgb[i * 3 + 1] - rgb[(i + width) * 3 + 1];
        const db = rgb[i * 3 + 2] - rgb[(i + width) * 3 + 2];
        diffSum += Math.abs(dr) + Math.abs(dg) + Math.abs(db);
        count += 3;
      }
    }
  }

  return count > 0 ? diffSum / count : 0;
}

/**
 * Synthesizes crisp matching background texture over the harmonically initialized
 * hole pixels by borrowing clean local patches with the lowest boundary RGB SSD.
 * Overlapping patches are accumulated with smooth radial weights so no tile grid shows.
 */
function synthesizeExemplarTexture(
  rgb: Float32Array,
  origMask: Uint8Array,
  width: number,
  height: number,
  bounds: MaskBounds,
  patchRadius: number
): void {
  const pr = clamp(Math.round(patchRadius), 2, 6);
  const textureStrength = estimateRingTextureStd(rgb, origMask, width, height, bounds);
  // Skip texture stamping on ultra-flat studio backgrounds where harmonic fill is already exact
  if (textureStrength < 1.2) return;

  // Map local texture energy to blend weight: gentle grain on smooth sky, crisp detail on grass/walls
  const blendAlpha = clamp((textureStrength - 1.0) / 14.0, 0.18, 0.78);

  // Build candidate pool of fully-clean source patch centers around the hole bounding box
  const margin = clamp(Math.round(Math.max(bounds.width, bounds.height) * 0.65) + 16, 20, 96);
  const sx0 = Math.max(pr, bounds.minX - margin);
  const sx1 = Math.min(width - 1 - pr, bounds.maxX + margin);
  const sy0 = Math.max(pr, bounds.minY - margin);
  const sy1 = Math.min(height - 1 - pr, bounds.maxY + margin);

  // Sample stride scales adaptively so candidate list stays fast (< ~220 patches)
  const area = Math.max(1, (sx1 - sx0) * (sy1 - sy0));
  const candStep = Math.max(2, Math.ceil(Math.sqrt(area / 220)));

  const candX: number[] = [];
  const candY: number[] = [];

  for (let y = sy0; y <= sy1; y += candStep) {
    for (let x = sx0; x <= sx1; x += candStep) {
      // Ensure the entire patch window around (x, y) is strictly clean (no masked pixels)
      let clean = true;
      for (let dy = -pr; dy <= pr && clean; dy += 2) {
        const row = (y + dy) * width;
        for (let dx = -pr; dx <= pr; dx += 2) {
          if (origMask[row + x + dx] !== 0) {
            clean = false;
            break;
          }
        }
      }
      // Also check corners explicitly
      if (
        clean &&
        origMask[(y - pr) * width + (x - pr)] === 0 &&
        origMask[(y - pr) * width + (x + pr)] === 0 &&
        origMask[(y + pr) * width + (x - pr)] === 0 &&
        origMask[(y + pr) * width + (x + pr)] === 0
      ) {
        candX.push(x);
        candY.push(y);
      }
    }
  }

  if (candX.length === 0) return;

  // Build radial Gaussian feather weights for smooth overlapping patch accumulation
  const side = pr * 2 + 1;
  const weightLUT = new Float32Array(side * side);
  const sigma2 = Math.max(1, (pr * 0.72) * (pr * 0.72) * 2);
  for (let dy = -pr; dy <= pr; dy++) {
    for (let dx = -pr; dx <= pr; dx++) {
      weightLUT[(dy + pr) * side + (dx + pr)] = Math.exp(-(dx * dx + dy * dy) / sigma2);
    }
  }

  const accR = new Float32Array(width * height);
  const accG = new Float32Array(width * height);
  const accB = new Float32Array(width * height);
  const accW = new Float32Array(width * height);

  // Tile stride slightly under patch radius for seamless overlap
  const tileStep = Math.max(2, Math.floor(pr * 0.85));
  const holeCx = (bounds.minX + bounds.maxX) * 0.5;
  const holeCy = (bounds.minY + bounds.maxY) * 0.5;
  const maxDim = Math.max(16, Math.hypot(bounds.width, bounds.height));

  // Snapshot the harmonic base colors so patch matching compares consistently
  const baseRgb = new Float32Array(rgb);
  // Precompute sample offsets (every 2px for crisp SSD speed)
  const sampleOffsets: Array<[number, number]> = [];
  for (let dy = -pr; dy <= pr; dy += 2) {
    for (let dx = -pr; dx <= pr; dx += 2) {
      sampleOffsets.push([dx, dy]);
    }
  }

  for (let ty = bounds.minY; ty <= bounds.maxY; ty += tileStep) {
    for (let tx = bounds.minX; tx <= bounds.maxX; tx += tileStep) {
      // Check if this tile actually overlaps any hole pixel
      let touchesHole = false;
      const wy0 = Math.max(0, ty - pr);
      const wy1 = Math.min(height - 1, ty + pr);
      const wx0 = Math.max(0, tx - pr);
      const wx1 = Math.min(width - 1, tx + pr);
      for (let y = wy0; y <= wy1 && !touchesHole; y++) {
        const row = y * width;
        for (let x = wx0; x <= wx1; x++) {
          if (origMask[row + x] !== 0) {
            touchesHole = true;
            break;
          }
        }
      }
      if (!touchesHole) continue;

      // Pick the best matching clean candidate patch against the target's harmonic + border colors
      let bestIdx = 0;
      let bestScore = Infinity;

      for (let c = 0; c < candX.length; c++) {
        const cx = candX[c];
        const cy = candY[c];
        let ssd = 0;
        let wSum = 0;

        for (let s = 0; s < sampleOffsets.length; s++) {
          const ox = sampleOffsets[s][0];
          const oy = sampleOffsets[s][1];
          const ptx = tx + ox;
          const pty = ty + oy;
          if (ptx < 0 || ptx >= width || pty < 0 || pty >= height) continue;

          const ti = pty * width + ptx;
          const si = (cy + oy) * width + (cx + ox);
          // Give known boundary pixels 2.5x more influence so edges line up seamlessly
          const isKnown = origMask[ti] === 0;
          const w = isKnown ? 2.5 : 1.0;

          const dr = baseRgb[ti * 3] - baseRgb[si * 3];
          const dg = baseRgb[ti * 3 + 1] - baseRgb[si * 3 + 1];
          const db = baseRgb[ti * 3 + 2] - baseRgb[si * 3 + 2];
          ssd += (dr * dr + dg * dg + db * db) * w;
          wSum += w;
        }

        if (wSum === 0) continue;
        // Mild spatial bias favors nearby textures so lighting & perspective stay cohesive
        const distNorm = Math.hypot(cx - tx, cy - ty) / maxDim;
        const score = ssd / wSum + distNorm * 18.0;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = c;
        }
      }

      const bx = candX[bestIdx];
      const by = candY[bestIdx];

      // Transfer high-frequency texture detail relative to the harmonic mean so brightness never jumps
      let meanSrcR = 0;
      let meanSrcG = 0;
      let meanSrcB = 0;
      let meanDstR = 0;
      let meanDstG = 0;
      let meanDstB = 0;
      let meanCnt = 0;
      for (let s = 0; s < sampleOffsets.length; s++) {
        const ox = sampleOffsets[s][0];
        const oy = sampleOffsets[s][1];
        const ptx = tx + ox;
        const pty = ty + oy;
        if (ptx < 0 || ptx >= width || pty < 0 || pty >= height) continue;
        const ti = (pty * width + ptx) * 3;
        const si = ((by + oy) * width + (bx + ox)) * 3;
        meanDstR += baseRgb[ti];
        meanDstG += baseRgb[ti + 1];
        meanDstB += baseRgb[ti + 2];
        meanSrcR += baseRgb[si];
        meanSrcG += baseRgb[si + 1];
        meanSrcB += baseRgb[si + 2];
        meanCnt++;
      }

      const shiftR = meanCnt > 0 ? clamp((meanDstR - meanSrcR) / meanCnt, -36, 36) : 0;
      const shiftG = meanCnt > 0 ? clamp((meanDstG - meanSrcG) / meanCnt, -36, 36) : 0;
      const shiftB = meanCnt > 0 ? clamp((meanDstB - meanSrcB) / meanCnt, -36, 36) : 0;

      // Gently reduce texture gain at the very center of massive holes so details stay calm
      const centerDist = Math.hypot(tx - holeCx, ty - holeCy) / maxDim;
      const localGain = centerDist < 0.25 ? 0.85 : 1.0;

      for (let dy = -pr; dy <= pr; dy++) {
        const pty = ty + dy;
        if (pty < 0 || pty >= height) continue;
        const psy = by + dy;
        const row = pty * width;
        for (let dx = -pr; dx <= pr; dx++) {
          const ptx = tx + dx;
          if (ptx < 0 || ptx >= width) continue;
          const ti = row + ptx;
          if (origMask[ti] === 0) continue;

          const psx = bx + dx;
          const si = (psy * width + psx) * 3;
          const wt = weightLUT[(dy + pr) * side + (dx + pr)] * localGain;

          accR[ti] += clamp(baseRgb[si] + shiftR, 0, 255) * wt;
          accG[ti] += clamp(baseRgb[si + 1] + shiftG, 0, 255) * wt;
          accB[ti] += clamp(baseRgb[si + 2] + shiftB, 0, 255) * wt;
          accW[ti] += wt;
        }
      }
    }
  }

  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    const row = y * width;
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const i = row + x;
      if (origMask[i] === 0 || accW[i] <= 0) continue;
      const texR = accR[i] / accW[i];
      const texG = accG[i] / accW[i];
      const texB = accB[i] / accW[i];
      rgb[i * 3] = rgb[i * 3] * (1 - blendAlpha) + texR * blendAlpha;
      rgb[i * 3 + 1] = rgb[i * 3 + 1] * (1 - blendAlpha) + texG * blendAlpha;
      rgb[i * 3 + 2] = rgb[i * 3 + 2] * (1 - blendAlpha) + texB * blendAlpha;
    }
  }
}

/**
 * Cleanly removes painted people/objects from an RGBA pixel buffer using
 * disk mask dilation, multi-scale coarse-to-fine harmonic diffusion, local
 * exemplar patch texture synthesis, and soft feathered seam blending.
 *
 * Returns a new `Uint8ClampedArray` leaving the input buffer untouched.
 */
export function inpaintMaskedRegion(
  pixels: Uint8ClampedArray,
  mask: Uint8Array,
  width: number,
  height: number,
  opts: InpaintOptions = {}
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels);
  if (width <= 0 || height <= 0 || pixels.length < width * height * 4) return out;
  if (mask.length < width * height) return out;

  const initialCount = countMaskedPixels(mask);
  if (initialCount === 0) return out;

  const dilation = clamp(Math.round(opts.dilation ?? 3), 0, 10);
  const workMask = dilation > 0 ? dilateMask(mask, width, height, dilation) : new Uint8Array(mask);

  // If the dilated mask consumes the entire image, return an unmodified copy safely
  let knownCount = 0;
  for (let i = 0; i < width * height; i++) {
    if (workMask[i] === 0) knownCount++;
  }
  if (knownCount === 0) return out;

  const bounds = getMaskBounds(workMask, width, height);
  if (!bounds) return out;

  // Build level-0 float RGB representation
  const baseRgb = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    baseRgb[i * 3] = pixels[i * 4];
    baseRgb[i * 3 + 1] = pixels[i * 4 + 1];
    baseRgb[i * 3 + 2] = pixels[i * 4 + 2];
  }

  // Construct coarse-to-fine pyramid (up to 5 levels, stopping near 28px min edge)
  const pyramid: PyramidLevel[] = [{ width, height, rgb: baseRgb, mask: workMask }];
  for (let level = 0; level < 4; level++) {
    const prev = pyramid[pyramid.length - 1];
    if (Math.min(prev.width, prev.height) <= 24 || Math.max(prev.width, prev.height) <= 56) break;
    const next = downsampleLevel(prev);
    pyramid.push(next);
  }

  // Bottom-up harmonic fill from coarsest level back to working resolution
  for (let levelIdx = pyramid.length - 1; levelIdx >= 0; levelIdx--) {
    const lvl = pyramid[levelIdx];
    if (levelIdx === pyramid.length - 1) {
      seedHoleFromNeighbors(lvl);
      relaxHarmonic(lvl.rgb, lvl.mask, lvl.width, lvl.height, 32);
    } else {
      upsampleHoleFromCoarse(pyramid[levelIdx + 1], lvl);
      const iters =
        levelIdx === 0
          ? clamp(Math.round(opts.iterations ?? 12), 4, 40)
          : 12 + levelIdx * 4;
      const lvlBounds = levelIdx === 0 ? bounds : undefined;
      relaxHarmonic(lvl.rgb, lvl.mask, lvl.width, lvl.height, iters, lvlBounds);
    }
  }

  // Synthesize crisp matching local background texture inside the filled hole
  const useTexture = opts.textureSynthesis !== false;
  if (useTexture && Math.min(width, height) >= 16) {
    const patchRadius = clamp(Math.round(opts.patchRadius ?? 4), 2, 6);
    synthesizeExemplarTexture(baseRgb, workMask, width, height, bounds, patchRadius);
  }

  // Soft feathered seam blending along the inside of the dilated mask border
  const featherRadius = clamp(Math.round(opts.featherRadius ?? 3), 0, 8);
  const borderDist = featherRadius > 0 ? computeHoleBorderDistance(workMask, width, height) : null;

  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    const row = y * width;
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const i = row + x;
      if (workMask[i] === 0) continue;

      const pIdx = i * 4;
      const r = baseRgb[i * 3];
      const g = baseRgb[i * 3 + 1];
      const b = baseRgb[i * 3 + 2];

      if (borderDist && borderDist[i] < featherRadius) {
        // Gentle blend near outer dilated border (only for pixels NOT in original core mask)
        const isDilationHalo = mask[i] === 0;
        const alpha = isDilationHalo ? smoothstep(borderDist[i] / (featherRadius + 0.5)) : 1.0;
        out[pIdx] = Math.round(clamp(pixels[pIdx] * (1 - alpha) + r * alpha, 0, 255));
        out[pIdx + 1] = Math.round(clamp(pixels[pIdx + 1] * (1 - alpha) + g * alpha, 0, 255));
        out[pIdx + 2] = Math.round(clamp(pixels[pIdx + 2] * (1 - alpha) + b * alpha, 0, 255));
      } else {
        out[pIdx] = Math.round(clamp(r, 0, 255));
        out[pIdx + 1] = Math.round(clamp(g, 0, 255));
        out[pIdx + 2] = Math.round(clamp(b, 0, 255));
      }
      // Strictly preserve original alpha
      out[pIdx + 3] = pixels[pIdx + 3];
    }
  }

  return out;
}
