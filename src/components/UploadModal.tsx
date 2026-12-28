import { useState } from 'react';
import { HardDriveUpload, X } from 'lucide-react';
import type { Album, Memory, Person } from '../types';
import {
  compressImageToDataUrl,
  extractVideoPoster,
  saveMediaBlob,
  saveThumbnail,
} from '../lib/mediaVault';
import { makeId, normalizeTags, simpleChecksum } from '../utils/archive';

import { MAX_CLOUD_VIDEO_BYTES } from '../lib/firebase';

interface UploadModalProps {
  open: boolean;
  albums: Album[];
  people: Person[];
  privateMode?: boolean;
  onClose: () => void;
  onCreated: (memory: Memory, thumbDataUrl?: string, videoFile?: File) => void | Promise<void>;
}

export function UploadModal({
  open,
  albums,
  people,
  privateMode = false,
  onClose,
  onCreated,
}: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [mood, setMood] = useState('Warm');
  const [capturedAt, setCapturedAt] = useState(new Date().toISOString().slice(0, 10));
  const [albumId, setAlbumId] = useState(albums[0]?.id || '');
  const [tagsText, setTagsText] = useState('');
  const [personIds, setPersonIds] = useState<string[]>(
    privateMode ? [] : people.slice(0, 2).map((p) => p.id)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const togglePerson = (id: string) => {
    setPersonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !file) {
      setError('Provide a title or select a photo/video file.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = makeId('mem');
      const isVideo = file?.type.startsWith('video/') || false;
      let width = 1600;
      let height = 1200;
      let durationSec = 0;
      let dataUrl = '';

      if (file) {
        if (isVideo) {
          const poster = await extractVideoPoster(file);
          dataUrl = poster.dataUrl;
          width = poster.width;
          height = poster.height;
          durationSec = poster.durationSec;
        } else {
          let img = await compressImageToDataUrl(file, 960, 0.72);
          if (img.dataUrl.length > 740000) {
            img = await compressImageToDataUrl(file, 720, 0.62);
          }
          dataUrl = img.dataUrl;
          width = img.width;
          height = img.height;
        }
        await saveMediaBlob(id, file);
        await saveThumbnail(id, dataUrl);
      }

      const willUploadVideoChunks = Boolean(
        file && isVideo && !privateMode && file.size <= MAX_CLOUD_VIDEO_BYTES
      );

      const memory: Memory = {
        id,
        title: title.trim() || file?.name.replace(/\.[^.]+$/, '') || 'Untitled Memory',
        caption: caption.trim(),
        mediaType: isVideo ? 'video' : 'photo',
        mimeType: file?.type || 'image/jpeg',
        capturedAt,
        location: location.trim(),
        mood,
        albumId: privateMode ? null : albumId || null,
        tags: normalizeTags(tagsText.split(',')),
        personIds: privateMode ? [] : personIds,
        faces: [],
        isFavorite: false,
        durationSec,
        sizeBytes: file?.size || 1250000,
        width,
        height,
        assetKey: privateMode ? `vault:${id}` : `cloud:${id}`,
        hasCloudThumb: Boolean(dataUrl),
        hasCloudVideoChunks: willUploadVideoChunks,
        cloudVideoChunkCount: 0,
        cloudSynced: false,
        checksum: simpleChecksum(`${id}:${title}:${file?.size || 0}`),
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };

      await onCreated(
        memory,
        dataUrl || undefined,
        isVideo && file && !privateMode ? file : undefined
      );
      setFile(null);
      setTitle('');
      setCaption('');
      setLocation('');
      setTagsText('');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save memory.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close upload dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] animate-fade-in"
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
              {privateMode ? 'Post to Your Gallery' : 'Add & Publish Memory'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {privateMode
                ? 'Shows inside your Gallery when signed in with this Gmail account only. It will not appear on the main public page or in other accounts.'
                : 'Published to the archive and visible on the main public webpage.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition-colors hover:border-[#1E40AF] dark:border-slate-700 dark:bg-slate-900/60 dark:hover:border-[#60A5FA]">
          <HardDriveUpload className="h-5 w-5 text-slate-400" />
          <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {file ? file.name : 'Choose a photo or video file'}
          </div>
          <div className="text-xs text-slate-400">
            {privateMode
              ? 'Stored privately in your account and displayed only in your Gallery.'
              : 'Stored securely with automatic preview generation.'}
          </div>
          <input
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>

        {file && file.type.startsWith('video/') && !privateMode && file.size > MAX_CLOUD_VIDEO_BYTES && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            This video is over 4 MB, so only its poster image will sync to other devices. Trim or compress videos under 4 MB for full cross-device playback.
          </p>
        )}

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Late Afternoon Harbor Walk"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Captured Date
            </label>
            <input
              type="date"
              value={capturedAt}
              onChange={(e) => setCapturedAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          {!privateMode && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Album
              </label>
              <select
                value={albumId}
                onChange={(e) => setAlbumId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Unassigned</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Location
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City or landmark"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className={privateMode ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Mood
            </label>
            <input
              type="text"
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Caption
          </label>
          <textarea
            rows={2}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Brief story behind this moment…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            Tags (comma separated)
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="travel, sunset, candid"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        {!privateMode && (
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Featured People
            </div>
            <div className="flex flex-wrap gap-2">
              {people.map((p) => {
                const active = personIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePerson(p.id)}
                    className={`rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
          >
            {saving
              ? 'Saving…'
              : privateMode
              ? 'Post Privately'
              : 'Publish Memory'}
          </button>
        </div>
      </form>
    </div>
  );
}
