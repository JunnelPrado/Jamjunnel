export type MediaType = 'photo' | 'video';
export type AlbumCategory = 'travel' | 'everyday' | 'milestones' | 'video-reels';
export type NavView = 'dashboard' | 'studio' | 'memories' | 'albums' | 'people' | 'holiday' | 'access';

export type HolidayStickerType =
  | 'tree'
  | 'wreath'
  | 'sparkler'
  | 'snowman'
  | 'gift'
  | 'heart'
  | 'sun'
  | 'pumpkin'
  | 'lantern'
  | 'flower'
  | 'egg'
  | 'earth'
  | 'leaf'
  | 'candle';

export type HolidayMovableRule =
  | 'fixed'
  | 'lunar_new_year'
  | 'easter'
  | 'mothers_day'
  | 'fathers_day'
  | 'friendship_day'
  | 'thanksgiving';

export interface HolidayCalendarEntry {
  id: string;
  name: string;
  month: number; // 1-12 (base month for fixed dates)
  day: number; // 1-31 (base day for fixed dates)
  windowBefore: number; // days before holiday to auto-post
  windowAfter: number; // days after holiday to keep posting
  stickerId: HolidayStickerType;
  seasonLabel: string;
  greeting: string;
  about: string;
  enabled: boolean;
  movableRule?: HolidayMovableRule;
  ruleNote?: string;
  isCustom?: boolean;
  stickerLocked?: boolean;
}

export interface HolidayConfig {
  enabled: boolean;
  snowEnabled: boolean;
  autoByCalendar: boolean;
  stickerId: HolidayStickerType;
  seasonLabel: string;
  greeting: string;
  about: string;
  calendarEntries: HolidayCalendarEntry[];
  updatedAtMs: number;
}

export interface ResolvedHolidayGreeting {
  holidayId: string;
  holidayName: string;
  stickerId: HolidayStickerType;
  seasonLabel: string;
  greeting: string;
  about: string;
  isAuto: boolean;
}
export type MemoriesDisplayMode = 'grid' | 'table' | 'timeline';
export type TimeRangeKey = 'all' | '6m' | '3m';
export type HealthFilterKey =
  | 'all'
  | 'unbacked'
  | 'missing_caption'
  | 'untagged'
  | 'unrecognized_face'
  | 'unassigned_album';

export interface DetectedFace {
  id: string;
  box: [number, number, number, number];
  personId: string | null;
  label: string;
  confidence: 'high' | 'medium' | 'low';
  expression?: string;
  appearanceNote?: string;
}

export interface Memory {
  id: string;
  title: string;
  caption: string;
  mediaType: MediaType;
  mimeType: string;
  capturedAt: string;
  location: string;
  mood: string;
  albumId: string | null;
  tags: string[];
  aiTags?: string[];
  personIds: string[];
  faces: DetectedFace[];
  isFavorite: boolean;
  durationSec: number;
  sizeBytes: number;
  width: number;
  height: number;
  cameraLabel?: string;
  exifSummary?: string;
  assetKey?: string;
  isMotionReel?: boolean;
  reelFrames?: string[];
  hasCloudThumb?: boolean;
  cloudSynced: boolean;
  hasCloudVideoChunks?: boolean;
  cloudVideoChunkCount?: number;
  checksum: string;
  soundtrack?: MemorySoundtrack | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MemorySoundtrack {
  title: string;
  artist: string;
  region?: string;
  vibe?: string;
  previewUrl?: string;
  artworkUrl?: string;
  trackViewUrl?: string;
  sourceUrl?: string;
  volume?: number;
  startSec?: number;
  loop?: boolean;
  displayStyle?: 'card' | 'minimal' | 'ambient';
}

export interface Album {
  id: string;
  title: string;
  description: string;
  category: AlbumCategory;
  coverMemoryId: string | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Person {
  id: string;
  name: string;
  relationship: string;
  notes: string;
  avatarAssetKey?: string;
  hasCloudAvatar?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BackupLog {
  id: string;
  action: 'push' | 'pull' | 'export' | 'import' | 'sync_public';
  summary: string;
  memoryCount: number;
  albumCount: number;
  peopleCount: number;
  createdAtMs: number;
}

export interface AuthorizedAdmin {
  email: string;
  name?: string;
  role: 'owner' | 'admin';
  addedAtMs: number;
  addedBy?: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  category: 'memory' | 'album' | 'person' | 'sync' | 'widget' | 'access' | 'export';
  timestampMs: number;
}

export type WidgetType =
  | 'upload_velocity'
  | 'album_distribution'
  | 'media_mix'
  | 'top_tags'
  | 'archive_health'
  | 'recent_activity'
  | 'people_coverage'
  | 'ai_insights'
  | 'custom_note'
  | 'custom_metric'
  | 'pinned_album';

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  visible: boolean;
  size: 'compact' | 'wide';
  order: number;
  customNote?: string;
  customMetricKey?: 'favorites_pct' | 'avg_size_mb' | 'video_seconds' | 'tags_per_item' | 'cloud_pct' | 'face_pct';
  pinnedAlbumId?: string;
}

export interface FilterState {
  search: string;
  mediaType: 'all' | 'photo' | 'video' | 'favorites';
  albumId: string;
  personId: string;
  tag: string;
  sortBy: 'newest' | 'oldest' | 'title' | 'size';
  healthFilter: HealthFilterKey;
}

export interface MonthlyMetric {
  month: string;
  label: string;
  photos: number;
  videos: number;
  total: number;
  sizeMb: number;
}

export interface HealthIssue {
  key: HealthFilterKey;
  label: string;
  description: string;
  count: number;
  severity: 'ok' | 'warning' | 'alert';
}

export interface AnalyticsSnapshot {
  totalMemories: number;
  totalPhotos: number;
  totalVideos: number;
  totalFavorites: number;
  favoritesPct: number;
  totalBytes: number;
  avgSizeMb: number;
  totalVideoSeconds: number;
  syncedCount: number;
  cloudCoveragePct: number;
  totalFaces: number;
  identifiedFaces: number;
  faceRecognitionPct: number;
  uniqueTags: number;
  avgTagsPerMemory: number;
  monthlySeries: MonthlyMetric[];
  albumDistribution: Array<{ id: string; title: string; count: number; sizeMb: number; category: string }>;
  mediaMix: Array<{ name: string; value: number; color: string }>;
  topTags: Array<{ tag: string; count: number }>;
  peopleStats: Array<{ id: string; name: string; relationship: string; appearances: number; avatarAssetKey?: string; hasCloudAvatar?: boolean; updatedAtMs?: number }>;
  moodDistribution: Array<{ mood: string; count: number }>;
  healthIssues: HealthIssue[];
  healthScorePct: number;
}

export interface AiInsightsResult {
  headline: string;
  recommendations: Array<{
    title: string;
    action: string;
    priority: 'high' | 'medium' | 'low';
  }>;
}
