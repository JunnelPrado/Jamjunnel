import { useMemo, useState, type ChangeEvent } from 'react';
import {
  Camera,
  Check,
  Clock,
  Grid,
  Heart,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Music2,
  Pencil,
  Search,
  Sun,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { Album, Memory, Person, ResolvedHolidayGreeting } from '../types';
import { formatShortDate, scopeAlbumsForViewer, scopeGalleryMemories } from '../utils/archive';
import { getHolidayTheme } from '../utils/holiday';
import { compressImageToDataUrl } from '../lib/mediaVault';
import { MemoryMedia } from './MemoryMedia';
import { PersonAvatar } from './PersonAvatar';
import { HolidayHeaderSticker } from './HolidayHeaderSticker';
import { HolidayStickerArt } from './HolidayStickerArt';

type PublicTab = 'gallery' | 'albums' | 'people';

const CALM_HERO_QUOTES: ReadonlyArray<{ heading: string; body: string }> = [
  {
    heading: 'Hold onto the quiet moments.',
    body: 'Time moves gently, yet the laughter we share lingers. In the middle of an ordinary day, may you always find something warm worth remembering.',
  },
  {
    heading: 'Where the heart feels at rest.',
    body: 'Some moments do not need grand words—just a steady hand, a quiet morning, and the gratitude of knowing you are right where you belong.',
  },
  {
    heading: 'Collect light, not hurry.',
    body: 'Slow down enough to notice the small kindnesses along the way. Every soft sunrise and shared smile quietly builds a life worth cherishing.',
  },
  {
    heading: 'Peace lives in the simple things.',
    body: 'What we treasure most is rarely loud. It is found in calm conversations, familiar places, and stories we keep close long after the day ends.',
  },
  {
    heading: 'Grateful for every gentle chapter.',
    body: 'Not every season looks the same, yet each one leaves a quiet gift behind. Keep the good close, breathe deeply, and trust what comes next.',
  },
  {
    heading: 'Little moments make the whole story.',
    body: 'When you look back on a life well lived, it is the unhurried afternoons and honest joy that shine brightest of all.',
  },
  {
    heading: 'Keep what brings you peace.',
    body: 'Let the rush fade into the background for a while. Here, every memory is a quiet pause—a reminder of how far love and patience have carried us.',
  },
];

function getDailyHeroQuote(now: Date = new Date()): { heading: string; body: string } {
  const start = new Date(now.getFullYear(), 0, 0);
  const diffDays = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const index = Math.abs(diffDays) % CALM_HERO_QUOTES.length;
  return CALM_HERO_QUOTES[index];
}

interface PublicArchiveViewProps {
  memories: Memory[];
  privateMemories?: Memory[];
  userUid?: string | null;
  albums: Album[];
  people: Person[];
  isDark: boolean;
  isLoadingArchive?: boolean;
  isAuthorizedAdmin: boolean;
  userEmail: string | null;
  userDisplayName?: string;
  userProfileAvatar?: string | null;
  onUpdateUserProfile?: (patch: { name?: string }, avatarDataUrl?: string) => Promise<void>;
  activeHoliday: ResolvedHolidayGreeting | null;
  onToggleTheme: () => void;
  onOpenLogin: () => void;
  onOpenAdminConsole: () => void;
  onOpenPrivateUpload: () => void;
  onOpenPrivateStudio?: () => void;
  onTogglePrivateFavorite: (memory: Memory) => void;
  onDeletePrivateMemory: (memoryId: string) => void;
  onSignOut: () => void;
  onOpenMemory: (memory: Memory, isPrivateOwned: boolean) => void;
}

export function PublicArchiveView({
  memories,
  privateMemories = [],
  userUid = null,
  albums,
  people,
  isDark,
  isLoadingArchive = false,
  isAuthorizedAdmin,
  userEmail,
  userDisplayName = '',
  userProfileAvatar = null,
  onUpdateUserProfile,
  activeHoliday,
  onToggleTheme,
  onOpenLogin,
  onOpenAdminConsole,
  onOpenPrivateUpload,
  onOpenPrivateStudio,
  onTogglePrivateFavorite,
  onDeletePrivateMemory,
  onSignOut,
  onOpenMemory,
}: PublicArchiveViewProps) {
  const [tab, setTab] = useState<PublicTab>('gallery');
  const [search, setSearch] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video' | 'favorites' | 'mine'>('all');
  const [albumFilter, setAlbumFilter] = useState('all');
  const [personFilter, setPersonFilter] = useState('all');
  const [layout, setLayout] = useState<'grid' | 'timeline'>('grid');
  const [greetingVisible, setGreetingVisible] = useState(true);
  const [bannerPopKey, setBannerPopKey] = useState(0);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [editingSelfName, setEditingSelfName] = useState(false);
  const [draftSelfName, setDraftSelfName] = useState('');
  const [nameSaving, setNameSaving] = useState(false);

  const isNonAdminSignedIn = Boolean(userEmail && userUid && !isAuthorizedAdmin);
  const heroQuote = useMemo(() => getDailyHeroQuote(), []);

  const MAX_AVATAR_BYTES = 740000;
  const resolvedDisplayName = (userDisplayName || userEmail?.split('@')[0] || 'Member').trim();
  const selfInitials = resolvedDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'M';

  const handleSelfAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateUserProfile) return;
    if (!file.type.startsWith('image/')) {
      setProfileError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    setProfileError(null);
    setAvatarBusy(true);
    try {
      let { dataUrl } = await compressImageToDataUrl(file, 640, 0.82);
      if (dataUrl.length > MAX_AVATAR_BYTES) {
        ({ dataUrl } = await compressImageToDataUrl(file, 480, 0.72));
      }
      if (dataUrl.length > MAX_AVATAR_BYTES) {
        setProfileError('That photo is too large. Please pick a smaller image.');
        return;
      }
      await onUpdateUserProfile({}, dataUrl);
    } catch (err: any) {
      setProfileError(err?.message || 'Could not update your profile picture.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSaveSelfName = async () => {
    const clean = draftSelfName.trim();
    if (!clean || !onUpdateUserProfile) {
      setProfileError('Display name cannot be empty.');
      return;
    }
    setProfileError(null);
    setNameSaving(true);
    try {
      await onUpdateUserProfile({ name: clean });
      setEditingSelfName(false);
    } catch (err: any) {
      setProfileError(err?.message || 'Could not update your name.');
    } finally {
      setNameSaving(false);
    }
  };

  const jumpToMyPosts = () => {
    setMediaFilter('mine');
    setAlbumFilter('all');
    setPersonFilter('all');
    setSearch('');
    setTab('gallery');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const galleryItems = useMemo(
    () => scopeGalleryMemories(memories, privateMemories, isNonAdminSignedIn),
    [memories, privateMemories, isNonAdminSignedIn]
  );

  const visibleAlbums = useMemo(
    () => scopeAlbumsForViewer(albums, privateMemories, isNonAdminSignedIn),
    [albums, privateMemories, isNonAdminSignedIn]
  );

  const featuredItem = useMemo(() => {
    if (isNonAdminSignedIn) {
      return (
        galleryItems.find((item) => item.memory.isFavorite && item.memory.mediaType === 'photo') ||
        galleryItems[0] ||
        null
      );
    }
    return (
      galleryItems.find((item) => item.memory.id === 'mem_cliffside_sunset') ||
      galleryItems.find((item) => item.memory.isFavorite && item.memory.mediaType === 'photo') ||
      galleryItems[0] ||
      null
    );
  }, [galleryItems, isNonAdminSignedIn]);

  const totalCount = galleryItems.length;
  const photoCount = galleryItems.filter((item) => item.memory.mediaType === 'photo').length;
  const videoCount = galleryItems.filter((item) => item.memory.mediaType === 'video').length;
  const albumMap = useMemo(() => new Map(visibleAlbums.map((a) => [a.id, a.title])), [visibleAlbums]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return galleryItems.filter(({ memory: m, isPrivateOwned }) => {
      if (mediaFilter === 'photo' && m.mediaType !== 'photo') return false;
      if (mediaFilter === 'video' && m.mediaType !== 'video') return false;
      if (mediaFilter === 'favorites' && !m.isFavorite) return false;
      if (mediaFilter === 'mine' && !isPrivateOwned) return false;
      if (albumFilter !== 'all' && m.albumId !== albumFilter) return false;
      if (personFilter !== 'all' && !m.personIds.includes(personFilter)) return false;
      if (q) {
        const hay = `${m.title} ${m.caption} ${m.location} ${m.mood} ${m.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [galleryItems, search, mediaFilter, albumFilter, personFilter]);

  const groupedTimeline = useMemo(() => {
    return filtered.reduce<Array<{ month: string; items: typeof filtered }>>((acc, entry) => {
      const dt = entry.memory.capturedAt ? new Date(`${entry.memory.capturedAt}T00:00:00`) : null;
      const label =
        dt && !Number.isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
          : 'Undated';
      const last = acc[acc.length - 1];
      if (last && last.month === label) last.items.push(entry);
      else acc.push({ month: label, items: [entry] });
      return acc;
    }, []);
  }, [filtered]);

  const jumpToGalleryWithAlbum = (albumId: string) => {
    setAlbumFilter(albumId);
    setPersonFilter('all');
    setTab('gallery');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToGalleryWithPerson = (personId: string) => {
    setPersonFilter(personId);
    setAlbumFilter('all');
    setTab('gallery');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasFilters =
    Boolean(search.trim()) ||
    mediaFilter !== 'all' ||
    albumFilter !== 'all' ||
    personFilter !== 'all';

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F8FA] text-[#111827] dark:bg-[#0B0F17] dark:text-[#F1F5F9]">
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F8F8FA]/95 backdrop-blur-sm dark:border-slate-800/90 dark:bg-[#0B0F17]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 sm:gap-4 px-2.5 sm:px-6 lg:px-8">
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('gallery');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="Jamaica & Junnel Memories Archive"
              className="flex items-center text-left shrink-0"
            >
              <div className="leading-tight">
                <div className="font-[family-name:var(--font-display)] text-[17px] font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  Jamaica &amp; Junnel
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Memories Archive
                </div>
              </div>
            </button>
          </div>

          <nav aria-label="Archive navigation" className="flex items-center gap-0.5 sm:gap-2">
            {(
              [
                { id: 'gallery', label: 'Gallery' },
                { id: 'albums', label: 'Albums' },
                { id: 'people', label: 'People' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={tab === item.id ? 'page' : undefined}
                className={`rounded-lg px-2 sm:px-3 py-1.5 text-[11.5px] sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <HolidayHeaderSticker greeting={activeHoliday} popoverAlign="right" />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthorizedAdmin ? (
              <button
                type="button"
                onClick={onOpenAdminConsole}
                aria-label="Open Admin Console"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] sm:px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin Console</span>
              </button>
            ) : isNonAdminSignedIn ? (
              <>
                {onOpenPrivateStudio && (
                  <button
                    type="button"
                    onClick={onOpenPrivateStudio}
                    aria-label="Open Photo Studio"
                    className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white sm:px-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
                    <span className="hidden sm:inline">Photo Studio</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenPrivateUpload}
                  aria-label="Post to Gallery"
                  className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] sm:px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Post to Gallery</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign Out"
                  className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white sm:px-3 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                aria-label="Sign In"
                className="inline-flex h-8 w-8 sm:h-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white sm:px-3.5 text-[13px] font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Lock className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8 lg:py-10 space-y-10">
        {activeHoliday && greetingVisible && tab === 'gallery' && (() => {
          const theme = getHolidayTheme(activeHoliday.stickerId);
          return (
            <div
              className={`animate-holiday-glide-in relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3 ${theme.bannerClass}`}
            >
              <span
                aria-hidden="true"
                className={`animate-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent ${theme.shimmerClass} to-transparent`}
              />
              <div className="relative flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setBannerPopKey((k) => k + 1)}
                  aria-label="Animate holiday sticker"
                  className="shrink-0 focus:outline-none"
                >
                  <span
                    key={bannerPopKey}
                    className={`inline-flex items-center gap-1 ${
                      bannerPopKey > 0 ? 'animate-sticker-pop' : 'animate-ribbon-glide'
                    }`}
                  >
                    <HolidayStickerArt id={activeHoliday.stickerId} className="h-9 w-9 sm:h-10 sm:w-10" />
                  </span>
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-[family-name:var(--font-display)] text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                      {activeHoliday.greeting}
                    </span>
                    {activeHoliday.seasonLabel.trim() && (
                      <span className={`text-[11px] font-medium whitespace-nowrap ${theme.labelClass}`}>
                        {activeHoliday.seasonLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {activeHoliday.about}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGreetingVisible(false)}
                aria-label="Dismiss holiday greeting"
                className="relative rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })()}

        {tab === 'gallery' && (
          <>
            {/* Editorial Hero Split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between py-2">
                <div className="space-y-5">
                  <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
                    Private photo &amp; video archive · Est. 2026
                  </p>
                  <h1 className="font-[family-name:var(--font-display)] text-4xl sm:text-[46px] font-semibold leading-[1.08] tracking-tight text-slate-900 dark:text-slate-50">
                    {heroQuote.heading}
                  </h1>
                  <p className="max-w-md text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                    &ldquo;{heroQuote.body}&rdquo;
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-8">
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById('public-memories-feed')?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="rounded-lg bg-[#1E40AF] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
                  >
                    Browse Memories
                  </button>
                  <button
                    type="button"
                    onClick={
                      isAuthorizedAdmin
                        ? onOpenAdminConsole
                        : isNonAdminSignedIn
                        ? onOpenPrivateUpload
                        : onOpenLogin
                    }
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    {isAuthorizedAdmin
                      ? 'Open Admin Console'
                      : isNonAdminSignedIn
                      ? 'Post to Gallery'
                      : 'Sign In'}
                  </button>
                  {isNonAdminSignedIn && onOpenPrivateStudio && (
                    <button
                      type="button"
                      onClick={onOpenPrivateStudio}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E40AF]/30 bg-[#1E40AF]/10 px-4 py-2.5 text-sm font-medium text-[#1E40AF] transition-colors hover:bg-[#1E40AF]/15 dark:border-[#60A5FA]/30 dark:bg-[#2563EB]/20 dark:text-[#93C5FD] whitespace-nowrap"
                    >
                      <Wand2 className="h-4 w-4" />
                      <span>Photo Studio</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7">
                {featuredItem ? (
                  <button
                    type="button"
                    onClick={() => onOpenMemory(featuredItem.memory, featuredItem.isPrivateOwned)}
                    className="group relative block h-[300px] sm:h-[380px] lg:h-full lg:min-h-[380px] w-full overflow-hidden rounded-2xl bg-slate-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] dark:bg-slate-800"
                  >
                    <MemoryMedia
                      memory={featuredItem.memory}
                      privateVaultUid={featuredItem.isPrivateOwned ? userUid : null}
                      className="h-full w-full group-hover:[&_img]:scale-[1.03]"
                      showBadge={false}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 p-6 sm:p-8 text-white sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <p className="mb-1 inline-flex items-center gap-1.5 text-xs text-white/80">
                          {featuredItem.isPrivateOwned && <Lock className="h-3 w-3" />}
                          <span>
                            {featuredItem.isPrivateOwned ? 'Only in your Gallery' : 'Featured memory'} · {formatShortDate(featuredItem.memory.capturedAt)}
                          </span>
                        </p>
                        <h2 className="font-[family-name:var(--font-display)] text-xl sm:text-3xl font-semibold leading-tight">
                          {featuredItem.memory.title}
                        </h2>
                      </div>
                      <p className="text-xs text-white/85 whitespace-nowrap shrink-0">
                        {featuredItem.memory.location}
                      </p>
                    </div>
                  </button>
                ) : isLoadingArchive ? (
                  <div className="flex h-[260px] sm:h-[340px] lg:h-full lg:min-h-[360px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 text-center dark:border-slate-700 dark:bg-[#111827]/70">
                    <div className="h-7 w-7 mb-3 rounded-full border-2 border-slate-300 border-t-[#1E40AF] dark:border-slate-600 dark:border-t-[#60A5FA] animate-spin" />
                    <h2 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
                      Loading posted memories…
                    </h2>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                      Restoring the latest saved photos and videos from the archive.
                    </p>
                  </div>
                ) : (
                  <div className="flex h-[260px] sm:h-[340px] lg:h-full lg:min-h-[360px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 text-center dark:border-slate-700 dark:bg-[#111827]/70">
                    <Lock className="h-7 w-7 text-slate-400 mb-3" />
                    <h2 className="font-[family-name:var(--font-display)] text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
                      Awaiting the first posted memory
                    </h2>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                      {isNonAdminSignedIn
                        ? 'Post a photo to your Gallery—only your Gmail account can see your posts.'
                        : 'Only authorized administrators can post photos and videos to the main page. Everything published here syncs across browsers and devices.'}
                    </p>
                    {isAuthorizedAdmin ? (
                      <button
                        type="button"
                        onClick={onOpenAdminConsole}
                        className="mt-5 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                      >
                        Post from Admin Console
                      </button>
                    ) : isNonAdminSignedIn ? (
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={onOpenPrivateUpload}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Post to Your Gallery</span>
                        </button>
                        {onOpenPrivateStudio && (
                          <button
                            type="button"
                            onClick={onOpenPrivateStudio}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                          >
                            <Wand2 className="h-3.5 w-3.5 text-[#1E40AF] dark:text-[#60A5FA]" />
                            <span>Open Photo Studio</span>
                          </button>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </section>

            {/* Clean Archive Summary Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
              <div className="bg-white p-5 dark:bg-[#111827]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total memories</p>
                <p className="mt-1 font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {totalCount}
                </p>
              </div>
              <div className="bg-white p-5 dark:bg-[#111827]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Photos</p>
                <p className="mt-1 font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {photoCount}
                </p>
              </div>
              <div className="bg-white p-5 dark:bg-[#111827]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Videos &amp; reels</p>
                <p className="mt-1 font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {videoCount}
                </p>
              </div>
              <div className="bg-white p-5 dark:bg-[#111827]">
                <p className="text-xs text-slate-500 dark:text-slate-400">Albums</p>
                <p className="mt-1 font-mono text-2xl font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                  {visibleAlbums.length}
                </p>
              </div>
            </section>

            {/* Search & Filter Gallery */}
            <section id="public-memories-feed" className="space-y-5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search memories, places, or tags…"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-[#111827] dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter by media type"
                    value={mediaFilter}
                    onChange={(e) => setMediaFilter(e.target.value as any)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                  >
                    <option value="all">All Media</option>
                    <option value="photo">Photos</option>
                    <option value="video">Videos &amp; Reels</option>
                    <option value="favorites">Favorites</option>
                  </select>

                  {(!isNonAdminSignedIn || visibleAlbums.length > 0) && (
                    <select
                      aria-label="Filter by album"
                      value={albumFilter}
                      onChange={(e) => setAlbumFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                    >
                      <option value="all">All Albums</option>
                      {visibleAlbums.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                    </select>
                  )}

                  {!isNonAdminSignedIn && people.length > 0 && (
                    <select
                      aria-label="Filter by person"
                      value={personFilter}
                      onChange={(e) => setPersonFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200"
                    >
                      <option value="all">Everyone</option>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#111827]">
                    <button
                      type="button"
                      onClick={() => setLayout('grid')}
                      aria-label="Grid view"
                      className={`rounded p-1.5 ${
                        layout === 'grid'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <Grid className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLayout('timeline')}
                      aria-label="Timeline view"
                      className={`rounded p-1.5 ${
                        layout === 'timeline'
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {hasFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setMediaFilter('all');
                        setAlbumFilter('all');
                        setPersonFilter('all');
                      }}
                      className="text-xs font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
                  {isLoadingArchive
                    ? 'Loading posted memories from the archive…'
                    : totalCount === 0
                    ? isNonAdminSignedIn
                      ? 'No memories in your Gallery yet. Post a photo to add it privately to your Gallery.'
                      : 'No memories posted yet. Only authorized admins can post photos and videos to the main page.'
                    : 'No memories match your search.'}
                </div>
              ) : layout === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filtered.map(({ memory: m, isPrivateOwned }) => (
                    <article
                      key={`${isPrivateOwned ? 'priv' : 'pub'}-${m.id}`}
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenMemory(m, isPrivateOwned)}
                        className="block w-full text-left"
                      >
                        <div className="relative">
                          <MemoryMedia
                            memory={m}
                            privateVaultUid={isPrivateOwned ? userUid : null}
                            className="aspect-[4/3] w-full group-hover:[&_img]:scale-[1.03]"
                          />
                          {isPrivateOwned && (
                            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/70 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                              <Lock className="h-3 w-3" />
                              Only you
                            </span>
                          )}
                          {m.isFavorite && (
                            <span className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/55 text-rose-400 backdrop-blur-sm">
                              <Heart className="h-3.5 w-3.5 fill-rose-400" />
                            </span>
                          )}
                          {m.soundtrack && (
                            <span
                              title={`Music: ${m.soundtrack.title} — ${m.soundtrack.artist}`}
                              className="pointer-events-none absolute left-2.5 bottom-2.5 inline-flex max-w-[75%] items-center gap-1 rounded bg-slate-950/75 px-1.5 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-sm"
                            >
                              <Music2 className="h-3 w-3 shrink-0" />
                              <span className="truncate">{m.soundtrack.title}</span>
                            </span>
                          )}
                        </div>
                        <div className="p-4 space-y-1.5">
                          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {m.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {m.caption || 'No caption yet.'}
                          </p>
                          <div className="pt-1 text-[11.5px] text-slate-500 dark:text-slate-400 truncate">
                            {formatShortDate(m.capturedAt)} · {isPrivateOwned ? 'Your Gallery' : m.albumId ? albumMap.get(m.albumId) || 'Album' : m.location || 'Archive'}
                          </div>
                        </div>
                      </button>
                      {isPrivateOwned && (
                        <div className="flex items-center justify-end gap-1 border-t border-slate-100 px-3 py-2 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => onTogglePrivateFavorite(m)}
                            aria-label={m.isFavorite ? `Unfavorite ${m.title}` : `Favorite ${m.title}`}
                            className={`rounded-lg p-1.5 transition-colors ${
                              m.isFavorite
                                ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                                : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${m.isFavorite ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePrivateMemory(m.id)}
                            aria-label={`Delete ${m.title}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="space-y-8">
                  {groupedTimeline.map((group) => (
                    <div key={group.month} className="space-y-4">
                      <div className="flex items-baseline justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                        <h3 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
                          {group.month}
                        </h3>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {group.items.length} memories
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {group.items.map(({ memory: m, isPrivateOwned }) => (
                          <button
                            key={`${isPrivateOwned ? 'priv' : 'pub'}-${m.id}`}
                            type="button"
                            onClick={() => onOpenMemory(m, isPrivateOwned)}
                            className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
                          >
                            <MemoryMedia
                              memory={m}
                              privateVaultUid={isPrivateOwned ? userUid : null}
                              className="h-20 w-24 rounded-lg shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100 truncate">
                                <span className="truncate">{m.title}</span>
                                {isPrivateOwned && (
                                  <Lock className="h-3 w-3 shrink-0 text-[#1E40AF] dark:text-[#60A5FA]" />
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {formatShortDate(m.capturedAt)} · {isPrivateOwned ? 'Only you' : m.location || 'Archive'}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                                {m.caption || 'No caption yet.'}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'albums' && (
          <section className="space-y-6">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Albums
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {isNonAdminSignedIn
                  ? 'Albums for your own private Gallery posts.'
                  : 'Curated chapters from our travels, slow mornings, and video reels.'}
              </p>
            </div>
            {visibleAlbums.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#111827]">
                <Lock className="h-6 w-6 text-slate-400 mb-3" />
                <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
                  No albums yet
                </h2>
                <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {isNonAdminSignedIn
                    ? 'Admin albums and posted pictures only appear on the main public webpage. Photos you post stay private inside your own Gallery.'
                    : 'Albums published by the admin will appear here.'}
                </p>
                {isNonAdminSignedIn && (
                  <button
                    type="button"
                    onClick={onOpenPrivateUpload}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Post to Gallery</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {visibleAlbums.map((album) => {
                  const items = galleryItems.filter(({ memory: m }) => m.albumId === album.id);
                  const coverItem =
                    items.find(({ memory: m }) => m.id === album.coverMemoryId) || items[0];
                  return (
                    <button
                      key={album.id}
                      type="button"
                      onClick={() => jumpToGalleryWithAlbum(album.id)}
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
                    >
                      {coverItem ? (
                        <MemoryMedia
                          memory={coverItem.memory}
                          privateVaultUid={coverItem.isPrivateOwned ? userUid : null}
                          className="aspect-[16/9] w-full group-hover:[&_img]:scale-[1.03]"
                          showBadge={false}
                        />
                      ) : (
                        <div className="flex aspect-[16/9] w-full items-center justify-center bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">
                          No photos yet
                        </div>
                      )}
                      <div className="p-5 space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400">
                          {album.category.replace('-', ' ')} · {items.length} memories
                        </div>
                        <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
                          {album.title}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {album.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'people' && (
          <section className="space-y-8">
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                People
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {isNonAdminSignedIn
                  ? 'Manage your personal profile and photo.'
                  : 'Browse the archive by who appears in each memory.'}
              </p>
            </div>

            {isNonAdminSignedIn && (
              <div className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-[0.07em] text-slate-400">
                  Your Profile
                </h2>
                <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0">
                      {userProfileAvatar ? (
                        <img
                          src={userProfileAvatar}
                          alt={resolvedDisplayName}
                          className="h-full w-full rounded-full object-cover border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-full border border-slate-200 bg-blue-50 text-2xl font-semibold text-[#1E40AF] dark:border-slate-700 dark:bg-blue-500/15 dark:text-blue-300">
                          {selfInitials}
                        </div>
                      )}
                      {onUpdateUserProfile && (
                        <label
                          aria-label="Change profile picture"
                          className={`absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-[#1E40AF] text-white shadow-sm transition-colors hover:bg-[#1E3A8A] dark:border-[#111827] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] ${
                            avatarBusy ? 'pointer-events-none opacity-75' : ''
                          }`}
                        >
                          {avatarBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSelfAvatarChange}
                            disabled={avatarBusy}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      {editingSelfName ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={draftSelfName}
                            onChange={(e) => setDraftSelfName(e.target.value)}
                            maxLength={120}
                            aria-label="Display name"
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleSaveSelfName();
                              if (e.key === 'Escape') {
                                setEditingSelfName(false);
                                setProfileError(null);
                              }
                            }}
                            className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveSelfName()}
                            disabled={nameSaving}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
                          >
                            {nameSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSelfName(false);
                              setProfileError(null);
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {resolvedDisplayName}
                          </h2>
                          {onUpdateUserProfile && (
                            <button
                              type="button"
                              onClick={() => {
                                setDraftSelfName(resolvedDisplayName);
                                setEditingSelfName(true);
                                setProfileError(null);
                              }}
                              aria-label="Edit display name"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      <p className="text-sm text-slate-600 dark:text-slate-300 break-all">
                        {userEmail}
                      </p>

                      <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>
                          Only visible to your account · {privateMemories.length} Gallery {privateMemories.length === 1 ? 'post' : 'posts'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onUpdateUserProfile && (
                        <label
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap ${
                            avatarBusy ? 'pointer-events-none opacity-75' : ''
                          }`}
                        >
                          {avatarBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Camera className="h-3.5 w-3.5" />
                          )}
                          <span>{avatarBusy ? 'Uploading…' : 'Change Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSelfAvatarChange}
                            disabled={avatarBusy}
                            className="hidden"
                          />
                        </label>
                      )}
                      {privateMemories.length > 0 && (
                        <button
                          type="button"
                          onClick={jumpToMyPosts}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          View My Posts
                        </button>
                      )}
                    </div>
                  </div>
                  {profileError && (
                    <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-400">
                      {profileError}
                    </p>
                  )}
                </div>
              </div>
            )}

            {!isNonAdminSignedIn && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {people.map((person) => {
                  const count = memories.filter((m) => m.personIds.includes(person.id)).length;
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => jumpToGalleryWithPerson(person.id)}
                      className="flex items-start gap-5 rounded-xl border border-slate-200 bg-white p-6 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
                    >
                      <PersonAvatar
                        person={person}
                        className="h-20 w-20 rounded-full object-cover border border-slate-200 shrink-0 dark:border-slate-700"
                        fallbackClassName="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xl font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      />
                      <div className="min-w-0 space-y-1">
                        <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-900 dark:text-slate-100">
                          {person.name}
                        </h2>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {person.relationship} · {count} memories
                        </div>
                        <p className="pt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                          {person.notes}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-slate-200/80 py-6 dark:border-slate-800/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6 lg:px-8 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">Jamaica &amp; Junnel</span>
          <span>Private Memories Archive · Cloud Backup</span>
          <span className="tabular-nums">© 2026</span>
        </div>
      </footer>
    </div>
  );
}
