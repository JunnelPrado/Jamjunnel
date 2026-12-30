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

export function extractVideoPoster(
  file: File
): Promise<{ dataUrl: string; width: number; height: number; durationSec: number }> {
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
      const scale = Math.min(1, 960 / Math.max(video.videoWidth || 1, video.videoHeight || 1));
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
      ctx.drawImage(video, 0, 0, w, h);
      const result = {
        dataUrl: canvas.toDataURL('image/jpeg', 0.8),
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

