import type { Album, AuditEntry, Memory, Person, WidgetConfig } from '../types';

export const ASSETS = {
  heroSunset: '/assets/aistudio/hero_couple_sunset_1798256953155_b7a599a7.jpg',
  cafeMorning: '/assets/aistudio/memory_cafe_morning_1798256954756_b0aeba08.jpg',
  beachTrip: '/assets/aistudio/memory_beach_trip_1798256954454_a7999c19.jpg',
  mountainHike: '/assets/aistudio/memory_mountain_hike_1798256954937_2c5084fd.jpg',
  avatarJam: '/assets/aistudio/avatar_jam_1798256954445_abfc594a.jpg',
  avatarJunnel: '/assets/aistudio/avatar_junnel_1798256955800_f0548969.jpg',
};

export const SEED_PEOPLE: Person[] = [
  {
    id: 'person_jam',
    name: 'Jamaica & Junnel',
    relationship: 'Archive Owners',
    notes: 'Shared profile portrait for Jamaica & Junnel across the memories archive.',
    avatarAssetKey: ASSETS.avatarJam,
    createdAtMs: 1735084800000,
    updatedAtMs: 1735084800000,
  },
];

export const SEED_ALBUMS: Album[] = [
  {
    id: 'album_coastal',
    title: 'Coastal Weekends',
    description: 'Golden hour cliffs, turquoise shorelines, and unhurried salt-air afternoons together.',
    category: 'travel',
    coverMemoryId: null,
    createdAtMs: 1735084800000,
    updatedAtMs: 1735084800000,
  },
  {
    id: 'album_everyday',
    title: 'Slow Mornings & Coffee',
    description: 'Neighborhood pour-overs, warm window light, and quiet conversations before noon.',
    category: 'everyday',
    coverMemoryId: null,
    createdAtMs: 1735084800000,
    updatedAtMs: 1735084800000,
  },
  {
    id: 'album_highlands',
    title: 'Above the Clouds',
    description: 'Early trailhead starts, misty summit ridges, and sunrise views over the valley.',
    category: 'milestones',
    coverMemoryId: null,
    createdAtMs: 1735084800000,
    updatedAtMs: 1735084800000,
  },
  {
    id: 'album_reels',
    title: 'Short Motion Reels',
    description: 'Curated video chapters stitching favorite trip moments into moving memories.',
    category: 'video-reels',
    coverMemoryId: null,
    createdAtMs: 1735084800000,
    updatedAtMs: 1735084800000,
  },
];

// Main webpage starts empty so only admin-posted photos and videos appear publicly.
export const SEED_MEMORIES: Memory[] = [];

export const DEFAULT_WIDGETS: WidgetConfig[] = [
  {
    id: 'w_velocity',
    type: 'upload_velocity',
    title: 'Archive Velocity',
    visible: true,
    size: 'wide',
    order: 0,
  },
  {
    id: 'w_media_mix',
    type: 'media_mix',
    title: 'Media Composition',
    visible: true,
    size: 'compact',
    order: 1,
  },
  {
    id: 'w_album_dist',
    type: 'album_distribution',
    title: 'Album Distribution',
    visible: true,
    size: 'compact',
    order: 2,
  },
  {
    id: 'w_health',
    type: 'archive_health',
    title: 'Archive Health',
    visible: true,
    size: 'compact',
    order: 3,
  },
  {
    id: 'w_top_tags',
    type: 'top_tags',
    title: 'Top Archive Tags',
    visible: true,
    size: 'compact',
    order: 4,
  },
  {
    id: 'w_people',
    type: 'people_coverage',
    title: 'People Appearances',
    visible: true,
    size: 'compact',
    order: 5,
  },
  {
    id: 'w_activity',
    type: 'recent_activity',
    title: 'Recent Admin Activity',
    visible: true,
    size: 'compact',
    order: 6,
  },
  {
    id: 'w_ai_insights',
    type: 'ai_insights',
    title: 'Curation Insights',
    visible: true,
    size: 'wide',
    order: 7,
  },
];

export const SEED_AUDIT_LOG: AuditEntry[] = [];
