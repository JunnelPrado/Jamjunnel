import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAnalytics,
  escapeCsvCell,
  filterAndSortMemories,
  formatDisplayNameFromEmail,
  memoriesToCsv,
  mergeGalleryMemories,
  mergeSyncedAlbums,
  mergeSyncedMemories,
  normalizeMemoryPeopleLinks,
  normalizePeopleArchive,
  normalizeTags,
  parseArchiveImport,
  reorderWidgets,
  resolveAssetKey,
  resolveHydratedMemories,
  scopeAlbumsForViewer,
  scopeGalleryMemories,
  stripLegacySeedMemories,
  toggleWidgetSize,
  toggleWidgetVisibility,
  clampFaceBox,
} from './archive.ts';
import { DEFAULT_WIDGETS, SEED_ALBUMS, SEED_MEMORIES, SEED_PEOPLE } from '../data/seed.ts';
import type { FilterState, Memory } from '../types.ts';

const TEST_MEMORIES: Memory[] = [
  {
    id: 'mem_cliffside_sunset',
    title: 'Golden Hour Above the Cove',
    caption: 'Hand in hand along the coastal footpath.',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-11-18',
    location: 'Batanes Coastal Trail',
    mood: 'Serene',
    albumId: 'album_coastal',
    tags: ['sunset', 'ocean'],
    personIds: ['person_jam'],
    faces: [{ id: 'f1', box: [195, 385, 325, 455], personId: 'person_jam', label: 'Junnel', confidence: 'high' }],
    isFavorite: true,
    durationSec: 0,
    sizeBytes: 3420000,
    width: 1920,
    height: 1080,
    cloudSynced: true,
    checksum: 'a91f4c2e',
    createdAtMs: 1795000000000,
    updatedAtMs: 1795000000000,
  },
  {
    id: 'mem_cafe_morning',
    title: 'Saturday Pour-Over & Croissants',
    caption: 'Quiet corner table by the window.',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-10-29',
    location: 'Salcedo Corner Roasters',
    mood: 'Warm',
    albumId: 'album_everyday',
    tags: ['coffee', 'morning'],
    personIds: ['person_jam'],
    faces: [],
    isFavorite: true,
    durationSec: 0,
    sizeBytes: 2890000,
    width: 1600,
    height: 1200,
    cloudSynced: true,
    checksum: 'b42e817d',
    createdAtMs: 1793250000000,
    updatedAtMs: 1793250000000,
  },
  {
    id: 'mem_beach_escape',
    title: 'Turquoise Low Tide Walk',
    caption: 'Barefoot along the shoreline.',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-09-14',
    location: 'El Nido White Beach',
    mood: 'Joyful',
    albumId: 'album_coastal',
    tags: ['beach', 'summer'],
    personIds: ['person_jam'],
    faces: [],
    isFavorite: true,
    durationSec: 0,
    sizeBytes: 3150000,
    width: 1600,
    height: 1200,
    cloudSynced: true,
    checksum: 'c773a901',
    createdAtMs: 1789350000000,
    updatedAtMs: 1789350000000,
  },
  {
    id: 'mem_mountain_ridge',
    title: 'Sea of Clouds at Sunrise',
    caption: 'Started hiking before dawn.',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-08-03',
    location: 'Mt. Pulag Ridge',
    mood: 'Adventurous',
    albumId: 'album_highlands',
    tags: ['hiking', 'sunrise'],
    personIds: ['person_jam'],
    faces: [],
    isFavorite: false,
    durationSec: 0,
    sizeBytes: 3680000,
    width: 1600,
    height: 1200,
    cloudSynced: false,
    checksum: 'd18f92e4',
    createdAtMs: 1785750000000,
    updatedAtMs: 1785750000000,
  },
  {
    id: 'mem_summer_reel',
    title: '2026 Highlights Motion Reel',
    caption: 'Stitched keepsake clip.',
    mediaType: 'video',
    mimeType: 'video/mp4',
    capturedAt: '2026-12-01',
    location: 'Philippines Highlights',
    mood: 'Nostalgic',
    albumId: 'album_reels',
    tags: ['video', 'reel'],
    personIds: ['person_jam'],
    faces: [],
    isFavorite: true,
    durationSec: 36,
    sizeBytes: 24600000,
    width: 1920,
    height: 1080,
    cloudSynced: false,
    checksum: 'e559b11a',
    createdAtMs: 1796100000000,
    updatedAtMs: 1796100000000,
  },
  {
    id: 'mem_custom_admin_1',
    title: 'Admin Posted Photo',
    caption: 'Uploaded by admin.',
    mediaType: 'photo',
    mimeType: 'image/jpeg',
    capturedAt: '2026-12-27',
    location: 'Home',
    mood: 'Calm',
    albumId: 'album_everyday',
    tags: ['admin'],
    personIds: ['person_jam'],
    faces: [],
    isFavorite: false,
    durationSec: 0,
    sizeBytes: 1880000,
    width: 1200,
    height: 1200,
    cloudSynced: true,
    checksum: 'f90a44b1',
    createdAtMs: 1798350000000,
    updatedAtMs: 1798350000000,
  },
];

const baseFilters: FilterState = {
  search: '',
  mediaType: 'all',
  albumId: 'all',
  personId: 'all',
  tag: 'all',
  sortBy: 'newest',
  healthFilter: 'all',
};

describe('analytics engine', () => {
  it('starts production SEED_MEMORIES empty so only admin posts appear on main page', () => {
    assert.equal(SEED_MEMORIES.length, 0);
  });

  it('computes accurate totals, storage, coverage, and health checks', () => {
    const stats = computeAnalytics(TEST_MEMORIES, SEED_ALBUMS, SEED_PEOPLE, 'all');
    assert.equal(stats.totalMemories, 6);
    assert.equal(stats.totalPhotos, 5);
    assert.equal(stats.totalVideos, 1);
    assert.equal(stats.totalFavorites, 4);
    assert.equal(stats.syncedCount, 4);
    assert.equal(stats.cloudCoveragePct, 67);
    assert.equal(stats.faceRecognitionPct, 100);
    assert.equal(stats.healthIssues.find((i) => i.key === 'unbacked')?.count, 2);
    assert.ok(stats.monthlySeries.length >= 4);
  });

  it('scopes analytics cleanly when time range is set to 3m', () => {
    const allStats = computeAnalytics(TEST_MEMORIES, SEED_ALBUMS, SEED_PEOPLE, 'all');
    const recentStats = computeAnalytics(TEST_MEMORIES, SEED_ALBUMS, SEED_PEOPLE, '3m');
    assert.ok(recentStats.totalMemories <= allStats.totalMemories);
    assert.ok(recentStats.monthlySeries.length <= 3);
  });
});

describe('filter and sort memories', () => {
  it('filters by unbacked health issue and sorts by size', () => {
    const result = filterAndSortMemories(TEST_MEMORIES, {
      ...baseFilters,
      healthFilter: 'unbacked',
      sortBy: 'size',
    });
    assert.equal(result.length, 2);
    assert.equal(result[0].id, 'mem_summer_reel');
    assert.equal(result[1].id, 'mem_mountain_ridge');
  });

  it('matches search query across tags, locations, and titles', () => {
    const result = filterAndSortMemories(TEST_MEMORIES, {
      ...baseFilters,
      search: 'batanes',
    });
    assert.equal(result.length, 1);
    assert.equal(result[0].id, 'mem_cliffside_sunset');
  });
});

describe('custom widget layout reducers', () => {
  it('reorders widgets up and down deterministically', () => {
    const first = DEFAULT_WIDGETS[0].id;
    const second = DEFAULT_WIDGETS[1].id;
    const moved = reorderWidgets(DEFAULT_WIDGETS, second, 'up');
    assert.equal(moved[0].id, second);
    assert.equal(moved[1].id, first);
    assert.equal(moved[0].order, 0);
    assert.equal(moved[1].order, 1);
  });

  it('toggles visibility and size without mutating original array', () => {
    const targetId = DEFAULT_WIDGETS[0].id;
    const toggled = toggleWidgetVisibility(DEFAULT_WIDGETS, targetId);
    assert.equal(toggled[0].visible, false);
    assert.equal(DEFAULT_WIDGETS[0].visible, true);
    const resized = toggleWidgetSize(DEFAULT_WIDGETS, targetId);
    assert.equal(resized[0].size, 'compact');
  });
});

describe('utilities and import/export', () => {
  it('strips legacy pre-seeded demo memory IDs while keeping admin posts', () => {
    const cleaned = stripLegacySeedMemories(TEST_MEMORIES);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].id, 'mem_custom_admin_1');
  });

  it('normalizes tags and clamps face bounding boxes', () => {
    assert.deepEqual(normalizeTags([' #Sunset ', 'sunset', 'Ocean View']), ['sunset', 'ocean view']);
    assert.deepEqual(clampFaceBox([-5, 200, 1200, 150]), [0, 200, 1000, 210]);
  });

  it('escapes CSV values and generates complete CSV report', () => {
    assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
    const csv = memoriesToCsv(TEST_MEMORIES, SEED_ALBUMS);
    const lines = csv.trim().split('\n');
    assert.equal(lines.length, TEST_MEMORIES.length + 1);
    assert.ok(lines[0].includes('Cloud Synced'));
  });

  it('parses valid archive JSON and rejects invalid payloads', () => {
    const parsed = parseArchiveImport(
      JSON.stringify({ memories: TEST_MEMORIES, albums: SEED_ALBUMS, people: SEED_PEOPLE })
    );
    assert.equal(parsed.memories.length, 6);
    assert.throws(() => parseArchiveImport('{not valid'));
    assert.throws(() => parseArchiveImport(JSON.stringify({ foo: 'bar' })));
  });

  it('resolves legacy asset paths and blocks raw idb schemes', () => {
    assert.equal(
      resolveAssetKey('./hero_couple_sunset_1798256953155.jpg'),
      '/assets/aistudio/hero_couple_sunset_1798256953155_b7a599a7.jpg'
    );
    assert.equal(resolveAssetKey('idb:mem_custom_123'), '');
    assert.equal(
      resolveAssetKey('idb:mem_cafe_morning', 'mem_cafe_morning'),
      '/assets/aistudio/memory_cafe_morning_1798256954756_b0aeba08.jpg'
    );
  });

  it('removes legacy Junnel profile and renames Jam / Jam & Junnel to Jamaica & Junnel', () => {
    assert.equal(SEED_PEOPLE.length, 1);
    assert.equal(SEED_PEOPLE[0].name, 'Jamaica & Junnel');

    const migrated = normalizePeopleArchive([
      {
        id: 'person_jam',
        name: 'Jam',
        relationship: 'Archive Owner',
        notes: 'Warm smile, shoulder-length dark brown hair.',
        createdAtMs: 1,
        updatedAtMs: 1,
      },
      {
        id: 'person_junnel',
        name: 'Junnel',
        relationship: 'Archive Owner',
        notes: 'Short hair.',
        createdAtMs: 1,
        updatedAtMs: 1,
      },
    ]);
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].id, 'person_jam');
    assert.equal(migrated[0].name, 'Jamaica & Junnel');

    const migratedPreviousBrand = normalizePeopleArchive([
      {
        id: 'person_jam',
        name: 'Jam & Junnel',
        relationship: 'Archive Owners',
        notes: 'Shared profile portrait for Jam & Junnel across the memories archive.',
        createdAtMs: 1,
        updatedAtMs: 1,
      },
    ]);
    assert.equal(migratedPreviousBrand[0].name, 'Jamaica & Junnel');
    assert.equal(
      migratedPreviousBrand[0].notes,
      'Shared profile portrait for Jamaica & Junnel across the memories archive.'
    );

    const customRenamed = normalizePeopleArchive([
      {
        id: 'person_jam',
        name: 'J & J Forever',
        relationship: 'Owners',
        notes: 'Custom bio',
        createdAtMs: 1,
        updatedAtMs: 2,
      },
    ]);
    assert.equal(customRenamed[0].name, 'J & J Forever');
  });

  it('remaps legacy person_junnel memory links to person_jam without duplicates', () => {
    const migrated = normalizeMemoryPeopleLinks([
      {
        ...TEST_MEMORIES[0],
        personIds: ['person_jam', 'person_junnel'],
        faces: [
          {
            id: 'f1',
            box: [10, 10, 100, 100],
            personId: 'person_junnel',
            label: 'Junnel',
            confidence: 'high',
          },
        ],
      },
    ]);
    assert.deepEqual(migrated[0].personIds, ['person_jam']);
    assert.equal(migrated[0].faces[0].personId, 'person_jam');
  });

  it('merges signed-in non-admin posts into their own Gallery without touching or shadowing public admin posts', () => {
    const publicOnly = mergeGalleryMemories([TEST_MEMORIES[5]], []);
    assert.equal(publicOnly.length, 1);
    assert.equal(publicOnly[0].isPrivateOwned, false);

    const privatePost: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_nonadmin_only_1',
      title: 'Non-admin Gallery Photo',
      capturedAt: '2026-12-28',
      createdAtMs: 1798400000000,
    };
    const collidingPrivate: Memory = {
      ...TEST_MEMORIES[5],
      title: 'Attempted Override',
    };

    const merged = mergeGalleryMemories([TEST_MEMORIES[5]], [privatePost, collidingPrivate]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].memory.id, 'mem_nonadmin_only_1');
    assert.equal(merged[0].isPrivateOwned, true);
    assert.equal(merged[1].memory.id, 'mem_custom_admin_1');
    assert.equal(merged[1].isPrivateOwned, false);
    assert.equal(merged[1].memory.title, 'Admin Posted Photo');
  });

  it('derives clean non-admin profile display names from auth displayName or Gmail address', () => {
    assert.equal(formatDisplayNameFromEmail('jane.doe@gmail.com', 'Jane Doe'), 'Jane Doe');
    assert.equal(formatDisplayNameFromEmail('jane.doe_99@gmail.com', ''), 'Jane Doe 99');
    assert.equal(formatDisplayNameFromEmail('alex-reyes@gmail.com'), 'Alex Reyes');
    assert.equal(formatDisplayNameFromEmail(''), 'Member');
  });

  it('strictly isolates admin posts and albums to the main public webpage only', () => {
    const adminPost = TEST_MEMORIES[5];
    const nonAdminPost: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_nonadmin_private_1',
      title: 'Private Non-Admin Photo',
      albumId: null,
      capturedAt: '2026-12-28',
      createdAtMs: 1798400000000,
    };

    const publicViewItems = scopeGalleryMemories([adminPost], [nonAdminPost], false);
    assert.equal(publicViewItems.length, 1);
    assert.equal(publicViewItems[0].memory.id, adminPost.id);
    assert.equal(publicViewItems[0].isPrivateOwned, false);

    const nonAdminItems = scopeGalleryMemories([adminPost], [nonAdminPost], true);
    assert.equal(nonAdminItems.length, 1);
    assert.equal(nonAdminItems[0].memory.id, nonAdminPost.id);
    assert.equal(nonAdminItems[0].isPrivateOwned, true);

    assert.equal(scopeAlbumsForViewer(SEED_ALBUMS, [nonAdminPost], false).length, SEED_ALBUMS.length);
    assert.equal(scopeAlbumsForViewer(SEED_ALBUMS, [nonAdminPost], true).length, 0);
  });

  it('keeps posted memories when an empty snapshot comes from local cache during site updates', () => {
    const adminPost: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_live_1',
      title: 'Posted Anniversary Photo',
      cloudSynced: true,
    };
    const mergedFromEmptyCache = mergeSyncedMemories([adminPost], [], { fromCache: true });
    assert.equal(mergedFromEmptyCache.length, 1);
    assert.equal(mergedFromEmptyCache[0].id, 'mem_live_1');

    // Empty authoritative server snapshot still keeps unsynced local uploads
    const pendingUpload: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_pending_2',
      title: 'Pending Offline Photo',
      cloudSynced: false,
    };
    const mergedFromServer = mergeSyncedMemories([adminPost, pendingUpload], [], {
      fromCache: false,
    });
    assert.equal(mergedFromServer.length, 1);
    assert.equal(mergedFromServer[0].id, 'mem_pending_2');
  });

  it('recovers posted memories from backup storage and respects deleted tombstones', () => {
    const kept: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_kept_1',
      title: 'Saved Photo',
      cloudSynced: true,
      hasCloudThumb: true,
      updatedAtMs: 200,
    };
    const deleted: Memory = {
      ...TEST_MEMORIES[5],
      id: 'mem_deleted_1',
      title: 'Removed Photo',
      cloudSynced: true,
    };
    const hydrated = resolveHydratedMemories([], [kept, deleted], ['mem_deleted_1']);
    assert.equal(hydrated.length, 1);
    assert.equal(hydrated[0].id, 'mem_kept_1');
    assert.equal(hydrated[0].hasCloudThumb, true);

    const albumsMerged = mergeSyncedAlbums(
      [{ ...SEED_ALBUMS[0], id: 'album_custom', title: 'Custom Trip', updatedAtMs: 20 }],
      [],
      { fromCache: true }
    );
    assert.equal(albumsMerged.length, 1);
    assert.equal(albumsMerged[0].id, 'album_custom');
  });
});


