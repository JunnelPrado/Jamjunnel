import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  setDoc,
  deleteDoc,
  onSnapshot,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Album, AuthorizedAdmin, BackupLog, HolidayConfig, Memory, Person } from '../types';
import { sanitizeSoundtrack } from '../utils/studio';
import { normalizeHolidayConfig } from '../utils/holiday';

export const MAX_CLOUD_VIDEO_BYTES = 4 * 1024 * 1024;
const VIDEO_CHUNK_RAW_BYTES = 360 * 1024;

export const FIREBASE_CONFIG = firebaseConfig;
export const PRIMARY_OWNER_EMAIL = 'junnelentoma@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'junnelentoma@gmail.com',
  'entoma.junnel25@gmail.com',
] as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let connectionTested = false;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  try {
    if (!appInstance) {
      appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
      authInstance = getAuth(appInstance);
      dbInstance = getFirestore(appInstance, firebaseConfig.firestoreDatabaseId);
    }
    if (!connectionTested && dbInstance) {
      connectionTested = true;
      void testConnection(dbInstance);
    }
    return { app: appInstance, auth: authInstance!, db: dbInstance! };
  } catch {
    return null;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(db: Firestore): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeAuth(callback: (user: User | null) => void): Unsubscribe {
  const fb = ensureFirebase();
  if (!fb) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(fb.auth, callback);
}

export async function signInWithGooglePopup(): Promise<User> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud authentication is unavailable.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fb.auth, provider);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud authentication is unavailable.');
  const cred = await signInWithEmailAndPassword(fb.auth, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(email: string, password: string): Promise<User> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud authentication is unavailable.');
  const cred = await createUserWithEmailAndPassword(fb.auth, email.trim(), password);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await fbSignOut(fb.auth);
}

export function isBootstrappedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return (BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(clean);
}

export async function checkIsAuthorizedAdmin(email: string | null | undefined): Promise<boolean> {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  if (isBootstrappedAdminEmail(clean)) return true;
  const fb = ensureFirebase();
  if (!fb) return false;
  const path = `admins/${clean}`;
  try {
    const snap = await getDoc(doc(fb.db, 'admins', clean));
    return snap.exists();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return false;
    }
  }
}

export function subscribeAuthorizedAdmins(
  onUpdate: (admins: AuthorizedAdmin[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const defaults: AuthorizedAdmin[] = [
    {
      email: PRIMARY_OWNER_EMAIL,
      name: 'Junnel Entoma',
      role: 'owner',
      addedAtMs: 1735084800000,
    },
    {
      email: 'entoma.junnel25@gmail.com',
      name: 'Junnel Entoma',
      role: 'owner',
      addedAtMs: 1735084800000,
    },
  ];
  const fb = ensureFirebase();
  if (!fb) {
    onUpdate(defaults);
    return () => {};
  }
  const path = 'admins';
  const q = query(collection(fb.db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: AuthorizedAdmin[] = [...defaults];
      const existingEmails = new Set(defaults.map((d) => d.email));
      snap.forEach((d) => {
        const data = d.data() as Partial<AuthorizedAdmin>;
        const email = (data.email || d.id).toLowerCase();
        if (!existingEmails.has(email)) {
          existingEmails.add(email);
          list.push({
            email,
            name: data.name || email.split('@')[0],
            role: 'admin',
            addedAtMs: data.addedAtMs || Date.now(),
            addedBy: data.addedBy,
          });
        }
      });
      onUpdate(list);
    },
    (err) => {
      onError?.(err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Error already logged in structured JSON format
      }
    }
  );
}

export async function addAuthorizedAdmin(
  email: string,
  name: string,
  addedBy: string
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const clean = email.trim().toLowerCase();
  if (!clean || !clean.includes('@')) throw new Error('Enter a valid email address.');
  const path = `admins/${clean}`;
  try {
    await setDoc(doc(fb.db, 'admins', clean), {
      email: clean,
      name: name.trim() || clean.split('@')[0],
      role: 'admin',
      addedAtMs: Date.now(),
      addedBy,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAuthorizedAdmin(email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (isBootstrappedAdminEmail(clean)) {
    throw new Error('Primary owner accounts cannot be removed.');
  }
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `admins/${clean}`;
  try {
    await deleteDoc(doc(fb.db, 'admins', clean));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface ArchiveSnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribePublicArchive(handlers: {
  onMemories: (items: Memory[], meta: ArchiveSnapshotMeta) => void;
  onAlbums: (items: Album[], meta: ArchiveSnapshotMeta) => void;
  onPeople: (items: Person[], meta: ArchiveSnapshotMeta) => void;
  onStatus: (status: 'live' | 'local') => void;
}): Unsubscribe {
  const fb = ensureFirebase();
  if (!fb) {
    handlers.onStatus('local');
    return () => {};
  }

  let receivedServer = false;
  const markFromMeta = (meta: ArchiveSnapshotMeta) => {
    if (!meta.fromCache) {
      receivedServer = true;
      handlers.onStatus('live');
    } else if (!receivedServer) {
      handlers.onStatus('local');
    }
  };

  const unsubs: Unsubscribe[] = [];
  unsubs.push(
    onSnapshot(
      query(collection(fb.db, 'publicMemories'), where('createdAtMs', '>=', 0), limit(200)),
      (snap) => {
        const meta: ArchiveSnapshotMeta = {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        };
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Memory));
        handlers.onMemories(items, meta);
        markFromMeta(meta);
      },
      (error) => {
        if (!receivedServer) handlers.onStatus('local');
        try {
          handleFirestoreError(error, OperationType.LIST, 'publicMemories');
        } catch {
          // Graceful fallback to local cached archive
        }
      }
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(fb.db, 'publicAlbums'), where('createdAtMs', '>=', 0), limit(100)),
      (snap) => {
        const meta: ArchiveSnapshotMeta = {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        };
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Album));
        if (items.length > 0 || !meta.fromCache) {
          handlers.onAlbums(items, meta);
        }
        markFromMeta(meta);
      },
      (error) => {
        if (!receivedServer) handlers.onStatus('local');
        try {
          handleFirestoreError(error, OperationType.LIST, 'publicAlbums');
        } catch {
          // Graceful fallback to local cached archive
        }
      }
    )
  );
  unsubs.push(
    onSnapshot(
      query(collection(fb.db, 'publicPeople'), where('createdAtMs', '>=', 0), limit(100)),
      (snap) => {
        const meta: ArchiveSnapshotMeta = {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        };
        if (!snap.empty) {
          const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Person));
          handlers.onPeople(items, meta);
        }
        markFromMeta(meta);
      },
      (error) => {
        if (!receivedServer) handlers.onStatus('local');
        try {
          handleFirestoreError(error, OperationType.LIST, 'publicPeople');
        } catch {
          // Graceful fallback to local cached archive
        }
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function loadPublicThumbnail(id: string): Promise<string | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const path = `publicThumbnails/${id}`;
  try {
    const snap = await getDoc(doc(fb.db, 'publicThumbnails', id));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const candidate =
      data.dataUrl ||
      data.thumbDataUrl ||
      data.imageDataUrl ||
      data.base64 ||
      data.thumbnail ||
      data.url;
    return typeof candidate === 'string' ? candidate : null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

const personAvatarCache = new Map<string, string>();

export function getCachedPersonAvatar(id: string, version?: number): string | null {
  const key = version ? `${id}:${version}` : id;
  return personAvatarCache.get(key) || personAvatarCache.get(id) || null;
}

export function setCachedPersonAvatar(id: string, dataUrl: string, version?: number): void {
  personAvatarCache.set(id, dataUrl);
  if (version) {
    personAvatarCache.set(`${id}:${version}`, dataUrl);
  }
}

export function clearCachedPersonAvatar(id: string): void {
  personAvatarCache.delete(id);
  for (const key of Array.from(personAvatarCache.keys())) {
    if (key.startsWith(`${id}:`)) {
      personAvatarCache.delete(key);
    }
  }
}

export async function loadPublicPersonAvatar(id: string, version?: number): Promise<string | null> {
  const cacheKey = version ? `${id}:${version}` : id;
  if (personAvatarCache.has(cacheKey)) {
    return personAvatarCache.get(cacheKey) || null;
  }
  const fb = ensureFirebase();
  if (!fb) return null;
  const path = `publicPeopleAvatars/${id}`;
  try {
    const snap = await getDoc(doc(fb.db, 'publicPeopleAvatars', id));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      dataUrl?: string;
      avatarDataUrl?: string;
      thumbDataUrl?: string;
      url?: string;
    };
    const resolved = data.dataUrl || data.avatarDataUrl || data.thumbDataUrl || data.url || null;
    if (resolved) {
      setCachedPersonAvatar(id, resolved, version);
    }
    return resolved;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

function sanitizeMemoryForFirestore(m: Memory): Record<string, unknown> {
  const cleanSoundtrack = sanitizeSoundtrack(m.soundtrack);
  return {
    id: m.id,
    title: m.title.slice(0, 200),
    caption: (m.caption || '').slice(0, 2000),
    mediaType: m.mediaType === 'video' ? 'video' : 'photo',
    mimeType: (m.mimeType || '').slice(0, 100),
    capturedAt: (m.capturedAt || '').slice(0, 40),
    location: (m.location || '').slice(0, 200),
    mood: (m.mood || '').slice(0, 100),
    albumId: m.albumId ? String(m.albumId).slice(0, 128) : null,
    tags: Array.isArray(m.tags) ? m.tags.slice(0, 25).map((t) => String(t).slice(0, 60)) : [],
    aiTags: Array.isArray(m.aiTags) ? m.aiTags.slice(0, 25).map((t) => String(t).slice(0, 60)) : [],
    personIds: Array.isArray(m.personIds) ? m.personIds.slice(0, 20).map(String) : [],
    faces: Array.isArray(m.faces) ? m.faces.slice(0, 20) : [],
    isFavorite: Boolean(m.isFavorite),
    durationSec: Math.max(0, Number.isFinite(m.durationSec) ? m.durationSec : 0),
    sizeBytes: Math.max(0, Number.isFinite(m.sizeBytes) ? m.sizeBytes : 0),
    width: Number.isFinite(m.width) ? m.width : 0,
    height: Number.isFinite(m.height) ? m.height : 0,
    cameraLabel: (m.cameraLabel || '').slice(0, 200),
    exifSummary: (m.exifSummary || '').slice(0, 200),
    assetKey: (m.assetKey || '').slice(0, 500),
    isMotionReel: Boolean(m.isMotionReel),
    reelFrames: Array.isArray(m.reelFrames) ? m.reelFrames.slice(0, 20).map(String) : [],
    hasCloudThumb: Boolean(m.hasCloudThumb),
    cloudSynced: true,
    hasCloudVideoChunks: Boolean(m.hasCloudVideoChunks),
    cloudVideoChunkCount: Math.max(0, Number.isFinite(m.cloudVideoChunkCount) ? Number(m.cloudVideoChunkCount) : 0),
    checksum: (m.checksum || '').slice(0, 128),
    ...(cleanSoundtrack ? { soundtrack: cleanSoundtrack } : {}),
    createdAtMs: Number.isFinite(m.createdAtMs) ? m.createdAtMs : Date.now(),
    updatedAtMs: Number.isFinite(m.updatedAtMs) ? m.updatedAtMs : Date.now(),
  };
}

function sanitizeAlbumForFirestore(a: Album): Record<string, unknown> {
  return {
    id: a.id,
    title: a.title.slice(0, 160),
    description: (a.description || '').slice(0, 1000),
    category: (a.category || 'everyday').slice(0, 80),
    coverMemoryId: a.coverMemoryId ? String(a.coverMemoryId).slice(0, 128) : null,
    createdAtMs: Number.isFinite(a.createdAtMs) ? a.createdAtMs : Date.now(),
    updatedAtMs: Number.isFinite(a.updatedAtMs) ? a.updatedAtMs : Date.now(),
  };
}

function sanitizePersonForFirestore(p: Person): Record<string, unknown> {
  return {
    id: p.id,
    name: p.name.slice(0, 120),
    relationship: (p.relationship || '').slice(0, 120),
    notes: (p.notes || '').slice(0, 1000),
    avatarAssetKey: p.avatarAssetKey ? String(p.avatarAssetKey).slice(0, 500) : null,
    hasCloudAvatar: Boolean(p.hasCloudAvatar),
    createdAtMs: Number.isFinite(p.createdAtMs) ? p.createdAtMs : Date.now(),
    updatedAtMs: Number.isFinite(p.updatedAtMs) ? p.updatedAtMs : Date.now(),
  };
}

export async function pushPublicArchive(
  memories: Memory[],
  albums: Album[],
  people: Person[]
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  try {
    const batch = writeBatch(fb.db);
    for (const m of memories) {
      batch.set(doc(fb.db, 'publicMemories', m.id), sanitizeMemoryForFirestore(m));
    }
    for (const a of albums) {
      batch.set(doc(fb.db, 'publicAlbums', a.id), sanitizeAlbumForFirestore(a));
    }
    for (const p of people) {
      batch.set(doc(fb.db, 'publicPeople', p.id), sanitizePersonForFirestore(p));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicMemories');
  }
}

export async function pushPrivateBackup(
  uid: string,
  memories: Memory[],
  albums: Album[],
  people: Person[],
  log: BackupLog
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(fb.db);
    batch.set(doc(fb.db, 'users', uid), {
      lastBackupAtMs: Date.now(),
      memoryCount: memories.length,
      albumCount: albums.length,
      peopleCount: people.length,
    });
    for (const m of memories) {
      batch.set(doc(fb.db, 'users', uid, 'memories', m.id), sanitizeMemoryForFirestore(m));
    }
    for (const a of albums) {
      batch.set(doc(fb.db, 'users', uid, 'albums', a.id), sanitizeAlbumForFirestore(a));
    }
    for (const p of people) {
      batch.set(doc(fb.db, 'users', uid, 'people', p.id), sanitizePersonForFirestore(p));
    }
    batch.set(doc(fb.db, 'users', uid, 'backupLogs', log.id), {
      id: log.id,
      action: log.action,
      summary: (log.summary || '').slice(0, 400),
      memoryCount: log.memoryCount,
      albumCount: log.albumCount,
      peopleCount: log.peopleCount,
      createdAtMs: log.createdAtMs,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pullPrivateBackup(uid: string): Promise<{
  memories: Memory[];
  albums: Album[];
  people: Person[];
  logs: BackupLog[];
}> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `users/${uid}`;
  try {
    const [memSnap, albSnap, pplSnap, logSnap] = await Promise.all([
      getDocs(query(collection(fb.db, 'users', uid, 'memories'), limit(200))),
      getDocs(query(collection(fb.db, 'users', uid, 'albums'), limit(100))),
      getDocs(query(collection(fb.db, 'users', uid, 'people'), limit(100))),
      getDocs(query(collection(fb.db, 'users', uid, 'backupLogs'), limit(100))),
    ]);
    return {
      memories: memSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Memory)),
      albums: albSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Album)),
      people: pplSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Person)),
      logs: logSnap.docs
        .map((d) => ({ id: d.id, ...d.data() } as BackupLog))
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// Non-Admin Private Account Vault (users/{uid}/memories + users/{uid}/thumbnails)
// Strictly isolated from the public main page and from all other accounts.
// ============================================================================

export function subscribeUserPrivateMemories(
  uid: string,
  onUpdate: (items: Memory[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const fb = ensureFirebase();
  if (!fb) {
    onUpdate([]);
    return () => {};
  }
  const path = `users/${uid}/memories`;
  const q = query(collection(fb.db, 'users', uid, 'memories'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Memory))
        .sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || '') || b.createdAtMs - a.createdAtMs);
      onUpdate(items);
    },
    (err) => {
      onError?.(err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Error already logged in structured JSON format
      }
    }
  );
}

export async function loadUserPrivateThumbnail(
  uid: string,
  memoryId: string
): Promise<string | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const path = `users/${uid}/thumbnails/${memoryId}`;
  try {
    const snap = await getDoc(doc(fb.db, 'users', uid, 'thumbnails', memoryId));
    if (!snap.exists()) return null;
    const data = snap.data() as { dataUrl?: string; thumbDataUrl?: string; url?: string };
    return data.dataUrl || data.thumbDataUrl || data.url || null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

export async function saveUserPrivateMemory(
  uid: string,
  memory: Memory,
  thumbDataUrl?: string
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud storage is unavailable.');
  const path = `users/${uid}/memories/${memory.id}`;
  try {
    const batch = writeBatch(fb.db);
    const sanitized = sanitizeMemoryForFirestore({
      ...memory,
      assetKey: `vault:${memory.id}`,
      hasCloudThumb: Boolean(thumbDataUrl),
      cloudSynced: true,
    });
    batch.set(doc(fb.db, 'users', uid, 'memories', memory.id), sanitized);
    if (thumbDataUrl && thumbDataUrl.length <= 740000) {
      batch.set(doc(fb.db, 'users', uid, 'thumbnails', memory.id), {
        dataUrl: thumbDataUrl,
        updatedAtMs: Date.now(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPrivateMemoryFavorite(
  uid: string,
  memory: Memory,
  isFavorite: boolean
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud storage is unavailable.');
  const path = `users/${uid}/memories/${memory.id}`;
  try {
    await setDoc(
      doc(fb.db, 'users', uid, 'memories', memory.id),
      sanitizeMemoryForFirestore({ ...memory, isFavorite, updatedAtMs: Date.now() })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const privateVideoUrlCache = new Map<string, string>();

export async function saveUserPrivateVideoChunks(
  uid: string,
  memoryId: string,
  file: Blob,
  mimeType: string
): Promise<number> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud storage is unavailable.');
  if (file.size > MAX_CLOUD_VIDEO_BYTES) {
    throw new Error('Media exceeds the 4 MB cloud sync limit.');
  }
  const buffer = new Uint8Array(await file.arrayBuffer());
  const total = Math.max(1, Math.ceil(buffer.length / VIDEO_CHUNK_RAW_BYTES));
  if (total > 20) {
    throw new Error('Media requires too many chunks for cloud sync.');
  }
  const safeMime = (mimeType || file.type || 'image/jpeg').slice(0, 100);
  const now = Date.now();
  try {
    for (let i = 0; i < total; i++) {
      const start = i * VIDEO_CHUNK_RAW_BYTES;
      const slice = buffer.subarray(start, Math.min(buffer.length, start + VIDEO_CHUNK_RAW_BYTES));
      let binary = '';
      for (let j = 0; j < slice.length; j += 0x8000) {
        binary += String.fromCharCode(...slice.subarray(j, j + 0x8000));
      }
      const b64 = btoa(binary);
      const chunkId = `${memoryId}_${i}`;
      await setDoc(doc(fb.db, 'users', uid, 'videoChunks', chunkId), {
        memoryId,
        index: i,
        total,
        mimeType: safeMime,
        data: b64,
        updatedAtMs: now,
      });
    }
    return total;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/videoChunks/${memoryId}_0`);
  }
}

export async function loadUserPrivateVideoUrl(
  uid: string,
  memoryId: string,
  chunkCount: number,
  fallbackMimeType?: string
): Promise<string | null> {
  if (!chunkCount || chunkCount <= 0) return null;
  const cacheKey = `${uid}:${memoryId}`;
  const cached = privateVideoUrlCache.get(cacheKey);
  if (cached) return cached;
  const fb = ensureFirebase();
  if (!fb) return null;
  try {
    const safeCount = Math.min(20, Math.floor(chunkCount));
    const snaps = await Promise.all(
      Array.from({ length: safeCount }, (_, i) =>
        getDoc(doc(fb.db, 'users', uid, 'videoChunks', `${memoryId}_${i}`))
      )
    );
    const parts: BlobPart[] = [];
    let resolvedMime = fallbackMimeType || 'image/jpeg';
    for (let i = 0; i < snaps.length; i++) {
      const snap = snaps[i];
      if (!snap.exists()) return null;
      const d = snap.data() as { data?: string; mimeType?: string };
      if (!d.data || typeof d.data !== 'string') return null;
      if (i === 0 && d.mimeType) resolvedMime = d.mimeType;
      const bin = atob(d.data);
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) {
        bytes[j] = bin.charCodeAt(j);
      }
      parts.push(bytes);
    }
    const blob = new Blob(parts, { type: resolvedMime });
    const url = URL.createObjectURL(blob);
    privateVideoUrlCache.set(cacheKey, url);
    return url;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, `users/${uid}/videoChunks/${memoryId}_0`);
    } catch {
      return null;
    }
  }
}

export async function deleteUserPrivateMemory(
  uid: string,
  memoryId: string,
  videoChunkCount = 0
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud storage is unavailable.');
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    const batch = writeBatch(fb.db);
    batch.delete(doc(fb.db, 'users', uid, 'memories', memoryId));
    batch.delete(doc(fb.db, 'users', uid, 'thumbnails', memoryId));
    const safeChunks = Math.min(20, Math.max(0, Math.floor(videoChunkCount)));
    for (let i = 0; i < safeChunks; i++) {
      batch.delete(doc(fb.db, 'users', uid, 'videoChunks', `${memoryId}_${i}`));
    }
    await batch.commit();
    const cacheKey = `${uid}:${memoryId}`;
    const cachedUrl = privateVideoUrlCache.get(cacheKey);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      privateVideoUrlCache.delete(cacheKey);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const USER_PROFILE_DOC_ID = 'self';
export const USER_PROFILE_AVATAR_DOC_ID = 'profile_avatar';

export function subscribeUserProfile(
  uid: string,
  onUpdate: (profile: Person | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const fb = ensureFirebase();
  if (!fb) return () => {};
  const path = `users/${uid}/people/${USER_PROFILE_DOC_ID}`;
  return onSnapshot(
    doc(fb.db, 'users', uid, 'people', USER_PROFILE_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as Person;
      onUpdate({ ...data, id: USER_PROFILE_DOC_ID });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e: any) {
        onError?.(e);
      }
    }
  );
}

export async function loadUserProfileAvatar(uid: string): Promise<string | null> {
  const fb = ensureFirebase();
  if (!fb) return null;
  const path = `users/${uid}/thumbnails/${USER_PROFILE_AVATAR_DOC_ID}`;
  try {
    const snap = await getDoc(doc(fb.db, 'users', uid, 'thumbnails', USER_PROFILE_AVATAR_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() as {
      dataUrl?: string;
      thumbDataUrl?: string;
      avatarDataUrl?: string;
      url?: string;
    };
    return data.dataUrl || data.thumbDataUrl || data.avatarDataUrl || data.url || null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

export async function saveUserProfile(
  uid: string,
  profile: Person,
  avatarDataUrl?: string
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Cloud storage is unavailable.');
  const path = `users/${uid}/people/${USER_PROFILE_DOC_ID}`;
  if (avatarDataUrl && avatarDataUrl.length > 740000) {
    throw new Error('Profile photo is too large. Please choose a smaller image.');
  }
  const now = Date.now();
  const payload: Record<string, unknown> = {
    id: USER_PROFILE_DOC_ID,
    name: (profile.name || 'Member').trim().slice(0, 120) || 'Member',
    relationship: (profile.relationship || '').trim().slice(0, 120),
    notes: (profile.notes || '').trim().slice(0, 1000),
    hasCloudAvatar: Boolean(avatarDataUrl) || Boolean(profile.hasCloudAvatar),
    createdAtMs: Number.isFinite(profile.createdAtMs) && profile.createdAtMs >= 0 ? profile.createdAtMs : now,
    updatedAtMs: now,
  };
  if (profile.avatarAssetKey) {
    payload.avatarAssetKey = profile.avatarAssetKey.slice(0, 500);
  }
  try {
    const batch = writeBatch(fb.db);
    batch.set(doc(fb.db, 'users', uid, 'people', USER_PROFILE_DOC_ID), payload);
    if (avatarDataUrl) {
      batch.set(doc(fb.db, 'users', uid, 'thumbnails', USER_PROFILE_AVATAR_DOC_ID), {
        dataUrl: avatarDataUrl,
        updatedAtMs: now,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// Admin Publishing Helpers (writes to public archive shown on main webpage)
// ============================================================================

export async function publishAdminMemory(
  memory: Memory,
  thumbDataUrl?: string
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicMemories/${memory.id}`;
  try {
    const batch = writeBatch(fb.db);
    const assetKey =
      memory.assetKey && !memory.assetKey.startsWith('data:')
        ? memory.assetKey
        : `cloud:${memory.id}`;
    batch.set(
      doc(fb.db, 'publicMemories', memory.id),
      sanitizeMemoryForFirestore({
        ...memory,
        assetKey,
        hasCloudThumb: Boolean(thumbDataUrl) || memory.hasCloudThumb,
        cloudSynced: true,
      })
    );
    if (thumbDataUrl && thumbDataUrl.length <= 740000) {
      batch.set(doc(fb.db, 'publicThumbnails', memory.id), {
        dataUrl: thumbDataUrl,
        updatedAtMs: Date.now(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishAdminVideoChunks(
  memoryId: string,
  file: Blob,
  mimeType: string
): Promise<number> {
  if (file.size > MAX_CLOUD_VIDEO_BYTES) {
    throw new Error('Video exceeds the 4 MB cloud sync limit.');
  }
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const buffer = new Uint8Array(await file.arrayBuffer());
  const total = Math.max(1, Math.ceil(buffer.length / VIDEO_CHUNK_RAW_BYTES));
  if (total > 20) {
    throw new Error('Video requires too many chunks for cloud sync.');
  }
  const safeMime = (mimeType || file.type || 'video/mp4').slice(0, 100);
  const now = Date.now();
  try {
    for (let i = 0; i < total; i++) {
      const start = i * VIDEO_CHUNK_RAW_BYTES;
      const slice = buffer.subarray(start, Math.min(buffer.length, start + VIDEO_CHUNK_RAW_BYTES));
      let binary = '';
      for (let j = 0; j < slice.length; j += 0x8000) {
        binary += String.fromCharCode(...slice.subarray(j, j + 0x8000));
      }
      const b64 = btoa(binary);
      const chunkId = `${memoryId}_${i}`;
      await setDoc(doc(fb.db, 'publicVideoChunks', chunkId), {
        memoryId,
        index: i,
        total,
        mimeType: safeMime,
        data: b64,
        updatedAtMs: now,
      });
    }
    return total;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicVideoChunks/${memoryId}_0`);
  }
}

const publicVideoUrlCache = new Map<string, string>();

export async function loadPublicVideoUrl(
  memoryId: string,
  chunkCount: number,
  fallbackMimeType?: string
): Promise<string | null> {
  if (!chunkCount || chunkCount <= 0) return null;
  const cached = publicVideoUrlCache.get(memoryId);
  if (cached) return cached;
  const fb = ensureFirebase();
  if (!fb) return null;
  try {
    const safeCount = Math.min(20, Math.floor(chunkCount));
    const snaps = await Promise.all(
      Array.from({ length: safeCount }, (_, i) =>
        getDoc(doc(fb.db, 'publicVideoChunks', `${memoryId}_${i}`))
      )
    );
    const parts: BlobPart[] = [];
    let resolvedMime = fallbackMimeType || 'video/mp4';
    for (let i = 0; i < snaps.length; i++) {
      const snap = snaps[i];
      if (!snap.exists()) return null;
      const d = snap.data() as { data?: string; mimeType?: string };
      if (!d.data || typeof d.data !== 'string') return null;
      if (i === 0 && d.mimeType) resolvedMime = d.mimeType;
      const bin = atob(d.data);
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) {
        bytes[j] = bin.charCodeAt(j);
      }
      parts.push(bytes);
    }
    const blob = new Blob(parts, { type: resolvedMime });
    const url = URL.createObjectURL(blob);
    publicVideoUrlCache.set(memoryId, url);
    return url;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, `publicVideoChunks/${memoryId}_0`);
    } catch {
      return null;
    }
  }
}

export async function deleteAdminMemory(
  memoryId: string,
  videoChunkCount = 0
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicMemories/${memoryId}`;
  try {
    const batch = writeBatch(fb.db);
    batch.delete(doc(fb.db, 'publicMemories', memoryId));
    batch.delete(doc(fb.db, 'publicThumbnails', memoryId));
    const safeChunks = Math.min(20, Math.max(0, Math.floor(videoChunkCount)));
    for (let i = 0; i < safeChunks; i++) {
      batch.delete(doc(fb.db, 'publicVideoChunks', `${memoryId}_${i}`));
    }
    await batch.commit();
    const cachedUrl = publicVideoUrlCache.get(memoryId);
    if (cachedUrl) {
      URL.revokeObjectURL(cachedUrl);
      publicVideoUrlCache.delete(memoryId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishAdminAlbum(album: Album): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicAlbums/${album.id}`;
  try {
    await setDoc(doc(fb.db, 'publicAlbums', album.id), sanitizeAlbumForFirestore(album));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminAlbum(albumId: string): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicAlbums/${albumId}`;
  try {
    await deleteDoc(doc(fb.db, 'publicAlbums', albumId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// Admin-Managed Holiday Season Greeting (publicSettings/holiday)
// Readable by everyone on the main page; writable strictly by verified admins.
// ============================================================================

export function subscribeHolidayConfig(
  onUpdate: (config: HolidayConfig) => void
): Unsubscribe {
  const fb = ensureFirebase();
  if (!fb) return () => {};
  const path = 'publicSettings/holiday';
  return onSnapshot(
    doc(fb.db, 'publicSettings', 'holiday'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(
          normalizeHolidayConfig(snap.data() as Partial<HolidayConfig> & { calendarJson?: string })
        );
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Fallback to local/default holiday config
      }
    }
  );
}

export async function saveHolidayConfig(config: HolidayConfig): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = 'publicSettings/holiday';
  const normalized = normalizeHolidayConfig({ ...config, updatedAtMs: Date.now() });
  const calendarJson = JSON.stringify(normalized.calendarEntries.slice(0, 50));
  if (calendarJson.length > 40000) {
    throw new Error('Too many custom holiday entries to sync.');
  }
  try {
    await setDoc(doc(fb.db, 'publicSettings', 'holiday'), {
      enabled: normalized.enabled,
      snowEnabled: normalized.snowEnabled,
      autoByCalendar: normalized.autoByCalendar,
      stickerId: normalized.stickerId,
      seasonLabel: normalized.seasonLabel.slice(0, 100),
      greeting: normalized.greeting.slice(0, 160),
      about: normalized.about.slice(0, 1200),
      calendarJson,
      updatedAtMs: normalized.updatedAtMs,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishAdminPerson(
  person: Person,
  avatarDataUrl?: string
): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicPeople/${person.id}`;
  try {
    const batch = writeBatch(fb.db);
    const hasAvatarUpload = Boolean(avatarDataUrl && avatarDataUrl.length <= 740000);
    const avatarAssetKey = hasAvatarUpload
      ? `cloud:${person.id}`
      : person.avatarAssetKey && !person.avatarAssetKey.startsWith('data:')
      ? person.avatarAssetKey
      : person.hasCloudAvatar
      ? `cloud:${person.id}`
      : null;

    batch.set(
      doc(fb.db, 'publicPeople', person.id),
      sanitizePersonForFirestore({
        ...person,
        avatarAssetKey: avatarAssetKey || undefined,
        hasCloudAvatar: hasAvatarUpload || Boolean(person.hasCloudAvatar),
        updatedAtMs: person.updatedAtMs || Date.now(),
      })
    );
    if (hasAvatarUpload && avatarDataUrl) {
      batch.set(doc(fb.db, 'publicPeopleAvatars', person.id), {
        avatarDataUrl,
        updatedAtMs: person.updatedAtMs || Date.now(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminPerson(personId: string): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) throw new Error('Firestore is unavailable.');
  const path = `publicPeople/${personId}`;
  try {
    const batch = writeBatch(fb.db);
    batch.delete(doc(fb.db, 'publicPeople', personId));
    batch.delete(doc(fb.db, 'publicPeopleAvatars', personId));
    await batch.commit();
    clearCachedPersonAvatar(personId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
