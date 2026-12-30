import { computeHdTargetSize, computeUnsharpMask } from '../utils/studio';

const DB_NAME = 'jam-junnel-media-vault';
const DB_VERSION = 1;
const STORE_MEDIA = 'mediaBlobs';
const STORE_THUMBS = 'thumbnails';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA);
      }
      if (!db.objectStoreNames.contains(STORE_THUMBS)) {
        db.createObjectStore(STORE_THUMBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media vault'));
  });
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA, 'readwrite');
    tx.objectStore(STORE_MEDIA).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store media'));
  });
}

export async function loadMediaBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveThumbnail(id: string, dataUrl: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_THUMBS, 'readwrite');
    tx.objectStore(STORE_THUMBS).put(dataUrl, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store thumbnail'));
  });
}

export async function loadThumbnail(id: string): Promise<string | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_THUMBS, 'readonly');
      const req = tx.objectStore(STORE_THUMBS).get(id);
      req.onsuccess = () => resolve((req.result as string) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteLocalMedia(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_MEDIA, STORE_THUMBS], 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.objectStore(STORE_THUMBS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup failures
  }
}

export function compressImageToDataUrl(
  file: File | Blob,
  maxEdge = 960,
  quality = 0.82
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image'));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height, 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', quality),
          width: img.width,
          height: img.height,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function enhanceImageFileToHd(
  file: File | Blob,
  hdEnabled: boolean,
  maxBlobBytes = 4 * 1024 * 1024,
  maxThumbChars = 720000
): Promise<{
  thumbDataUrl: string;
  hdBlob?: Blob;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode image'));
      img.onload = async () => {
        try {
          const target = computeHdTargetSize(img.naturalWidth || img.width, img.naturalHeight || img.height, hdEnabled);
          const canvas = document.createElement('canvas');
          canvas.width = target.width;
          canvas.height = target.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable'));
            return;
          }

          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = hdEnabled ? 'high' : 'medium';
          if (hdEnabled) {
            ctx.filter = 'brightness(101%) contrast(104%) saturate(105%)';
          }
          ctx.drawImage(img, 0, 0, target.width, target.height);
          ctx.filter = 'none';

          if (hdEnabled && target.width >= 3 && target.height >= 3) {
            try {
              const imgData = ctx.getImageData(0, 0, target.width, target.height);
              const sharpened = computeUnsharpMask(imgData.data, target.width, target.height, 0.38);
              ctx.putImageData(
                new ImageData(new Uint8ClampedArray(sharpened), target.width, target.height),
                0,
                0
              );
            } catch {
              // Safely skip pixel pass if browser blocks canvas readback
            }
          }

          // Generate fast-loading preview thumbnail guaranteed within Firestore document limits
          let thumbDataUrl = '';
          const thumbCanvas = document.createElement('canvas');
          const thumbScale = Math.min(1, 1080 / Math.max(target.width, target.height));
          thumbCanvas.width = Math.max(1, Math.round(target.width * thumbScale));
          thumbCanvas.height = Math.max(1, Math.round(target.height * thumbScale));
          const tctx = thumbCanvas.getContext('2d');
          if (tctx) {
            tctx.imageSmoothingEnabled = true;
            tctx.imageSmoothingQuality = 'high';
            tctx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
            const qualities = hdEnabled ? [0.88, 0.8, 0.72, 0.64] : [0.74, 0.64];
            thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', qualities[0]);
            for (let i = 1; i < qualities.length && thumbDataUrl.length > maxThumbChars; i++) {
              thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', qualities[i]);
            }
            if (thumbDataUrl.length > maxThumbChars) {
              const smaller = document.createElement('canvas');
              smaller.width = Math.max(1, Math.round(thumbCanvas.width * 0.68));
              smaller.height = Math.max(1, Math.round(thumbCanvas.height * 0.68));
              const sctx = smaller.getContext('2d');
              if (sctx) {
                sctx.drawImage(thumbCanvas, 0, 0, smaller.width, smaller.height);
                thumbDataUrl = smaller.toDataURL('image/jpeg', 0.62);
              }
            }
          } else {
            thumbDataUrl = canvas.toDataURL('image/jpeg', 0.72);
          }

          // Produce full-resolution HD JPEG Blob for local storage & cross-device chunk sync
          let hdBlob: Blob | undefined;
          if (hdEnabled) {
            const encode = (q: number) =>
              new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
            for (const q of [0.92, 0.86, 0.79, 0.72]) {
              const candidate = await encode(q);
              if (candidate && candidate.size <= maxBlobBytes) {
                hdBlob = candidate;
                break;
              }
            }
          }

          resolve({
            thumbDataUrl,
            hdBlob,
            width: target.width,
            height: target.height,
          });
        } catch (err) {
          reject(err);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function extractVideoPoster(
  file: File,
  opts?: { hdEnabled?: boolean; maxThumbChars?: number }
): Promise<{ dataUrl: string; width: number; height: number; durationSec: number }> {
  const hdEnabled = Boolean(opts?.hdEnabled);
  const maxThumbChars = opts?.maxThumbChars ?? 720000;
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const cleanup = () => URL.revokeObjectURL(url);

    video.onerror = () => {
      cleanup();
      reject(new Error('Could not decode video file'));
    };

    video.onloadeddata = () => {
      const targetTime = Math.min(1, (video.duration || 0) * 0.15);
      video.currentTime = Number.isFinite(targetTime) ? targetTime : 0;
    };

    video.onseeked = () => {
      const maxEdge = hdEnabled ? 1280 : 960;
      const scale = Math.min(1, maxEdge / Math.max(video.videoWidth || 1, video.videoHeight || 1));
      const w = Math.max(1, Math.round((video.videoWidth || 640) * scale));
      const h = Math.max(1, Math.round((video.videoHeight || 360) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        cleanup();
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = hdEnabled ? 'high' : 'medium';
      if (hdEnabled) {
        ctx.filter = 'brightness(101%) contrast(105%) saturate(105%)';
      }
      ctx.drawImage(video, 0, 0, w, h);
      ctx.filter = 'none';

      if (hdEnabled && w >= 3 && h >= 3) {
        try {
          const imgData = ctx.getImageData(0, 0, w, h);
          const sharpened = computeUnsharpMask(imgData.data, w, h, 0.35);
          ctx.putImageData(new ImageData(new Uint8ClampedArray(sharpened), w, h), 0, 0);
        } catch {
          // ignore readback errors
        }
      }

      const qualities = hdEnabled ? [0.88, 0.8, 0.72, 0.64] : [0.8, 0.68];
      let dataUrl = canvas.toDataURL('image/jpeg', qualities[0]);
      for (let i = 1; i < qualities.length && dataUrl.length > maxThumbChars; i++) {
        dataUrl = canvas.toDataURL('image/jpeg', qualities[i]);
      }

      const result = {
        dataUrl,
        width: video.videoWidth || w,
        height: video.videoHeight || h,
        durationSec: Math.round(video.duration || 0),
      };
      cleanup();
      resolve(result);
    };

    video.src = url;
  });
}

const ARCHIVE_STATE_KEY_PREFIX = '__archive_state_v1__:';

export async function saveArchiveSnapshot(key: string, payload: unknown): Promise<void> {
  try {
    const serialized = JSON.stringify(payload);
    await saveThumbnail(`${ARCHIVE_STATE_KEY_PREFIX}${key}`, serialized);
  } catch {
    // ignore IndexedDB backup failure
  }
}

export async function loadArchiveSnapshot<T>(key: string): Promise<T | null> {
  try {
    const raw = await loadThumbnail(`${ARCHIVE_STATE_KEY_PREFIX}${key}`);
    if (!raw || typeof raw !== 'string') return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

