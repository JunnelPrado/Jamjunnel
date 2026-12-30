import type {
  Album,
  AnalyticsSnapshot,
  FilterState,
  HealthIssue,
  Memory,
  MonthlyMetric,
  Person,
  TimeRangeKey,
  WidgetConfig,
} from '../types';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

const LEGACY_ASSET_MAP: Array<[string, string]> = [
  ['hero_couple_sunset', '/assets/aistudio/hero_couple_sunset_1798256953155_b7a599a7.jpg'],
  ['memory_cafe_morning', '/assets/aistudio/memory_cafe_morning_1798256954756_b0aeba08.jpg'],
  ['memory_beach_trip', '/assets/aistudio/memory_beach_trip_1798256954454_a7999c19.jpg'],
  ['memory_mountain_hike', '/assets/aistudio/memory_mountain_hike_1798256954937_2c5084fd.jpg'],
  ['avatar_jam', '/assets/aistudio/avatar_jam_1798256954445_abfc594a.jpg'],
  ['avatar_junnel', '/assets/aistudio/avatar_junnel_1798256955800_f0548969.jpg'],
];

const SEED_MEDIA_FALLBACK: Record<string, string> = {
  mem_cliffside_sunset: '/assets/aistudio/hero_couple_sunset_1798256953155_b7a599a7.jpg',
  mem_cafe_morning: '/assets/aistudio/memory_cafe_morning_1798256954756_b0aeba08.jpg',
  mem_beach_escape: '/assets/aistudio/memory_beach_trip_1798256954454_a7999c19.jpg',
  mem_mountain_ridge: '/assets/aistudio/memory_mountain_hike_1798256954937_2c5084fd.jpg',
  mem_summer_reel: '/assets/aistudio/memory_mountain_hike_1798256954937_2c5084fd.jpg',
  mem_jam_portrait: '/assets/aistudio/avatar_jam_1798256954445_abfc594a.jpg',
  mem_junnel_portrait: '/assets/aistudio/avatar_junnel_1798256955800_f0548969.jpg',
  person_jam: '/assets/aistudio/avatar_jam_1798256954445_abfc594a.jpg',
  person_junnel: '/assets/aistudio/avatar_junnel_1798256955800_f0548969.jpg',
};

export const LEGACY_SEED_MEMORY_IDS = new Set<string>([
  'mem_cliffside_sunset',
  'mem_cafe_morning',
  'mem_beach_escape',
  'mem_mountain_ridge',
  'mem_summer_reel',
  'mem_jam_portrait',
  'mem_junnel_portrait',
]);

export function stripLegacySeedMemories(memories: Memory[]): Memory[] {
  return memories.filter((m) => m && typeof m.id === 'string' && !LEGACY_SEED_MEMORY_IDS.has(m.id));
}

export function resolveAssetKey(raw?: string | null, fallbackId?: string): string {
  if (raw && typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
      return trimmed;
    }
    if (trimmed.startsWith('idb:')) {
      return fallbackId ? SEED_MEDIA_FALLBACK[fallbackId] || '' : '';
    }
    for (const [needle, target] of LEGACY_ASSET_MAP) {
      if (trimmed.includes(needle)) return target;
    }
    if (trimmed.startsWith('/assets/aistudio/')) {
      return trimmed;
    }
  }
  return fallbackId ? SEED_MEDIA_FALLBACK[fallbackId] || '' : '';
}

export function normalizePeopleArchive(people: Person[]): Person[] {
  const withoutJunnel = people.filter(
    (p) => p.id !== 'person_junnel' && p.name.trim().toLowerCase() !== 'junnel'
  );
  const hasJam = withoutJunnel.some((p) => p.id === 'person_jam');
  const normalized = withoutJunnel.map((p) => {
    const lowerName = p.name.trim().toLowerCase();
    if (p.id === 'person_jam' && (lowerName === 'jam' || lowerName === 'jam & junnel')) {
      return {
        ...p,
        name: 'Jamaica & Junnel',
        relationship: p.relationship === 'Archive Owner' ? 'Archive Owners' : p.relationship,
        notes:
          p.notes.includes('shoulder-length dark brown hair') ||
          p.notes.includes('Jam & Junnel')
            ? 'Shared profile portrait for Jamaica & Junnel across the memories archive.'
            : p.notes,
      };
    }
    return p;
  });
  if (!hasJam && normalized.length === 0) {
    return [
      {
        id: 'person_jam',
        name: 'Jamaica & Junnel',
        relationship: 'Archive Owners',
        notes: 'Shared profile portrait for Jamaica & Junnel across the memories archive.',
        avatarAssetKey: SEED_MEDIA_FALLBACK.person_jam,
        createdAtMs: 1735084800000,
        updatedAtMs: 1735084800000,
      },
    ];
  }
  return normalized;
}

export function normalizeMemoryPeopleLinks(memories: Memory[]): Memory[] {
  return memories.map((m) => {
    const hasLegacyPerson =
      m.personIds.includes('person_junnel') ||
      m.faces.some((f) => f.personId === 'person_junnel');
    if (!hasLegacyPerson) return m;
    const mappedIds = Array.from(
      new Set(m.personIds.map((pid) => (pid === 'person_junnel' ? 'person_jam' : pid)))
    );
    const mappedFaces = m.faces.map((f) =>
      f.personId === 'person_junnel' ? { ...f, personId: 'person_jam' } : f
    );
    return {
      ...m,
      personIds: mappedIds,
      faces: mappedFaces,
    };
  });
}

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 32);
}

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const clean = normalizeTag(tag);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export function clampFaceBox(
  box: number[]
): [number, number, number, number] {
  const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(Number.isFinite(n) ? n : 0)));
  const ymin = clamp(box[0] ?? 0);
  const xmin = clamp(box[1] ?? 0);
  const ymax = Math.max(ymin + 10, clamp(box[2] ?? 100));
  const xmax = Math.max(xmin + 10, clamp(box[3] ?? 100));
  return [Math.min(990, ymin), Math.min(990, xmin), Math.min(1000, ymax), Math.min(1000, xmax)];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const s = Math.round(seconds);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr) return 'Undated';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.round((Date.now() - timestampMs) / 1000);
  if (diffSec < 60 && diffSec >= -60) return 'Just now';
  if (diffSec < 0) return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function simpleChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function filterAndSortMemories(
  memories: Memory[],
  filters: FilterState
): Memory[] {
  const q = filters.search.trim().toLowerCase();
  const filtered = memories.filter((m) => {
    if (filters.mediaType === 'photo' && m.mediaType !== 'photo') return false;
    if (filters.mediaType === 'video' && m.mediaType !== 'video') return false;
    if (filters.mediaType === 'favorites' && !m.isFavorite) return false;
    if (filters.albumId !== 'all') {
      if (filters.albumId === '__none__' && m.albumId !== null) return false;
      if (filters.albumId !== '__none__' && m.albumId !== filters.albumId) return false;
    }
    if (filters.personId !== 'all' && !m.personIds.includes(filters.personId)) {
      return false;
    }
    if (filters.tag !== 'all') {
      const target = filters.tag.toLowerCase();
      const hasTag =
        m.tags.some((t) => t.toLowerCase() === target) ||
        (m.aiTags || []).some((t) => t.toLowerCase() === target);
      if (!hasTag) return false;
    }
    if (filters.healthFilter === 'unbacked' && m.cloudSynced) return false;
    if (filters.healthFilter === 'missing_caption' && m.caption.trim().length > 0) return false;
    if (filters.healthFilter === 'untagged' && m.tags.length > 0) return false;
    if (
      filters.healthFilter === 'unrecognized_face' &&
      !m.faces.some((f) => !f.personId)
    ) {
      return false;
    }
    if (filters.healthFilter === 'unassigned_album' && m.albumId !== null) return false;

    if (q) {
      const haystack = [
        m.title,
        m.caption,
        m.location,
        m.mood,
        m.cameraLabel || '',
        ...m.tags,
        ...(m.aiTags || []),
        ...m.faces.map((f) => f.label),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sortBy) {
      case 'oldest':
        return a.capturedAt.localeCompare(b.capturedAt) || a.createdAtMs - b.createdAtMs;
      case 'title':
        return a.title.localeCompare(b.title);
      case 'size':
        return b.sizeBytes - a.sizeBytes;
      case 'newest':
      default:
        return b.capturedAt.localeCompare(a.capturedAt) || b.createdAtMs - a.createdAtMs;
    }
  });
  return sorted;
}

export function getMonthKey(dateStr: string): string {
  const m = dateStr.match(/^(\d{4}-\d{2})/);
  return m ? m[1] : 'unknown';
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'unknown') return 'Other';
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

export function computeAnalytics(
  memories: Memory[],
  albums: Album[],
  people: Person[],
  range: TimeRangeKey = 'all'
): AnalyticsSnapshot {
  // Sort unique months to anchor relative time windows deterministically on archive data
  const allMonthKeys = Array.from(
    new Set(memories.map((m) => getMonthKey(m.capturedAt)).filter((k) => k !== 'unknown'))
  ).sort();

  const cutoffMonths =
    range === '3m'
      ? new Set(allMonthKeys.slice(-3))
      : range === '6m'
      ? new Set(allMonthKeys.slice(-6))
      : null;

  const scoped = cutoffMonths
    ? memories.filter((m) => cutoffMonths.has(getMonthKey(m.capturedAt)))
    : memories;

  const totalMemories = scoped.length;
  const totalPhotos = scoped.filter((m) => m.mediaType === 'photo').length;
  const totalVideos = scoped.filter((m) => m.mediaType === 'video').length;
  const totalFavorites = scoped.filter((m) => m.isFavorite).length;
  const favoritesPct = totalMemories > 0 ? Math.round((totalFavorites / totalMemories) * 100) : 0;
  const totalBytes = scoped.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
  const avgSizeMb =
    totalMemories > 0 ? Number((totalBytes / (1024 * 1024) / totalMemories).toFixed(2)) : 0;
  const totalVideoSeconds = scoped.reduce((sum, m) => sum + (m.durationSec || 0), 0);
  const syncedCount = scoped.filter((m) => m.cloudSynced).length;
  const cloudCoveragePct =
    totalMemories > 0 ? Math.round((syncedCount / totalMemories) * 100) : 100;

  let totalFaces = 0;
  let identifiedFaces = 0;
  let unrecognizedFaceItems = 0;
  const tagCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const monthlyMap = new Map<string, MonthlyMetric>();

  for (const m of scoped) {
    totalFaces += m.faces.length;
    identifiedFaces += m.faces.filter((f) => Boolean(f.personId)).length;
    if (m.faces.some((f) => !f.personId)) unrecognizedFaceItems += 1;

    const seenTags = new Set<string>();
    for (const raw of m.tags) {
      const t = normalizeTag(raw);
      if (t && !seenTags.has(t)) {
        seenTags.add(t);
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }

    const mood = m.mood?.trim() || 'Unspecified';
    moodCounts.set(mood, (moodCounts.get(mood) || 0) + 1);

    const mk = getMonthKey(m.capturedAt);
    const existing = monthlyMap.get(mk) || {
      month: mk,
      label: formatMonthLabel(mk),
      photos: 0,
      videos: 0,
      total: 0,
      sizeMb: 0,
    };
    if (m.mediaType === 'video') existing.videos += 1;
    else existing.photos += 1;
    existing.total += 1;
    existing.sizeMb = Number((existing.sizeMb + m.sizeBytes / (1024 * 1024)).toFixed(2));
    monthlyMap.set(mk, existing);
  }

  const faceRecognitionPct =
    totalFaces > 0 ? Math.round((identifiedFaces / totalFaces) * 100) : 100;
  const totalTagLinks = scoped.reduce((sum, m) => sum + m.tags.length, 0);
  const avgTagsPerMemory =
    totalMemories > 0 ? Number((totalTagLinks / totalMemories).toFixed(1)) : 0;

  const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const albumDistribution = albums.map((album) => {
    const items = scoped.filter((m) => m.albumId === album.id);
    const bytes = items.reduce((s, m) => s + m.sizeBytes, 0);
    return {
      id: album.id,
      title: album.title,
      count: items.length,
      sizeMb: Number((bytes / (1024 * 1024)).toFixed(1)),
      category: album.category,
    };
  });

  const mediaMix = [
    { name: 'Photos', value: totalPhotos, color: '#1E40AF' },
    { name: 'Videos & Reels', value: totalVideos, color: '#0F766E' },
  ];

  const topTags = Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, 10);

  const peopleStats = people
    .map((p) => ({
      id: p.id,
      name: p.name,
      relationship: p.relationship,
      avatarAssetKey: p.avatarAssetKey,
      hasCloudAvatar: p.hasCloudAvatar,
      updatedAtMs: p.updatedAtMs,
      appearances: scoped.filter((m) => m.personIds.includes(p.id)).length,
    }))
    .sort((a, b) => b.appearances - a.appearances || a.name.localeCompare(b.name));

  const moodDistribution = Array.from(moodCounts.entries())
    .map(([mood, count]) => ({ mood, count }))
    .sort((a, b) => b.count - a.count);

  const unbackedCount = scoped.filter((m) => !m.cloudSynced).length;
  const missingCaptionCount = scoped.filter((m) => !m.caption.trim()).length;
  const untaggedCount = scoped.filter((m) => m.tags.length === 0).length;
  const unassignedAlbumCount = scoped.filter((m) => !m.albumId).length;

  const healthIssues: HealthIssue[] = [
    {
      key: 'unbacked',
      label: 'Pending Cloud Backup',
      description: 'Items stored locally that have not synced to cloud backup yet.',
      count: unbackedCount,
      severity: unbackedCount === 0 ? 'ok' : unbackedCount > 3 ? 'alert' : 'warning',
    },
    {
      key: 'missing_caption',
      label: 'Missing Captions',
      description: 'Memories without an editorial story or context caption.',
      count: missingCaptionCount,
      severity: missingCaptionCount === 0 ? 'ok' : 'warning',
    },
    {
      key: 'untagged',
      label: 'Untagged Items',
      description: 'Items missing searchable tags for archive discovery.',
      count: untaggedCount,
      severity: untaggedCount === 0 ? 'ok' : 'warning',
    },
    {
      key: 'unrecognized_face',
      label: 'Unidentified Faces',
      description: 'Detected face boxes waiting to be linked to a person profile.',
      count: unrecognizedFaceItems,
      severity: unrecognizedFaceItems === 0 ? 'ok' : 'alert',
    },
    {
      key: 'unassigned_album',
      label: 'Unassigned Album',
      description: 'Memories not yet organized into any album chapter.',
      count: unassignedAlbumCount,
      severity: unassignedAlbumCount === 0 ? 'ok' : 'warning',
    },
  ];

  const totalChecks = Math.max(1, totalMemories * 4);
  const penalties = unbackedCount + missingCaptionCount + untaggedCount + unassignedAlbumCount;
  const healthScorePct = Math.max(0, Math.min(100, Math.round(((totalChecks - penalties) / totalChecks) * 100)));

  return {
    totalMemories,
    totalPhotos,
    totalVideos,
    totalFavorites,
    favoritesPct,
    totalBytes,
    avgSizeMb,
    totalVideoSeconds,
    syncedCount,
    cloudCoveragePct,
    totalFaces,
    identifiedFaces,
    faceRecognitionPct,
    uniqueTags: tagCounts.size,
    avgTagsPerMemory,
    monthlySeries,
    albumDistribution,
    mediaMix,
    topTags,
    peopleStats,
    moodDistribution,
    healthIssues,
    healthScorePct,
  };
}

export function reorderWidgets(
  widgets: WidgetConfig[],
  id: string,
  direction: 'up' | 'down'
): WidgetConfig[] {
  const ordered = [...widgets].sort((a, b) => a.order - b.order);
  const idx = ordered.findIndex((w) => w.id === id);
  if (idx === -1) return ordered;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= ordered.length) return ordered;
  const next = [...ordered];
  const temp = next[idx];
  next[idx] = next[swapIdx];
  next[swapIdx] = temp;
  return next.map((w, i) => ({ ...w, order: i }));
}

export function toggleWidgetVisibility(
  widgets: WidgetConfig[],
  id: string
): WidgetConfig[] {
  return widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
}

export function toggleWidgetSize(
  widgets: WidgetConfig[],
  id: string
): WidgetConfig[] {
  return widgets.map((w) =>
    w.id === id ? { ...w, size: w.size === 'wide' ? 'compact' : 'wide' } : w
  );
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function memoriesToCsv(memories: Memory[], albums: Album[]): string {
  const albumMap = new Map(albums.map((a) => [a.id, a.title]));
  const header = [
    'ID',
    'Title',
    'Type',
    'Captured Date',
    'Location',
    'Mood',
    'Album',
    'Favorite',
    'Cloud Synced',
    'Size (Bytes)',
    'Duration (s)',
    'Tags',
    'Faces Count',
    'Checksum',
  ].join(',');

  const rows = memories.map((m) =>
    [
      m.id,
      m.title,
      m.mediaType,
      m.capturedAt,
      m.location,
      m.mood,
      m.albumId ? albumMap.get(m.albumId) || m.albumId : 'Unassigned',
      m.isFavorite ? 'Yes' : 'No',
      m.cloudSynced ? 'Yes' : 'No',
      m.sizeBytes,
      m.durationSec,
      m.tags.join('; '),
      m.faces.length,
      m.checksum,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return [header, ...rows].join('\n');
}

export interface ArchiveExportPayload {
  version: number;
  exportedAt: string;
  memories: Memory[];
  albums: Album[];
  people: Person[];
}

export function buildArchiveExport(
  memories: Memory[],
  albums: Album[],
  people: Person[]
): ArchiveExportPayload {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    memories,
    albums,
    people,
  };
}

export function parseArchiveImport(rawJson: string): {
  memories: Memory[];
  albums: Album[];
  people: Person[];
} {
  let parsed: any;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Archive backup format is invalid.');
  }
  const memories = Array.isArray(parsed.memories) ? parsed.memories : null;
  const albums = Array.isArray(parsed.albums) ? parsed.albums : null;
  const people = Array.isArray(parsed.people) ? parsed.people : null;
  if (!memories || !albums || !people) {
    throw new Error('Backup JSON must include memories, albums, and people arrays.');
  }
  return {
    memories: memories.filter((m: any) => m && typeof m.id === 'string' && typeof m.title === 'string'),
    albums: albums.filter((a: any) => a && typeof a.id === 'string' && typeof a.title === 'string'),
    people: people.filter((p: any) => p && typeof p.id === 'string' && typeof p.name === 'string'),
  };
}

export interface GalleryMemoryItem {
  memory: Memory;
  isPrivateOwned: boolean;
}

export function mergeGalleryMemories(
  publicMemories: Memory[],
  privateMemories: Memory[] = []
): GalleryMemoryItem[] {
  const seenPublicIds = new Set<string>();
  const items: GalleryMemoryItem[] = [];

  for (const m of publicMemories) {
    if (!seenPublicIds.has(m.id)) {
      seenPublicIds.add(m.id);
      items.push({ memory: m, isPrivateOwned: false });
    }
  }

  for (const m of privateMemories) {
    // Prevent a private memory from colliding with or masking a public admin post
    if (!seenPublicIds.has(m.id)) {
      items.push({ memory: m, isPrivateOwned: true });
    }
  }

  return items.sort(
    (a, b) =>
      (b.memory.capturedAt || '').localeCompare(a.memory.capturedAt || '') ||
      b.memory.createdAtMs - a.memory.createdAtMs
  );
}

/**
 * Strictly isolates gallery items by viewer role:
 * - Main public webpage (signed out / admin preview): only admin-published public memories.
 * - Non-admin Gmail accounts: only that account's own private memories (never admin posts).
 */
export function scopeGalleryMemories(
  publicMemories: Memory[],
  privateMemories: Memory[],
  isNonAdminSignedIn: boolean
): GalleryMemoryItem[] {
  const source = isNonAdminSignedIn ? privateMemories : publicMemories;
  const seen = new Set<string>();
  const items: GalleryMemoryItem[] = [];
  for (const m of source) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      items.push({ memory: m, isPrivateOwned: isNonAdminSignedIn });
    }
  }
  return items.sort(
    (a, b) =>
      (b.memory.capturedAt || '').localeCompare(a.memory.capturedAt || '') ||
      b.memory.createdAtMs - a.memory.createdAtMs
  );
}

/**
 * Strictly isolates albums by viewer role so non-admin accounts never see admin albums or covers.
 */
export function scopeAlbumsForViewer(
  publicAlbums: Album[],
  privateMemories: Memory[],
  isNonAdminSignedIn: boolean
): Album[] {
  if (!isNonAdminSignedIn) return publicAlbums;
  const ownAlbumIds = new Set(
    privateMemories.map((m) => m.albumId).filter((id): id is string => Boolean(id))
  );
  if (ownAlbumIds.size === 0) return [];
  return publicAlbums.filter((a) => ownAlbumIds.has(a.id));
}

export function formatDisplayNameFromEmail(
  email: string | null | undefined,
  authDisplayName?: string | null
): string {
  const cleanDisplay = (authDisplayName || '').trim();
  if (cleanDisplay) {
    return cleanDisplay.slice(0, 120);
  }
  const cleanEmail = (email || '').trim();
  const localPart = cleanEmail.includes('@') ? cleanEmail.split('@')[0] : cleanEmail;
  const words = localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'Member';
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')
    .slice(0, 120);
}

export interface SyncMergeOptions {
  fromCache?: boolean;
  deletedIds?: Iterable<string>;
}

function sortMemoriesNewestFirst(items: Memory[]): Memory[] {
  return [...items].sort(
    (a, b) =>
      (b.capturedAt || '').localeCompare(a.capturedAt || '') ||
      (b.createdAtMs || 0) - (a.createdAtMs || 0)
  );
}

function mergeMemoryRecord(local: Memory, remote: Memory): Memory {
  const localUpdated = Number.isFinite(local.updatedAtMs) ? local.updatedAtMs : 0;
  const remoteUpdated = Number.isFinite(remote.updatedAtMs) ? remote.updatedAtMs : 0;
  const preferLocal = !remote.cloudSynced || localUpdated > remoteUpdated;
  const base = preferLocal ? local : remote;
  const fallback = preferLocal ? remote : local;
  const assetKey =
    base.assetKey && base.assetKey.trim() ? base.assetKey : fallback.assetKey;
  return {
    ...fallback,
    ...base,
    assetKey: assetKey || `cloud:${base.id}`,
    hasCloudThumb: Boolean(local.hasCloudThumb || remote.hasCloudThumb),
    hasCloudVideoChunks: Boolean(local.hasCloudVideoChunks || remote.hasCloudVideoChunks),
    cloudVideoChunkCount: Math.max(
      Number(local.cloudVideoChunkCount || 0),
      Number(remote.cloudVideoChunkCount || 0)
    ),
    cloudSynced: Boolean(remote.cloudSynced || local.cloudSynced),
  };
}

/**
 * Safely merges incoming cloud memories with locally stored memories across site updates:
 * - Never wipes existing posted memories when an empty snapshot comes from local cache.
 * - Preserves locally pending (cloudSynced === false) memories until synced to cloud.
 * - Respects explicit tombstones (deletedIds) so deleted memories do not resurrect.
 */
export function mergeSyncedMemories(
  localMemories: Memory[],
  remoteMemories: Memory[],
  options: SyncMergeOptions = {}
): Memory[] {
  const deleted = new Set(options.deletedIds || []);
  const cleanLocal = stripLegacySeedMemories(
    normalizeMemoryPeopleLinks(localMemories)
  ).filter((m) => !deleted.has(m.id));
  const cleanRemote = stripLegacySeedMemories(
    normalizeMemoryPeopleLinks(remoteMemories)
  ).filter((m) => !deleted.has(m.id));

  if (cleanRemote.length === 0 && options.fromCache && cleanLocal.length > 0) {
    return sortMemoriesNewestFirst(cleanLocal);
  }

  const byId = new Map<string, Memory>();
  for (const r of cleanRemote) {
    byId.set(r.id, r);
  }
  for (const l of cleanLocal) {
    const existing = byId.get(l.id);
    if (existing) {
      byId.set(l.id, mergeMemoryRecord(l, existing));
    } else if (!l.cloudSynced) {
      // Keep unsynced local uploads safe across refreshes and remote snapshots
      byId.set(l.id, l);
    }
  }

  return sortMemoriesNewestFirst(Array.from(byId.values()));
}

/**
 * Safely hydrates cached memories from primary + backup stores without losing records
 * when a browser or site update clears or resets one storage key.
 */
export function resolveHydratedMemories(
  primary: Memory[],
  backup: Memory[],
  deletedIds: Iterable<string> = []
): Memory[] {
  const deleted = new Set(deletedIds);
  const byId = new Map<string, Memory>();
  for (const source of [backup, primary]) {
    const clean = stripLegacySeedMemories(normalizeMemoryPeopleLinks(source));
    for (const m of clean) {
      if (deleted.has(m.id)) continue;
      const existing = byId.get(m.id);
      byId.set(m.id, existing ? mergeMemoryRecord(existing, m) : m);
    }
  }
  return sortMemoriesNewestFirst(Array.from(byId.values()));
}

/**
 * Safely merges albums across cloud updates without wiping local albums on empty cache snapshots.
 */
export function mergeSyncedAlbums(
  localAlbums: Album[],
  remoteAlbums: Album[],
  options: SyncMergeOptions = {}
): Album[] {
  const deleted = new Set(options.deletedIds || []);
  const cleanLocal = localAlbums.filter((a) => a && typeof a.id === 'string' && !deleted.has(a.id));
  const cleanRemote = remoteAlbums.filter((a) => a && typeof a.id === 'string' && !deleted.has(a.id));

  if (cleanRemote.length === 0 && cleanLocal.length > 0) {
    return cleanLocal;
  }

  const byId = new Map<string, Album>();
  for (const r of cleanRemote) {
    byId.set(r.id, r);
  }
  for (const l of cleanLocal) {
    const existing = byId.get(l.id);
    if (!existing) {
      byId.set(l.id, l);
    } else if ((l.updatedAtMs || 0) > (existing.updatedAtMs || 0)) {
      byId.set(l.id, l);
    }
  }
  return Array.from(byId.values());
}

