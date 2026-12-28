import { useState } from 'react';
import {
  CheckSquare,
  Cloud,
  CloudOff,
  Grid,
  Heart,
  List,
  Search,
  Square,
  Trash2,
  X,
  Clock,
} from 'lucide-react';
import type {
  Album,
  FilterState,
  HealthFilterKey,
  MemoriesDisplayMode,
  Memory,
  Person,
} from '../types';
import { formatBytes, formatShortDate } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';

interface MemoriesViewProps {
  memories: Memory[];
  allMemoriesCount: number;
  albums: Album[];
  people: Person[];
  filters: FilterState;
  onChangeFilters: (next: Partial<FilterState>) => void;
  onResetFilters: () => void;
  displayMode: MemoriesDisplayMode;
  onChangeDisplayMode: (mode: MemoriesDisplayMode) => void;
  onOpenMemory: (memory: Memory) => void;
  onToggleFavorite: (id: string) => void;
  onBulkFavorite: (ids: string[], favorite: boolean) => void;
  onBulkAssignAlbum: (ids: string[], albumId: string | null) => void;
  onBulkAddTag: (ids: string[], tag: string) => void;
  onBulkMarkSynced: (ids: string[]) => void;
  onBulkDelete: (ids: string[]) => void;
  onOpenUpload: () => void;
}

const HEALTH_LABELS: Record<HealthFilterKey, string> = {
  all: 'All Health States',
  unbacked: 'Pending Cloud Backup',
  missing_caption: 'Missing Captions',
  untagged: 'Untagged Items',
  unrecognized_face: 'Unidentified Faces',
  unassigned_album: 'Unassigned Album',
};

export function MemoriesView({
  memories,
  allMemoriesCount,
  albums,
  people,
  filters,
  onChangeFilters,
  onResetFilters,
  displayMode,
  onChangeDisplayMode,
  onOpenMemory,
  onToggleFavorite,
  onBulkFavorite,
  onBulkAssignAlbum,
  onBulkAddTag,
  onBulkMarkSynced,
  onBulkDelete,
  onOpenUpload,
}: MemoriesViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkAlbum, setBulkAlbum] = useState('');

  const albumMap = new Map(albums.map((a) => [a.id, a.title]));
  const visibleIds = memories.map((m) => m.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleIds);
    }
  };

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.mediaType !== 'all' ||
    filters.albumId !== 'all' ||
    filters.personId !== 'all' ||
    filters.tag !== 'all' ||
    filters.healthFilter !== 'all';

  const groupedTimeline = memories.reduce<Array<{ month: string; items: Memory[] }>>((acc, item) => {
    const dt = item.capturedAt ? new Date(`${item.capturedAt}T00:00:00`) : null;
    const label =
      dt && !Number.isNaN(dt.getTime())
        ? dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'Undated';
    const last = acc[acc.length - 1];
    if (last && last.month === label) {
      last.items.push(item);
    } else {
      acc.push({ month: label, items: [item] });
    }
    return acc;
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Memories Library
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            Showing {memories.length} of {allMemoriesCount} archived items
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 self-start dark:border-slate-800 dark:bg-[#111827]">
          {(
            [
              { id: 'grid', label: 'Grid', icon: Grid },
              { id: 'table', label: 'Table', icon: List },
              { id: 'timeline', label: 'Timeline', icon: Clock },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeDisplayMode(mode.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  displayMode === mode.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onChangeFilters({ search: e.target.value })}
              placeholder="Search titles, locations, tags, people, or cameras…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#60A5FA]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by media type"
              value={filters.mediaType}
              onChange={(e) => onChangeFilters({ mediaType: e.target.value as FilterState['mediaType'] })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All Media</option>
              <option value="photo">Photos Only</option>
              <option value="video">Videos &amp; Reels</option>
              <option value="favorites">Favorites</option>
            </select>

            <select
              aria-label="Filter by album"
              value={filters.albumId}
              onChange={(e) => onChangeFilters({ albumId: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All Albums</option>
              <option value="__none__">Unassigned</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by person"
              value={filters.personId}
              onChange={(e) => onChangeFilters({ personId: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All People</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by health issue"
              value={filters.healthFilter}
              onChange={(e) => onChangeFilters({ healthFilter: e.target.value as HealthFilterKey })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              {Object.entries(HEALTH_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort memories"
              value={filters.sortBy}
              onChange={(e) => onChangeFilters({ sortBy: e.target.value as FilterState['sortBy'] })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="title">Title A–Z</option>
              <option value="size">Largest Size</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:text-[#1E40AF] dark:text-slate-300 dark:hover:text-[#93C5FD]"
            >
              {allSelected ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              {allSelected ? 'Clear selection' : `Select all (${memories.length})`}
            </button>
            {filters.tag !== 'all' && (
              <span className="inline-flex items-center gap-1 text-[#1E40AF] dark:text-[#93C5FD]">
                Tag: #{filters.tag}
                <button
                  type="button"
                  onClick={() => onChangeFilters({ tag: 'all' })}
                  aria-label="Clear tag filter"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#1E40AF]/25 bg-[#1E40AF]/[0.06] px-4 py-3 dark:border-[#60A5FA]/30 dark:bg-[#3B82F6]/10">
          <span className="text-sm font-semibold text-[#1E40AF] dark:text-[#93C5FD] tabular-nums">
            {selectedIds.length} selected
          </span>

          <button
            type="button"
            onClick={() => {
              onBulkFavorite(selectedIds, true);
              setSelectedIds([]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Heart className="h-3.5 w-3.5" />
            Star
          </button>

          <button
            type="button"
            onClick={() => {
              onBulkMarkSynced(selectedIds);
              setSelectedIds([]);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Cloud className="h-3.5 w-3.5" />
            Mark Synced
          </button>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Bulk assign album"
              value={bulkAlbum}
              onChange={(e) => setBulkAlbum(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Assign album…</option>
              <option value="__none__">Unassigned</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
            {bulkAlbum && (
              <button
                type="button"
                onClick={() => {
                  onBulkAssignAlbum(selectedIds, bulkAlbum === '__none__' ? null : bulkAlbum);
                  setBulkAlbum('');
                  setSelectedIds([]);
                }}
                className="rounded-lg bg-[#1E40AF] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                Apply
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder="Add tag…"
              className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
            {bulkTag.trim() && (
              <button
                type="button"
                onClick={() => {
                  onBulkAddTag(selectedIds, bulkTag);
                  setBulkTag('');
                  setSelectedIds([]);
                }}
                className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900"
              >
                Add
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onBulkDelete(selectedIds);
              setSelectedIds([]);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        </div>
      )}

      {/* Empty State */}
      {memories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-[#111827]">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No memories match the active filters.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Try clearing your search query or add a new memory to the archive.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Reset filters
              </button>
            )}
            <button
              type="button"
              onClick={onOpenUpload}
              className="rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
            >
              Add Memory
            </button>
          </div>
        </div>
      ) : displayMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {memories.map((m) => {
            const selected = selectedIds.includes(m.id);
            return (
              <article
                key={m.id}
                className={`group overflow-hidden rounded-xl border bg-white transition-colors dark:bg-[#111827] ${
                  selected
                    ? 'border-[#1E40AF] dark:border-[#60A5FA]'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                }`}
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onOpenMemory(m)}
                    className="block w-full text-left"
                  >
                    <MemoryMedia
                      memory={m}
                      className="aspect-[4/3] w-full group-hover:[&_img]:scale-[1.03]"
                      autoCycleReel={false}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSelect(m.id)}
                    aria-label={`Select ${m.title}`}
                    className="absolute top-2.5 left-2.5 flex h-7 w-7 items-center justify-center rounded-md bg-slate-950/60 text-white backdrop-blur-sm transition-colors hover:bg-slate-950/80"
                  >
                    {selected ? <CheckSquare className="h-4 w-4 text-[#93C5FD]" /> : <Square className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(m.id)}
                    aria-label={m.isFavorite ? 'Remove from favorites' : 'Mark as favorite'}
                    className="absolute top-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-md bg-slate-950/60 text-white backdrop-blur-sm transition-colors hover:bg-slate-950/80"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${m.isFavorite ? 'fill-rose-400 text-rose-400' : ''}`}
                    />
                  </button>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenMemory(m)}
                      className="text-left text-[15px] font-semibold text-slate-900 hover:text-[#1E40AF] dark:text-slate-100 dark:hover:text-[#93C5FD] truncate"
                    >
                      {m.title}
                    </button>
                    <span
                      title={m.cloudSynced ? 'Synced to cloud' : 'Local only'}
                      className={`shrink-0 mt-0.5 ${
                        m.cloudSynced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {m.cloudSynced ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {m.caption || 'No caption yet.'}
                  </p>
                  <div className="pt-1 flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span className="truncate">
                      {formatShortDate(m.capturedAt)} · {m.albumId ? albumMap.get(m.albumId) || 'Album' : 'Unassigned'}
                    </span>
                    <span className="font-mono shrink-0">{formatBytes(m.sizeBytes)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : displayMode === 'table' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="w-10 px-4 py-3">
                  <button type="button" onClick={toggleSelectAll} aria-label="Select all rows">
                    {allSelected ? <CheckSquare className="h-4 w-4 text-[#1E40AF] dark:text-[#60A5FA]" /> : <Square className="h-4 w-4" />}
                  </button>
                </th>
                <th className="px-3 py-3">Memory</th>
                <th className="px-3 py-3">Album</th>
                <th className="px-3 py-3">Captured</th>
                <th className="px-3 py-3">Faces</th>
                <th className="px-3 py-3">Sync</th>
                <th className="px-4 py-3 text-right">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {memories.map((m) => {
                const selected = selectedIds.includes(m.id);
                return (
                  <tr
                    key={m.id}
                    className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                      selected ? 'bg-[#1E40AF]/[0.04] dark:bg-[#3B82F6]/10' : ''
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => toggleSelect(m.id)} aria-label={`Select ${m.title}`}>
                        {selected ? <CheckSquare className="h-4 w-4 text-[#1E40AF] dark:text-[#60A5FA]" /> : <Square className="h-4 w-4 text-slate-400" />}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenMemory(m)}
                        className="flex items-center gap-3 text-left min-w-0"
                      >
                        <MemoryMedia memory={m} className="h-10 w-14 rounded-md shrink-0" showBadge={false} />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[240px]">
                            {m.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
                            {m.location || m.mediaType}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                      {m.albumId ? albumMap.get(m.albumId) || '—' : 'Unassigned'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatShortDate(m.capturedAt)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {m.faces.length}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium">
                      <span
                        className={
                          m.cloudSynced
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {m.cloudSynced ? 'Synced' : 'Local'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatBytes(m.sizeBytes)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedTimeline.map((group) => (
            <section key={group.month} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {group.month}
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {group.items.length} items
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {group.items.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenMemory(m)}
                    className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
                  >
                    <MemoryMedia memory={m} className="h-20 w-24 rounded-lg shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {m.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {formatShortDate(m.capturedAt)} · {m.location || 'No location'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {m.caption || 'No caption yet.'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
