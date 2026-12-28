import { useState } from 'react';
import { FolderPlus, Sparkles, Trash2, X } from 'lucide-react';
import type { Album, AlbumCategory, Memory } from '../types';
import { formatBytes } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';

interface AlbumsViewProps {
  albums: Album[];
  memories: Memory[];
  onCreateAlbum: (data: { title: string; description: string; category: AlbumCategory }) => void;
  onDeleteAlbum: (id: string) => void;
  onOpenAlbum: (albumId: string) => void;
}

const CATEGORIES: Array<{ value: AlbumCategory; label: string }> = [
  { value: 'travel', label: 'Travel' },
  { value: 'everyday', label: 'Everyday' },
  { value: 'milestones', label: 'Milestones' },
  { value: 'video-reels', label: 'Video Reels' },
];

export function AlbumsView({
  albums,
  memories,
  onCreateAlbum,
  onDeleteAlbum,
  onOpenAlbum,
}: AlbumsViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<AlbumCategory>('travel');
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter an album title.');
      return;
    }
    onCreateAlbum({
      title: title.trim(),
      description: description.trim(),
      category,
    });
    setTitle('');
    setDescription('');
    setCategory('travel');
    setError(null);
    setShowCreate(false);
  };

  const handleSuggest = async () => {
    setSuggesting(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/suggest-album', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memories }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Could not generate suggestion.');
      setTitle(String(data.title || ''));
      setDescription(String(data.description || ''));
      if (['travel', 'everyday', 'milestones', 'video-reels'].includes(data.category)) {
        setCategory(data.category);
      }
      setShowCreate(true);
    } catch (err: any) {
      setError(err?.message || 'Album suggestion is currently unavailable.');
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Albums
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {albums.length} curated chapters organizing {memories.length} memories
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSuggest}
            disabled={suggesting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {suggesting ? 'Thinking…' : 'Suggest Idea'}
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            New Album
          </button>
        </div>
      </div>

      {error && !showCreate && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          {error}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Create Album Chapter
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Album Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Monsoon Road Trips"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AlbumCategory)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the memories gathered here…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
            >
              Save Album
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {albums.map((album) => {
          const items = memories.filter((m) => m.albumId === album.id);
          const cover = items.find((m) => m.id === album.coverMemoryId) || items[0];
          const bytes = items.reduce((s, m) => s + m.sizeBytes, 0);
          return (
            <article
              key={album.id}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
            >
              <button
                type="button"
                onClick={() => onOpenAlbum(album.id)}
                className="block w-full text-left"
              >
                {cover ? (
                  <MemoryMedia
                    memory={cover}
                    className="aspect-[16/9] w-full group-hover:[&_img]:scale-[1.03]"
                    showBadge={false}
                  />
                ) : (
                  <div className="flex aspect-[16/9] w-full items-center justify-center bg-slate-100 text-xs text-slate-400 dark:bg-slate-800">
                    No cover photo yet
                  </div>
                )}
              </button>

              <div className="p-5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400 dark:text-slate-500">
                      {album.category.replace('-', ' ')}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenAlbum(album.id)}
                      className="mt-0.5 text-lg font-semibold text-slate-900 hover:text-[#1E40AF] dark:text-slate-100 dark:hover:text-[#93C5FD] truncate block"
                    >
                      {album.title}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAlbum(album.id)}
                    aria-label={`Delete album ${album.title}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                  {album.description || 'No description provided.'}
                </p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span>{items.length} memories</span>
                  <span>{formatBytes(bytes)}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
