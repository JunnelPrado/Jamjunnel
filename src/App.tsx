import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_WIDGETS,
  SEED_ALBUMS,
  SEED_AUDIT_LOG,
  SEED_MEMORIES,
  SEED_PEOPLE,
} from './data/seed';
import type {
  Album,
  AlbumCategory,
  AuditEntry,
  AuthorizedAdmin,
  BackupLog,
  FilterState,
  HealthFilterKey,
  HolidayConfig,
  MemoriesDisplayMode,
  Memory,
  NavView,
  Person,
  TimeRangeKey,
  WidgetConfig,
} from './types';
import {
  buildArchiveExport,
  computeAnalytics,
  filterAndSortMemories,
  formatDisplayNameFromEmail,
  makeId,
  memoriesToCsv,
  mergeSyncedAlbums,
  mergeSyncedMemories,
  normalizeMemoryPeopleLinks,
  normalizePeopleArchive,
  normalizeTag,
  parseArchiveImport,
  reorderWidgets,
  resolveAssetKey,
  resolveHydratedMemories,
  scopeGalleryMemories,
  toggleWidgetSize,
  toggleWidgetVisibility,
} from './utils/archive';
import {
  getDefaultHolidayConfig,
  normalizeHolidayConfig,
  resolveActiveHolidayGreeting,
} from './utils/holiday';
import {
  addAuthorizedAdmin,
  checkIsAuthorizedAdmin,
  deleteAdminAlbum,
  deleteAdminMemory,
  deleteAdminPerson,
  deleteUserPrivateMemory,
  loadUserProfileAvatar,
  PRIMARY_OWNER_EMAIL,
  MAX_CLOUD_VIDEO_BYTES,
  publishAdminAlbum,
  publishAdminMemory,
  publishAdminPerson,
  publishAdminVideoChunks,
  pullPrivateBackup,
  pushPrivateBackup,
  pushPublicArchive,
  removeAuthorizedAdmin,
  saveHolidayConfig,
  saveUserPrivateMemory,
  saveUserPrivateVideoChunks,
  saveUserProfile,
  setCachedPersonAvatar,
  signOutUser,
  subscribeAuth,
  subscribeAuthorizedAdmins,
  subscribeHolidayConfig,
  subscribePublicArchive,
  subscribeUserPrivateMemories,
  subscribeUserProfile,
  updateUserPrivateMemoryFavorite,
  USER_PROFILE_AVATAR_DOC_ID,
  USER_PROFILE_DOC_ID,
} from './lib/firebase';
import {
  deleteLocalMedia,
  loadArchiveSnapshot,
  loadThumbnail,
  saveArchiveSnapshot,
  saveMediaBlob,
  saveThumbnail,
} from './lib/mediaVault';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { DashboardView } from './components/DashboardView';
import { MemoriesView } from './components/MemoriesView';
import { AlbumsView } from './components/AlbumsView';
import { PeopleView } from './components/PeopleView';
import { BackupAccessView } from './components/BackupAccessView';
import { WidgetCustomizerDrawer } from './components/WidgetCustomizerDrawer';
import { CommandPalette } from './components/CommandPalette';
import { LightboxModal } from './components/LightboxModal';
import { UploadModal } from './components/UploadModal';
import { LoginModal } from './components/LoginModal';
import { PublicArchiveView } from './components/PublicArchiveView';
import { PublicLightboxModal } from './components/PublicLightboxModal';
import { HolidayGlideLayer } from './components/HolidayGlideLayer';
import { HolidayAdminView } from './components/HolidayAdminView';
import { StudioView } from './components/StudioView';
import { assertAdminStudioAccess } from './utils/studio';

const STORAGE_KEYS = {
  memories: 'jam_junnel_memories_v1',
  memoriesBackup: 'jam_junnel_memories_backup_v1',
  albums: 'jam_junnel_albums_v1',
  albumsBackup: 'jam_junnel_albums_backup_v1',
  people: 'jam_junnel_people_v1',
  backupLogs: 'jam_junnel_backup_logs_v1',
  widgets: 'jam_junnel_widgets_v1',
  audit: 'jam_junnel_audit_v1',
  theme: 'jam_junnel_theme_v1',
  holidayConfig: 'jam_junnel_holiday_config_v1',
  deletedMemoryIds: 'jam_junnel_deleted_memory_ids_v1',
  deletedAlbumIds: 'jam_junnel_deleted_album_ids_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const DEFAULT_FILTERS: FilterState = {
  search: '',
  mediaType: 'all',
  albumId: 'all',
  personId: 'all',
  tag: 'all',
  sortBy: 'newest',
  healthFilter: 'all',
};

export default function App() {
  const deletedMemoryIdsRef = useRef<Set<string>>(
    new Set(readStorage<string[]>(STORAGE_KEYS.deletedMemoryIds, []))
  );
  const deletedAlbumIdsRef = useRef<Set<string>>(
    new Set(readStorage<string[]>(STORAGE_KEYS.deletedAlbumIds, []))
  );
  const allowEmptyWriteRef = useRef(false);
  const autoSyncRunningRef = useRef(false);

  const [memories, setMemories] = useState<Memory[]>(() => {
    const primary = readStorage<Memory[]>(STORAGE_KEYS.memories, SEED_MEMORIES);
    const backup = readStorage<Memory[]>(STORAGE_KEYS.memoriesBackup, []);
    return resolveHydratedMemories(
      Array.isArray(primary) ? primary : [],
      Array.isArray(backup) ? backup : [],
      readStorage<string[]>(STORAGE_KEYS.deletedMemoryIds, [])
    );
  });
  const [albums, setAlbums] = useState<Album[]>(() => {
    const primary = readStorage<Album[]>(STORAGE_KEYS.albums, SEED_ALBUMS);
    const backup = readStorage<Album[]>(STORAGE_KEYS.albumsBackup, []);
    return mergeSyncedAlbums(
      Array.isArray(backup) && backup.length > 0 ? backup : SEED_ALBUMS,
      Array.isArray(primary) ? primary : [],
      { deletedIds: readStorage<string[]>(STORAGE_KEYS.deletedAlbumIds, []) }
    );
  });
  const [people, setPeople] = useState<Person[]>(() =>
    normalizePeopleArchive(readStorage(STORAGE_KEYS.people, SEED_PEOPLE))
  );
  const [hasResolvedServerArchive, setHasResolvedServerArchive] = useState(false);
  const [backupLogs, setBackupLogs] = useState<BackupLog[]>(() =>
    readStorage(STORAGE_KEYS.backupLogs, [])
  );
  const [widgets, setWidgets] = useState<WidgetConfig[]>(() =>
    readStorage(STORAGE_KEYS.widgets, DEFAULT_WIDGETS)
  );
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(() =>
    readStorage(STORAGE_KEYS.audit, SEED_AUDIT_LOG)
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.theme);
      if (stored) return stored === 'dark';
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
    } catch {
      return false;
    }
  });
  const [holidayConfig, setHolidayConfig] = useState<HolidayConfig>(() => {
    const stored = readStorage<Partial<HolidayConfig> | null>(STORAGE_KEYS.holidayConfig, null);
    return stored ? normalizeHolidayConfig(stored) : getDefaultHolidayConfig();
  });
  const [calendarDayKey, setCalendarDayKey] = useState(() => new Date().toISOString().slice(0, 10));

  const [appMode, setAppMode] = useState<'public' | 'admin'>('public');
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [studioSeedMemory, setStudioSeedMemory] = useState<Memory | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('all');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [displayMode, setDisplayMode] = useState<MemoriesDisplayMode>('grid');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [privateUploadOpen, setPrivateUploadOpen] = useState(false);
  const [privateStudioOpen, setPrivateStudioOpen] = useState(false);
  const [privateStudioSeedMemory, setPrivateStudioSeedMemory] = useState<Memory | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [activeMemoryId, setActiveMemoryId] = useState<string | null>(null);
  const [publicSelection, setPublicSelection] = useState<{ id: string; isPrivateOwned: boolean } | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [privateMemories, setPrivateMemories] = useState<Memory[]>([]);
  const [userProfile, setUserProfile] = useState<Person | null>(null);
  const [userProfileAvatar, setUserProfileAvatar] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<'live' | 'local'>('local');
  const [syncBusy, setSyncBusy] = useState(false);
  const [admins, setAdmins] = useState<AuthorizedAdmin[]>([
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
  ]);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_KEYS.theme, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [isDark]);

  // Show "Admin Console" in the browser tab title only when an authorized admin opens it
  useEffect(() => {
    document.title =
      appMode === 'admin' && isAuthorizedAdmin
        ? 'Jamaica & Junnel — Admin Console'
        : 'Jamaica & Junnel — Memories Archive';
  }, [appMode, isAuthorizedAdmin]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.holidayConfig, JSON.stringify(holidayConfig));
    } catch {
      // ignore storage failure
    }
  }, [holidayConfig]);

  // Automatically re-check the holiday calendar if a visitor keeps the page open past midnight
  useEffect(() => {
    const id = window.setInterval(() => {
      const nextKey = new Date().toISOString().slice(0, 10);
      setCalendarDayKey((prev) => (prev === nextKey ? prev : nextKey));
    }, 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist archive & dashboard preferences safely (never wipe cached memories with [] on transient empty state)
  useEffect(() => {
    if (memories.length === 0 && !allowEmptyWriteRef.current) {
      return;
    }
    allowEmptyWriteRef.current = false;
    try {
      const serialized = JSON.stringify(memories);
      localStorage.setItem(STORAGE_KEYS.memories, serialized);
      if (memories.length > 0) {
        localStorage.setItem(STORAGE_KEYS.memoriesBackup, serialized);
      } else {
        localStorage.setItem(STORAGE_KEYS.memoriesBackup, '[]');
      }
    } catch {}
    void saveArchiveSnapshot('memories', memories);
  }, [memories]);
  useEffect(() => {
    try {
      const serialized = JSON.stringify(albums);
      localStorage.setItem(STORAGE_KEYS.albums, serialized);
      if (albums.length > 0) {
        localStorage.setItem(STORAGE_KEYS.albumsBackup, serialized);
      }
    } catch {}
    if (albums.length > 0) {
      void saveArchiveSnapshot('albums', albums);
    }
  }, [albums]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.people, JSON.stringify(people));
    } catch {}
  }, [people]);

  // Recover posted memories/albums from IndexedDB snapshot if localStorage was reset during a site update
  useEffect(() => {
    let active = true;
    void (async () => {
      const [idbMemories, idbAlbums] = await Promise.all([
        loadArchiveSnapshot<Memory[]>('memories'),
        loadArchiveSnapshot<Album[]>('albums'),
      ]);
      if (!active) return;
      if (Array.isArray(idbMemories) && idbMemories.length > 0) {
        setMemories((prev) =>
          resolveHydratedMemories(prev, idbMemories, deletedMemoryIdsRef.current)
        );
      }
      if (Array.isArray(idbAlbums) && idbAlbums.length > 0) {
        setAlbums((prev) =>
          mergeSyncedAlbums(prev, idbAlbums, { deletedIds: deletedAlbumIdsRef.current })
        );
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.backupLogs, JSON.stringify(backupLogs));
    } catch {}
  }, [backupLogs]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.widgets, JSON.stringify(widgets));
    } catch {}
  }, [widgets]);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(auditLog.slice(0, 50)));
    } catch {}
  }, [auditLog]);

  // Live Firebase auth & public archive subscriptions (graceful fallback to seeded local archive)
  useEffect(() => {
    const unsubAuth = subscribeAuth(async (user) => {
      setAuthUser(user);
      if (user?.email) {
        const ok = await checkIsAuthorizedAdmin(user.email);
        setIsAuthorizedAdmin(ok);
        if (ok) {
          setPrivateMemories([]);
          setUserProfile(null);
          setUserProfileAvatar(null);
          setAppMode('admin');
        } else {
          // Non-admin Gmail accounts stay in the main Gallery and see only their own posts alongside admin posts
          setAppMode('public');
        }
      } else {
        setIsAuthorizedAdmin(false);
        setPrivateMemories([]);
        setUserProfile(null);
        setUserProfileAvatar(null);
        setPublicSelection((prev) => (prev?.isPrivateOwned ? null : prev));
        setAppMode('public');
      }
    });

    const resolveTimeout = window.setTimeout(() => {
      setHasResolvedServerArchive(true);
    }, 6000);

    const unsubArchive = subscribePublicArchive({
      onMemories: (items, meta) => {
        const normalized = items.map((m) => ({
          ...m,
          assetKey: resolveAssetKey(m.assetKey, m.id) || m.assetKey,
          reelFrames: Array.isArray(m.reelFrames)
            ? m.reelFrames.map((f) => resolveAssetKey(f) || f)
            : m.reelFrames,
        }));
        setMemories((prev) =>
          mergeSyncedMemories(prev, normalized, {
            fromCache: meta.fromCache,
            deletedIds: deletedMemoryIdsRef.current,
          })
        );
        if (!meta.fromCache || normalized.length > 0) {
          setHasResolvedServerArchive(true);
        }
      },
      onAlbums: (items, meta) => {
        setAlbums((prev) =>
          mergeSyncedAlbums(prev, items, {
            fromCache: meta.fromCache,
            deletedIds: deletedAlbumIdsRef.current,
          })
        );
      },
      onPeople: (items) => {
        if (items.length > 0) {
          setPeople(
            normalizePeopleArchive(
              items.map((p) => ({
                ...p,
                avatarAssetKey:
                  p.hasCloudAvatar || p.avatarAssetKey?.startsWith('cloud:')
                    ? `cloud:${p.id}`
                    : resolveAssetKey(p.avatarAssetKey, p.id) || p.avatarAssetKey,
              }))
            )
          );
        }
      },
      onStatus: setSyncStatus,
    });

    const unsubHoliday = subscribeHolidayConfig((cfg) => {
      setHolidayConfig(cfg);
    });

    return () => {
      window.clearTimeout(resolveTimeout);
      unsubAuth();
      unsubArchive();
      unsubHoliday();
    };
  }, []);

  // Only subscribe to admin allowlist PII when an authorized admin is signed in
  useEffect(() => {
    if (!authUser || !isAuthorizedAdmin) return;
    const unsubAdmins = subscribeAuthorizedAdmins(
      (list) => setAdmins(list),
      () => {}
    );
    return () => {
      unsubAdmins();
    };
  }, [authUser, isAuthorizedAdmin]);

  // Automatically sync any locally pending (unsynced) admin memories back to Firestore when online
  useEffect(() => {
    if (!authUser || !isAuthorizedAdmin || syncStatus !== 'live' || autoSyncRunningRef.current) {
      return;
    }
    const pending = memories.filter(
      (m) => !m.cloudSynced && !deletedMemoryIdsRef.current.has(m.id)
    );
    if (pending.length === 0) return;
    autoSyncRunningRef.current = true;
    void (async () => {
      const syncedIds: string[] = [];
      for (const m of pending) {
        try {
          const localThumb = await loadThumbnail(m.id);
          await publishAdminMemory({ ...m, cloudSynced: true }, localThumb || undefined);
          syncedIds.push(m.id);
        } catch {
          // Leave pending for retry on next reconnect/visit
        }
      }
      if (syncedIds.length > 0) {
        const syncedSet = new Set(syncedIds);
        setMemories((prev) =>
          prev.map((m) => (syncedSet.has(m.id) ? { ...m, cloudSynced: true } : m))
        );
      }
      autoSyncRunningRef.current = false;
    })();
  }, [authUser, isAuthorizedAdmin, syncStatus, memories]);

  // Strictly isolated private memories & personal profile listeners for signed-in non-admin accounts
  useEffect(() => {
    if (!authUser?.uid || isAuthorizedAdmin) {
      setPrivateMemories([]);
      setUserProfile(null);
      setUserProfileAvatar(null);
      return;
    }
    let cancelled = false;
    const uid = authUser.uid;
    const unsubPrivate = subscribeUserPrivateMemories(
      uid,
      (items) => setPrivateMemories(items),
      () => {}
    );
    const unsubProfile = subscribeUserProfile(
      uid,
      (profile) => setUserProfile(profile),
      () => {}
    );
    const localAvatarKey = `${USER_PROFILE_AVATAR_DOC_ID}_${uid}`;
    void loadThumbnail(localAvatarKey).then((cached) => {
      if (!cancelled && cached) {
        setUserProfileAvatar((prev) => prev || cached);
      }
    });
    void loadUserProfileAvatar(uid).then((remote) => {
      if (!cancelled && remote) {
        setUserProfileAvatar(remote);
        void saveThumbnail(localAvatarKey, remote).catch(() => {});
      }
    });
    return () => {
      cancelled = true;
      unsubPrivate();
      unsubProfile();
    };
  }, [authUser?.uid, isAuthorizedAdmin]);

  // Keyboard shortcuts (Cmd/Ctrl+K and Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (appMode === 'admin' && isAuthorizedAdmin) {
          e.preventDefault();
          setPaletteOpen((v) => !v);
        }
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
        setCustomizerOpen(false);
        setActiveMemoryId(null);
        setPublicSelection(null);
        setUploadOpen(false);
        setPrivateUploadOpen(false);
        setLoginOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appMode, isAuthorizedAdmin]);

  const recordAudit = useCallback(
    (action: string, detail: string, category: AuditEntry['category']) => {
      const actor = authUser?.email ? authUser.email.split('@')[0] : 'Admin';
      setAuditLog((prev) => [
        {
          id: makeId('aud'),
          actor,
          action,
          detail,
          category,
          timestampMs: Date.now(),
        },
        ...prev.slice(0, 49),
      ]);
    },
    [authUser]
  );

  const analytics = useMemo(
    () => computeAnalytics(memories, albums, people, timeRange),
    [memories, albums, people, timeRange]
  );

  const filteredMemories = useMemo(
    () => filterAndSortMemories(memories, filters),
    [memories, filters]
  );

  const activeMemory = useMemo(
    () => memories.find((m) => m.id === activeMemoryId) || null,
    [memories, activeMemoryId]
  );

  const unbackedCount = useMemo(
    () => memories.filter((m) => !m.cloudSynced).length,
    [memories]
  );

  // Memory CRUD & Bulk Actions (Admin -> publishes to public main page across all devices)
  const handleCreateMemory = async (
    mem: Memory,
    thumbDataUrl?: string,
    mediaBlob?: Blob
  ) => {
    let chunkCount = 0;
    let hasCloudVideoChunks = false;

    // Persist a durable local thumbnail copy immediately so updates/offline retries never lose it
    if (thumbDataUrl) {
      void saveThumbnail(mem.id, thumbDataUrl).catch(() => {});
    }

    // Persist full-resolution HD photo blob locally for instant crisp viewing
    if (mediaBlob && mem.mediaType === 'photo') {
      void saveMediaBlob(mem.id, mediaBlob).catch(() => {});
    }

    if (deletedMemoryIdsRef.current.has(mem.id)) {
      deletedMemoryIdsRef.current.delete(mem.id);
      try {
        localStorage.setItem(
          STORAGE_KEYS.deletedMemoryIds,
          JSON.stringify(Array.from(deletedMemoryIdsRef.current).slice(-500))
        );
      } catch {}
    }

    if (isAuthorizedAdmin && mediaBlob && mediaBlob.size <= MAX_CLOUD_VIDEO_BYTES) {
      try {
        chunkCount = await publishAdminVideoChunks(mem.id, mediaBlob, mem.mimeType);
        hasCloudVideoChunks = chunkCount > 0;
      } catch {
        const kindLabel = mem.mediaType === 'video' ? 'video clip' : 'HD photo';
        showToast(`Could not sync ${kindLabel} for "${mem.title}". Preview image will still publish.`);
      }
    }

    const pendingRecord: Memory = {
      ...mem,
      assetKey: `cloud:${mem.id}`,
      hasCloudThumb: Boolean(thumbDataUrl),
      hasCloudVideoChunks,
      cloudVideoChunkCount: chunkCount,
      cloudSynced: false,
    };
    setMemories((prev) => [pendingRecord, ...prev.filter((m) => m.id !== pendingRecord.id)]);
    recordAudit('Added memory', mem.title, 'memory');
    if (isAuthorizedAdmin) {
      try {
        await publishAdminMemory({ ...pendingRecord, cloudSynced: true }, thumbDataUrl);
        setMemories((prev) =>
          prev.map((m) => (m.id === pendingRecord.id ? { ...m, cloudSynced: true } : m))
        );
        showToast(`Published "${mem.title}" to the main page.`);
      } catch {
        showToast(`Saved "${mem.title}" safely on this device. It will auto-sync when online.`);
      }
    } else {
      showToast(`Added "${mem.title}" to archive.`);
    }
  };

  const handlePublishStudioMemory = async (
    mem: Memory,
    thumbDataUrl: string,
    hdBlob?: Blob
  ) => {
    assertAdminStudioAccess(isAuthorizedAdmin, 'publish edited photos, collages, or music to the webpage');
    await handleCreateMemory(mem, thumbDataUrl, hdBlob);
  };

  const handleOpenInStudio = (mem: Memory) => {
    if (!isAuthorizedAdmin) {
      setLoginOpen(true);
      showToast('Only authorized admins can open the Creative Studio.');
      return;
    }
    setStudioSeedMemory(mem);
    setActiveView('studio');
  };

  const handleSaveHolidayConfig = async (next: HolidayConfig) => {
    if (!isAuthorizedAdmin) {
      setLoginOpen(true);
      throw new Error('Only authorized administrators can update the holiday greeting.');
    }
    const updated = { ...next, updatedAtMs: Date.now() };
    await saveHolidayConfig(updated);
    setHolidayConfig(updated);
    recordAudit('Updated holiday greeting', updated.greeting, 'access');
    showToast('Published holiday greeting to the main page.');
  };

  // Non-admin Gmail private memory handlers (strictly isolated under users/{uid}; never touch publicMemories)
  const handleCreatePrivateMemory = async (
    mem: Memory,
    thumbDataUrl?: string,
    mediaBlob?: Blob
  ) => {
    if (!authUser?.uid || isAuthorizedAdmin) return;
    let chunkCount = 0;
    let hasCloudVideoChunks = false;

    if (mediaBlob && mediaBlob.size <= MAX_CLOUD_VIDEO_BYTES) {
      try {
        chunkCount = await saveUserPrivateVideoChunks(
          authUser.uid,
          mem.id,
          mediaBlob,
          mem.mimeType
        );
        hasCloudVideoChunks = chunkCount > 0;
      } catch {
        const kindLabel = mem.mediaType === 'video' ? 'video clip' : 'HD photo';
        showToast(`Could not sync ${kindLabel} for "${mem.title}". Preview image will still save.`);
      }
    }

    await saveUserPrivateMemory(
      authUser.uid,
      {
        ...mem,
        hasCloudVideoChunks,
        cloudVideoChunkCount: chunkCount,
      },
      thumbDataUrl
    );
    showToast(`Added "${mem.title}" to your Gallery (visible only to you).`);
  };

  const handleTogglePrivateFavorite = async (mem: Memory) => {
    if (!authUser?.uid || isAuthorizedAdmin) return;
    try {
      await updateUserPrivateMemoryFavorite(authUser.uid, mem, !mem.isFavorite);
    } catch {
      showToast('Could not update favorite status.');
    }
  };

  const handleDeletePrivateMemory = async (memoryId: string) => {
    if (!authUser?.uid || isAuthorizedAdmin) return;
    try {
      const target = privateMemories.find((m) => m.id === memoryId);
      await deleteUserPrivateMemory(authUser.uid, memoryId, target?.cloudVideoChunkCount || 0);
      void deleteLocalMedia(memoryId);
      showToast('Deleted private memory.');
    } catch {
      showToast('Could not delete private memory.');
    }
  };

  const handleSaveUserProfile = async (
    patch: { name?: string },
    avatarDataUrl?: string
  ) => {
    if (!authUser?.uid || isAuthorizedAdmin) return;
    const now = Date.now();
    const fallbackName = formatDisplayNameFromEmail(authUser.email, authUser.displayName);
    const nextName = (patch.name ?? userProfile?.name ?? fallbackName).trim().slice(0, 120) || fallbackName;
    const hasAvatar = Boolean(avatarDataUrl) || Boolean(userProfileAvatar) || Boolean(userProfile?.hasCloudAvatar);
    const nextProfile: Person = {
      id: USER_PROFILE_DOC_ID,
      name: nextName,
      relationship: (authUser.email || '').trim().slice(0, 120),
      notes: 'Your personal profile (visible only to your account).',
      avatarAssetKey: hasAvatar ? `vault:${USER_PROFILE_AVATAR_DOC_ID}` : undefined,
      hasCloudAvatar: hasAvatar,
      createdAtMs: userProfile?.createdAtMs || now,
      updatedAtMs: now,
    };
    await saveUserProfile(authUser.uid, nextProfile, avatarDataUrl);
    setUserProfile(nextProfile);
    if (avatarDataUrl) {
      setUserProfileAvatar(avatarDataUrl);
      void saveThumbnail(`${USER_PROFILE_AVATAR_DOC_ID}_${authUser.uid}`, avatarDataUrl).catch(() => {});
      showToast('Updated your profile picture.');
    } else {
      showToast('Updated your profile.');
    }
  };

  const persistDeletedMemoryIds = (ids: string[]) => {
    for (const id of ids) {
      deletedMemoryIdsRef.current.add(id);
    }
    try {
      localStorage.setItem(
        STORAGE_KEYS.deletedMemoryIds,
        JSON.stringify(Array.from(deletedMemoryIdsRef.current).slice(-500))
      );
    } catch {}
  };

  const handleUpdateMemory = (id: string, patch: Partial<Memory>) => {
    const existing = memories.find((m) => m.id === id);
    if (!existing) return;
    const nextMem: Memory = {
      ...existing,
      ...patch,
      updatedAtMs: Date.now(),
      cloudSynced: isAuthorizedAdmin ? existing.cloudSynced : false,
    };
    setMemories((prev) => prev.map((m) => (m.id === id ? nextMem : m)));
    if (isAuthorizedAdmin) {
      void publishAdminMemory({ ...nextMem, cloudSynced: true })
        .then(() => {
          setMemories((prev) =>
            prev.map((m) => (m.id === id ? { ...m, cloudSynced: true } : m))
          );
        })
        .catch(() => {
          setMemories((prev) =>
            prev.map((m) => (m.id === id ? { ...m, cloudSynced: false } : m))
          );
        });
    }
    recordAudit('Updated memory', patch.title || id, 'memory');
  };

  const handleToggleFavorite = (id: string) => {
    const existing = memories.find((m) => m.id === id);
    if (!existing) return;
    const nextMem: Memory = {
      ...existing,
      isFavorite: !existing.isFavorite,
      updatedAtMs: Date.now(),
    };
    setMemories((prev) => prev.map((m) => (m.id === id ? nextMem : m)));
    if (isAuthorizedAdmin) {
      void publishAdminMemory({ ...nextMem, cloudSynced: true }).catch(() => {
        setMemories((prev) =>
          prev.map((m) => (m.id === id ? { ...m, cloudSynced: false } : m))
        );
      });
    }
  };

  const handleDeleteMemory = (id: string) => {
    const target = memories.find((m) => m.id === id);
    persistDeletedMemoryIds([id]);
    if (memories.length <= 1) {
      allowEmptyWriteRef.current = true;
    }
    setMemories((prev) => prev.filter((m) => m.id !== id));
    void deleteLocalMedia(id);
    if (isAuthorizedAdmin) {
      void deleteAdminMemory(id, target?.cloudVideoChunkCount || 0).catch(() => {});
    }
    if (target) {
      recordAudit('Deleted memory', target.title, 'memory');
      showToast(`Deleted "${target.title}".`);
    }
  };

  const handleBulkFavorite = (ids: string[], favorite: boolean) => {
    const set = new Set(ids);
    const now = Date.now();
    const updatedItems = memories
      .filter((m) => set.has(m.id))
      .map((m) => ({ ...m, isFavorite: favorite, updatedAtMs: now }));
    setMemories((prev) =>
      prev.map((m) => (set.has(m.id) ? { ...m, isFavorite: favorite, updatedAtMs: now } : m))
    );
    if (isAuthorizedAdmin && updatedItems.length > 0) {
      void pushPublicArchive(updatedItems, [], []).catch(() => {});
    }
    recordAudit('Bulk updated favorites', `${ids.length} memories`, 'memory');
    showToast(`Starred ${ids.length} memories.`);
  };

  const handleBulkAssignAlbum = (ids: string[], albumId: string | null) => {
    const set = new Set(ids);
    const now = Date.now();
    const albumName = albumId ? albums.find((a) => a.id === albumId)?.title || 'Album' : 'Unassigned';
    const updatedItems = memories
      .filter((m) => set.has(m.id))
      .map((m) => ({ ...m, albumId, updatedAtMs: now }));
    setMemories((prev) =>
      prev.map((m) => (set.has(m.id) ? { ...m, albumId, updatedAtMs: now } : m))
    );
    if (isAuthorizedAdmin && updatedItems.length > 0) {
      void pushPublicArchive(updatedItems, [], []).catch(() => {});
    }
    recordAudit('Bulk assigned album', `${ids.length} items → ${albumName}`, 'memory');
    showToast(`Moved ${ids.length} items to ${albumName}.`);
  };

  const handleBulkAddTag = (ids: string[], rawTag: string) => {
    const tag = normalizeTag(rawTag);
    if (!tag) return;
    const set = new Set(ids);
    const now = Date.now();
    const updatedItems = memories
      .filter((m) => set.has(m.id) && !m.tags.includes(tag))
      .map((m) => ({ ...m, tags: [...m.tags, tag], updatedAtMs: now }));
    setMemories((prev) =>
      prev.map((m) =>
        set.has(m.id) && !m.tags.includes(tag)
          ? { ...m, tags: [...m.tags, tag], updatedAtMs: now }
          : m
      )
    );
    if (isAuthorizedAdmin && updatedItems.length > 0) {
      void pushPublicArchive(updatedItems, [], []).catch(() => {});
    }
    recordAudit('Bulk tagged memories', `#${tag} added to ${ids.length} items`, 'memory');
    showToast(`Added #${tag} to ${ids.length} memories.`);
  };

  const handleBulkMarkSynced = (ids: string[]) => {
    const set = new Set(ids);
    const targets = memories.filter((m) => set.has(m.id));
    setMemories((prev) => prev.map((m) => (set.has(m.id) ? { ...m, cloudSynced: true } : m)));
    if (isAuthorizedAdmin && targets.length > 0) {
      void pushPublicArchive(targets, [], []).catch(() => {});
    }
    recordAudit('Marked cloud synced', `${ids.length} memories`, 'sync');
    showToast(`Marked ${ids.length} items as synced.`);
  };

  const handleBulkDelete = (ids: string[]) => {
    const set = new Set(ids);
    const targets = memories.filter((m) => set.has(m.id));
    persistDeletedMemoryIds(ids);
    if (targets.length >= memories.length) {
      allowEmptyWriteRef.current = true;
    }
    setMemories((prev) => prev.filter((m) => !set.has(m.id)));
    targets.forEach((m) => {
      void deleteLocalMedia(m.id);
      if (isAuthorizedAdmin) {
        void deleteAdminMemory(m.id, m.cloudVideoChunkCount || 0).catch(() => {});
      }
    });
    recordAudit('Bulk deleted memories', `${ids.length} items removed`, 'memory');
    showToast(`Deleted ${ids.length} memories.`);
  };

  // Albums & People
  const handleCreateAlbum = (data: { title: string; description: string; category: AlbumCategory }) => {
    const album: Album = {
      id: makeId('album'),
      title: data.title,
      description: data.description,
      category: data.category,
      coverMemoryId: null,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    setAlbums((prev) => [album, ...prev]);
    if (isAuthorizedAdmin) {
      void publishAdminAlbum(album).catch(() => {});
    }
    recordAudit('Created album', album.title, 'album');
    showToast(`Created album "${album.title}".`);
  };

  const handleDeleteAlbum = (id: string) => {
    const target = albums.find((a) => a.id === id);
    deletedAlbumIdsRef.current.add(id);
    try {
      localStorage.setItem(
        STORAGE_KEYS.deletedAlbumIds,
        JSON.stringify(Array.from(deletedAlbumIdsRef.current).slice(-200))
      );
    } catch {}
    const now = Date.now();
    const affectedMemories = memories
      .filter((m) => m.albumId === id)
      .map((m) => ({ ...m, albumId: null, updatedAtMs: now }));
    setAlbums((prev) => prev.filter((a) => a.id !== id));
    setMemories((prev) =>
      prev.map((m) => (m.albumId === id ? { ...m, albumId: null, updatedAtMs: now } : m))
    );
    if (isAuthorizedAdmin) {
      void deleteAdminAlbum(id).catch(() => {});
      if (affectedMemories.length > 0) {
        void pushPublicArchive(affectedMemories, [], []).catch(() => {});
      }
    }
    if (target) {
      recordAudit('Deleted album', target.title, 'album');
      showToast(`Deleted album "${target.title}".`);
    }
  };

  const handleAddPerson = async (data: {
    name: string;
    relationship: string;
    notes: string;
    avatarAssetKey?: string;
    avatarDataUrl?: string;
  }) => {
    if (!isAuthorizedAdmin) {
      showToast('Only authorized admins can add profiles.');
      return;
    }
    const id = makeId('person');
    const now = Date.now();
    const hasAvatar = Boolean(data.avatarDataUrl);
    const person: Person = {
      id,
      name: data.name,
      relationship: data.relationship,
      notes: data.notes,
      avatarAssetKey: hasAvatar ? `cloud:${id}` : data.avatarAssetKey,
      hasCloudAvatar: hasAvatar,
      createdAtMs: now,
      updatedAtMs: now,
    };
    if (data.avatarDataUrl) {
      setCachedPersonAvatar(id, data.avatarDataUrl, now);
      void saveThumbnail(`avatar_${id}`, data.avatarDataUrl).catch(() => {});
    }
    setPeople((prev) => [...prev, person]);
    recordAudit('Added person profile', person.name, 'person');
    try {
      await publishAdminPerson(person, data.avatarDataUrl);
      showToast(`Added "${person.name}" and published to the main page.`);
    } catch {
      showToast(`Added "${person.name}" locally. Sync when online.`);
    }
  };

  const handleUpdatePerson = async (
    id: string,
    patch: Partial<Person>,
    avatarDataUrl?: string
  ) => {
    if (!isAuthorizedAdmin) {
      showToast('Only authorized admins can update profiles.');
      return;
    }
    const existing = people.find((p) => p.id === id);
    if (!existing) return;
    const now = Date.now();
    const updated: Person = {
      ...existing,
      ...patch,
      avatarAssetKey: avatarDataUrl ? `cloud:${id}` : patch.avatarAssetKey ?? existing.avatarAssetKey,
      hasCloudAvatar: avatarDataUrl ? true : patch.hasCloudAvatar ?? existing.hasCloudAvatar,
      updatedAtMs: now,
    };
    if (avatarDataUrl) {
      setCachedPersonAvatar(id, avatarDataUrl, now);
      void saveThumbnail(`avatar_${id}`, avatarDataUrl).catch(() => {});
    }
    setPeople((prev) => prev.map((p) => (p.id === id ? updated : p)));
    recordAudit(
      avatarDataUrl ? 'Updated profile picture' : 'Updated person profile',
      updated.name,
      'person'
    );
    try {
      await publishAdminPerson(updated, avatarDataUrl);
      showToast(
        avatarDataUrl
          ? `Updated profile picture for "${updated.name}".`
          : `Updated "${updated.name}".`
      );
    } catch {
      showToast('Saved profile update locally. Sync when online.');
    }
  };

  const handleDeletePerson = (id: string) => {
    if (!isAuthorizedAdmin) {
      showToast('Only authorized admins can remove profiles.');
      return;
    }
    const target = people.find((p) => p.id === id);
    setPeople((prev) => prev.filter((p) => p.id !== id));
    setMemories((prev) =>
      prev.map((m) => ({
        ...m,
        personIds: m.personIds.filter((pid) => pid !== id),
      }))
    );
    void deleteLocalMedia(`avatar_${id}`);
    void deleteAdminPerson(id).catch(() => {});
    if (target) {
      recordAudit('Removed person profile', target.name, 'person');
      showToast(`Removed "${target.name}".`);
    }
  };

  // Exports & Imports
  const handleExportCsv = () => {
    const csv = memoriesToCsv(memories, albums);
    downloadBlob(csv, `jamaica-junnel-analytics-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
    const log: BackupLog = {
      id: makeId('log'),
      action: 'export',
      summary: 'CSV analytics report downloaded',
      memoryCount: memories.length,
      albumCount: albums.length,
      peopleCount: people.length,
      createdAtMs: Date.now(),
    };
    setBackupLogs((prev) => [log, ...prev]);
    recordAudit('Exported CSV report', `${memories.length} records`, 'export');
    showToast('Downloaded CSV analytics report.');
  };

  const handleExportJson = () => {
    const payload = buildArchiveExport(memories, albums, people);
    downloadBlob(
      JSON.stringify(payload, null, 2),
      `jamaica-junnel-archive-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    const log: BackupLog = {
      id: makeId('log'),
      action: 'export',
      summary: 'Full JSON archive backup downloaded',
      memoryCount: memories.length,
      albumCount: albums.length,
      peopleCount: people.length,
      createdAtMs: Date.now(),
    };
    setBackupLogs((prev) => [log, ...prev]);
    recordAudit('Exported JSON backup', `${memories.length} memories`, 'export');
    showToast('Downloaded JSON archive backup.');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseArchiveImport(text);
      setMemories(normalizeMemoryPeopleLinks(parsed.memories));
      setAlbums(parsed.albums);
      setPeople(normalizePeopleArchive(parsed.people));
      const log: BackupLog = {
        id: makeId('log'),
        action: 'import',
        summary: `Imported from ${file.name}`,
        memoryCount: parsed.memories.length,
        albumCount: parsed.albums.length,
        peopleCount: parsed.people.length,
        createdAtMs: Date.now(),
      };
      setBackupLogs((prev) => [log, ...prev]);
      recordAudit('Imported archive', `${parsed.memories.length} memories`, 'sync');
      showToast(`Imported ${parsed.memories.length} memories from backup.`);
    } catch (err: any) {
      showToast(err?.message || 'Could not import archive file.');
    }
  };

  // Cloud Sync
  const handlePushCloud = async () => {
    if (!authUser) {
      setLoginOpen(true);
      return;
    }
    setSyncBusy(true);
    try {
      const log: BackupLog = {
        id: makeId('log'),
        action: 'push',
        summary: 'Pushed snapshot to private cloud vault',
        memoryCount: memories.length,
        albumCount: albums.length,
        peopleCount: people.length,
        createdAtMs: Date.now(),
      };
      await pushPrivateBackup(authUser.uid, memories, albums, people, log);
      setMemories((prev) => prev.map((m) => ({ ...m, cloudSynced: true })));
      setBackupLogs((prev) => [log, ...prev]);
      recordAudit('Pushed cloud backup', `${memories.length} items synced`, 'sync');
      showToast('Cloud backup completed.');
    } catch (err: any) {
      showToast(err?.message || 'Cloud backup failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullCloud = async () => {
    if (!authUser) {
      setLoginOpen(true);
      return;
    }
    setSyncBusy(true);
    try {
      const data = await pullPrivateBackup(authUser.uid);
      if (data.memories.length > 0) setMemories(data.memories);
      if (data.albums.length > 0) setAlbums(data.albums);
      if (data.people.length > 0) setPeople(data.people);
      if (data.logs.length > 0) setBackupLogs(data.logs);
      recordAudit('Restored cloud backup', `${data.memories.length} memories`, 'sync');
      showToast(`Restored ${data.memories.length} memories from cloud vault.`);
    } catch (err: any) {
      showToast(err?.message || 'Restore failed.');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleSyncPublic = async () => {
    if (!isAuthorizedAdmin) {
      showToast('Sign in with an authorized admin account to publish.');
      return;
    }
    setSyncBusy(true);
    try {
      await pushPublicArchive(memories, albums, people);
      await deleteAdminPerson('person_junnel').catch(() => {});
      setMemories((prev) => prev.map((m) => ({ ...m, cloudSynced: true })));
      const log: BackupLog = {
        id: makeId('log'),
        action: 'sync_public',
        summary: 'Published live archive to public collection',
        memoryCount: memories.length,
        albumCount: albums.length,
        peopleCount: people.length,
        createdAtMs: Date.now(),
      };
      setBackupLogs((prev) => [log, ...prev]);
      recordAudit('Published live archive', `${memories.length} items`, 'sync');
      showToast('Published live archive.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to publish archive.');
    } finally {
      setSyncBusy(false);
    }
  };

  // Widget Layout
  const handleAddCustomWidget = (widget: Omit<WidgetConfig, 'id' | 'order'>) => {
    setWidgets((prev) => [
      ...prev,
      {
        ...widget,
        id: makeId('widget'),
        order: prev.length,
      },
    ]);
    recordAudit('Added custom widget', widget.title, 'widget');
    showToast(`Added "${widget.title}" widget.`);
  };

  const handleRemoveCustomWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id).map((w, i) => ({ ...w, order: i })));
  };

  const handleUpdateCustomNote = (id: string, note: string) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, customNote: note } : w)));
  };

  // Jump helpers from Dashboard widgets
  const jumpToHealth = (key: HealthFilterKey) => {
    setFilters({ ...DEFAULT_FILTERS, healthFilter: key });
    setActiveView('memories');
  };
  const jumpToAlbum = (albumId: string) => {
    setFilters({ ...DEFAULT_FILTERS, albumId });
    setActiveView('memories');
  };
  const jumpToTag = (tag: string) => {
    setFilters({ ...DEFAULT_FILTERS, tag });
    setActiveView('memories');
  };
  const jumpToPerson = (personId: string) => {
    setFilters({ ...DEFAULT_FILTERS, personId });
    setActiveView('memories');
  };

  const showAdminConsole = appMode === 'admin' && isAuthorizedAdmin;
  const isNonAdminSignedIn = Boolean(authUser?.uid && !isAuthorizedAdmin);

  const activeHoliday = useMemo(
    () => resolveActiveHolidayGreeting(holidayConfig, new Date()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [holidayConfig, calendarDayKey]
  );

  const galleryItems = useMemo(
    () => scopeGalleryMemories(memories, privateMemories, isNonAdminSignedIn),
    [memories, privateMemories, isNonAdminSignedIn]
  );
  const publicMemoryIndex = publicSelection
    ? galleryItems.findIndex(
        (item) =>
          item.memory.id === publicSelection.id &&
          item.isPrivateOwned === publicSelection.isPrivateOwned
      )
    : -1;
  const publicActiveItem = publicMemoryIndex >= 0 ? galleryItems[publicMemoryIndex] : null;

  return (
    <ErrorBoundary>
      <HolidayGlideLayer
        enabled={
          !showAdminConsole &&
          Boolean(activeHoliday) &&
          holidayConfig.snowEnabled
        }
        stickerId={activeHoliday?.stickerId}
      />
      {!showAdminConsole ? (
        <>
          <PublicArchiveView
            memories={isNonAdminSignedIn ? [] : memories}
            privateMemories={isNonAdminSignedIn ? privateMemories : []}
            userUid={authUser?.uid || null}
            albums={isNonAdminSignedIn ? [] : albums}
            people={isNonAdminSignedIn ? [] : people}
            isDark={isDark}
            isLoadingArchive={!isNonAdminSignedIn && !hasResolvedServerArchive && memories.length === 0}
            isAuthorizedAdmin={isAuthorizedAdmin}
            userEmail={authUser?.email || null}
            userDisplayName={
              isNonAdminSignedIn
                ? userProfile?.name || formatDisplayNameFromEmail(authUser?.email, authUser?.displayName)
                : ''
            }
            userProfileAvatar={isNonAdminSignedIn ? userProfileAvatar : null}
            onUpdateUserProfile={isNonAdminSignedIn ? handleSaveUserProfile : undefined}
            activeHoliday={activeHoliday}
            onToggleTheme={() => setIsDark((d) => !d)}
            onOpenLogin={() => setLoginOpen(true)}
            onOpenAdminConsole={() => setAppMode('admin')}
            onOpenPrivateUpload={() => setPrivateUploadOpen(true)}
            onOpenPrivateStudio={() => {
              setPrivateStudioSeedMemory(null);
              setPrivateStudioOpen(true);
            }}
            onTogglePrivateFavorite={handleTogglePrivateFavorite}
            onDeletePrivateMemory={handleDeletePrivateMemory}
            onSignOut={async () => {
              setPrivateStudioOpen(false);
              setPrivateStudioSeedMemory(null);
              await signOutUser();
              showToast('Signed out.');
            }}
            onOpenMemory={(m, isPrivateOwned) => setPublicSelection({ id: m.id, isPrivateOwned })}
          />

          <PublicLightboxModal
            memory={publicActiveItem?.memory || null}
            albums={albums}
            privateVaultUid={authUser?.uid || null}
            isPrivateOwned={Boolean(publicActiveItem?.isPrivateOwned)}
            onToggleFavorite={handleTogglePrivateFavorite}
            onDeleteMemory={handleDeletePrivateMemory}
            onEditInStudio={
              isNonAdminSignedIn
                ? (mem) => {
                    setPrivateStudioSeedMemory(mem);
                    setPrivateStudioOpen(true);
                  }
                : undefined
            }
            onClose={() => setPublicSelection(null)}
            onPrev={
              galleryItems.length > 1 && publicMemoryIndex >= 0
                ? () => {
                    const prev = galleryItems[(publicMemoryIndex - 1 + galleryItems.length) % galleryItems.length];
                    setPublicSelection({ id: prev.memory.id, isPrivateOwned: prev.isPrivateOwned });
                  }
                : undefined
            }
            onNext={
              galleryItems.length > 1 && publicMemoryIndex >= 0
                ? () => {
                    const next = galleryItems[(publicMemoryIndex + 1) % galleryItems.length];
                    setPublicSelection({ id: next.memory.id, isPrivateOwned: next.isPrivateOwned });
                  }
                : undefined
            }
          />

          {isNonAdminSignedIn && (
            <UploadModal
              open={privateUploadOpen}
              albums={[]}
              people={[]}
              privateMode
              onClose={() => setPrivateUploadOpen(false)}
              onCreated={handleCreatePrivateMemory}
            />
          )}

          {isNonAdminSignedIn && privateStudioOpen && (
            <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F6F7F9] dark:bg-[#0B0F17]">
              <div className="mx-auto w-full max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
                <StudioView
                  mode="private"
                  isAuthorizedAdmin={false}
                  isSignedIn={Boolean(authUser?.uid)}
                  privateVaultUid={authUser?.uid || null}
                  memories={privateMemories}
                  albums={[]}
                  people={[]}
                  seedMemory={privateStudioSeedMemory}
                  onClearSeed={() => setPrivateStudioSeedMemory(null)}
                  onOpenLogin={() => setLoginOpen(true)}
                  onPublish={async (mem, thumbDataUrl, hdBlob) => {
                    await handleCreatePrivateMemory(mem, thumbDataUrl, hdBlob);
                    showToast(`"${mem.title}" saved to your private Gallery.`);
                  }}
                  onBack={() => setPrivateStudioOpen(false)}
                  onViewPublicSite={() => setPrivateStudioOpen(false)}
                />
              </div>
            </div>
          )}

          <LoginModal
            open={loginOpen}
            onClose={() => setLoginOpen(false)}
            onSuccess={(msg) => showToast(msg)}
          />

          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-[60] rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900 animate-modal-in"
            >
              {toast}
            </div>
          )}
        </>
      ) : (
      <div className="min-h-screen bg-[#F6F7F9] text-[#111827] dark:bg-[#0B0F17] dark:text-[#F1F5F9]">
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          counts={{
            memories: memories.length,
            albums: albums.length,
            people: people.length,
            unbacked: unbackedCount,
          }}
          syncStatus={syncStatus}
          userEmail={authUser?.email || null}
          isAuthorizedAdmin={isAuthorizedAdmin}
          onOpenLogin={() => setLoginOpen(true)}
          onOpenUpload={() => setUploadOpen(true)}
          onViewPublicSite={() => setAppMode('public')}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="lg:pl-[248px] flex min-h-screen flex-col">
          <TopHeader
            activeView={activeView}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenCustomizer={() => setCustomizerOpen(true)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onOpenUpload={() => setUploadOpen(true)}
          />

          <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {activeView === 'dashboard' && (
              <DashboardView
                analytics={analytics}
                memories={memories}
                albums={albums}
                widgets={widgets}
                auditLog={auditLog}
                timeRange={timeRange}
                onChangeTimeRange={setTimeRange}
                isDark={isDark}
                onJumpToHealth={jumpToHealth}
                onJumpToAlbum={jumpToAlbum}
                onJumpToTag={jumpToTag}
                onJumpToPerson={jumpToPerson}
                onOpenCustomizer={() => setCustomizerOpen(true)}
                onReorderWidget={(id, dir) => setWidgets((prev) => reorderWidgets(prev, id, dir))}
                onToggleWidgetSize={(id) => setWidgets((prev) => toggleWidgetSize(prev, id))}
                onRemoveCustomWidget={handleRemoveCustomWidget}
                onUpdateCustomNote={handleUpdateCustomNote}
                onExportCsv={handleExportCsv}
                onExportJson={handleExportJson}
                onOpenMemory={(m) => setActiveMemoryId(m.id)}
              />
            )}

            {activeView === 'studio' && (
              <StudioView
                memories={memories}
                albums={albums}
                people={people}
                isAuthorizedAdmin={isAuthorizedAdmin}
                seedMemory={studioSeedMemory}
                onClearSeed={() => setStudioSeedMemory(null)}
                onOpenLogin={() => setLoginOpen(true)}
                onPublish={handlePublishStudioMemory}
                onViewPublicSite={() => setAppMode('public')}
              />
            )}

            {activeView === 'memories' && (
              <MemoriesView
                memories={filteredMemories}
                allMemoriesCount={memories.length}
                albums={albums}
                people={people}
                filters={filters}
                onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
                onResetFilters={() => setFilters(DEFAULT_FILTERS)}
                displayMode={displayMode}
                onChangeDisplayMode={setDisplayMode}
                onOpenMemory={(m) => setActiveMemoryId(m.id)}
                onToggleFavorite={handleToggleFavorite}
                onBulkFavorite={handleBulkFavorite}
                onBulkAssignAlbum={handleBulkAssignAlbum}
                onBulkAddTag={handleBulkAddTag}
                onBulkMarkSynced={handleBulkMarkSynced}
                onBulkDelete={handleBulkDelete}
                onOpenUpload={() => setUploadOpen(true)}
              />
            )}

            {activeView === 'albums' && (
              <AlbumsView
                albums={albums}
                memories={memories}
                onCreateAlbum={handleCreateAlbum}
                onDeleteAlbum={handleDeleteAlbum}
                onOpenAlbum={jumpToAlbum}
              />
            )}

            {activeView === 'people' && (
              <PeopleView
                people={people}
                memories={memories}
                isAuthorizedAdmin={isAuthorizedAdmin}
                onAddPerson={handleAddPerson}
                onUpdatePerson={handleUpdatePerson}
                onDeletePerson={handleDeletePerson}
                onFilterByPerson={jumpToPerson}
              />
            )}

            {activeView === 'holiday' && (
              <HolidayAdminView
                config={holidayConfig}
                isAuthorizedAdmin={isAuthorizedAdmin}
                onSave={handleSaveHolidayConfig}
                onOpenLogin={() => setLoginOpen(true)}
                onViewPublicSite={() => setAppMode('public')}
              />
            )}

            {activeView === 'access' && (
              <BackupAccessView
                userEmail={authUser?.email || null}
                isAuthorizedAdmin={isAuthorizedAdmin}
                syncStatus={syncStatus}
                admins={admins}
                backupLogs={backupLogs}
                memoryCount={memories.length}
                unbackedCount={unbackedCount}
                busy={syncBusy}
                onOpenLogin={() => setLoginOpen(true)}
                onSignOut={async () => {
                  await signOutUser();
                  showToast('Signed out.');
                }}
                onPushCloud={handlePushCloud}
                onPullCloud={handlePullCloud}
                onSyncPublic={handleSyncPublic}
                onExportJson={handleExportJson}
                onExportCsv={handleExportCsv}
                onImportJson={handleImportJson}
                onAddAdmin={async (email, name) => {
                  await addAuthorizedAdmin(email, name, authUser?.email || PRIMARY_OWNER_EMAIL);
                  recordAudit('Granted admin access', email, 'access');
                  showToast(`Added ${email} as admin.`);
                }}
                onRemoveAdmin={async (email) => {
                  await removeAuthorizedAdmin(email);
                  recordAudit('Revoked admin access', email, 'access');
                  showToast(`Removed ${email}.`);
                }}
              />
            )}
          </main>
        </div>

        <WidgetCustomizerDrawer
          open={customizerOpen}
          onClose={() => setCustomizerOpen(false)}
          widgets={widgets}
          albums={albums}
          onToggleVisibility={(id) => setWidgets((prev) => toggleWidgetVisibility(prev, id))}
          onToggleSize={(id) => setWidgets((prev) => toggleWidgetSize(prev, id))}
          onReorder={(id, dir) => setWidgets((prev) => reorderWidgets(prev, id, dir))}
          onAddCustomWidget={handleAddCustomWidget}
          onRemoveCustomWidget={handleRemoveCustomWidget}
          onResetDefaults={() => {
            setWidgets(DEFAULT_WIDGETS);
            showToast('Reset dashboard widgets to default layout.');
          }}
        />

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          memories={memories}
          isDark={isDark}
          onNavigate={setActiveView}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenCustomizer={() => setCustomizerOpen(true)}
          onOpenUpload={() => setUploadOpen(true)}
          onExportCsv={handleExportCsv}
          onOpenMemory={(m) => setActiveMemoryId(m.id)}
        />

        <LightboxModal
          key={activeMemory?.id || 'closed'}
          memory={activeMemory}
          albums={albums}
          people={people}
          onClose={() => setActiveMemoryId(null)}
          onUpdate={handleUpdateMemory}
          onDelete={handleDeleteMemory}
          onOpenInStudio={isAuthorizedAdmin ? handleOpenInStudio : undefined}
        />

        <UploadModal
          open={uploadOpen}
          albums={albums}
          people={people}
          onClose={() => setUploadOpen(false)}
          onCreated={handleCreateMemory}
        />

        <LoginModal
          open={loginOpen}
          onClose={() => setLoginOpen(false)}
          onSuccess={(msg) => showToast(msg)}
        />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-[60] rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900 animate-modal-in"
          >
            {toast}
          </div>
        )}
      </div>
      )}
    </ErrorBoundary>
  );
}
