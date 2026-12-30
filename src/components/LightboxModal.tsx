import { useState } from 'react';
import { Eye, EyeOff, Heart, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import type { Album, Memory, Person } from '../types';
import { clampFaceBox, formatBytes, formatShortDate, makeId, normalizeTags } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';

interface LightboxModalProps {
  memory: Memory | null;
  albums: Album[];
  people: Person[];
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Memory>) => void;
  onDelete: (id: string) => void;
  onOpenInStudio?: (memory: Memory) => void;
}

export function LightboxModal({
  memory,
  albums,
  people,
  onClose,
  onUpdate,
  onDelete,
  onOpenInStudio,
}: LightboxModalProps) {
  const [showFaces, setShowFaces] = useState(true);
  const [title, setTitle] = useState(memory?.title || '');
  const [caption, setCaption] = useState(memory?.caption || '');
  const [location, setLocation] = useState(memory?.location || '');
  const [albumId, setAlbumId] = useState(memory?.albumId || '');
  const [tagsText, setTagsText] = useState(memory?.tags.join(', ') || '');
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  if (!memory) return null;

  const handleSave = () => {
    const nextTags = normalizeTags(tagsText.split(','));
    onUpdate(memory.id, {
      title: title.trim() || memory.title,
      caption: caption.trim(),
      location: location.trim(),
      albumId: albumId || null,
      tags: nextTags,
      updatedAtMs: Date.now(),
    });
    setScanMsg('Changes saved to archive.');
  };

  const handleAiAnalyze = async () => {
    setScanning(true);
    setScanMsg(null);
    try {
      const payload: Record<string, any> = {
        mediaType: memory.mediaType,
        existingTitle: memory.title,
        knownPeople: people.map((p) => ({
          id: p.id,
          name: p.name,
          relationship: p.relationship,
          notes: p.notes,
        })),
      };
      if (memory.assetKey?.startsWith('data:')) {
        payload.imageDataUrl = memory.assetKey;
      } else if (memory.assetKey?.startsWith('/assets/aistudio/')) {
        payload.assetPath = memory.assetKey;
      }
      const resp = await fetch('/api/ai/analyze-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Analysis failed.');

      const mergedTags = normalizeTags([...memory.tags, ...(Array.isArray(data.tags) ? data.tags : [])]);
      const faces = Array.isArray(data.detectedFaces)
        ? data.detectedFaces.map((f: any) => ({
            id: makeId('face'),
            box: clampFaceBox(Array.isArray(f.box) ? f.box : [0, 0, 100, 100]),
            personId: f.personId || null,
            label: f.label || 'Unidentified',
            confidence: f.confidence || 'medium',
            expression: f.expression,
            appearanceNote: f.appearanceNote,
          }))
        : memory.faces;

      if (data.suggestedTitle) setTitle(data.suggestedTitle);
      if (data.caption) setCaption(data.caption);
      if (data.locationCue && !location) setLocation(data.locationCue);
      setTagsText(mergedTags.join(', '));

      onUpdate(memory.id, {
        title: data.suggestedTitle || memory.title,
        caption: data.caption || memory.caption,
        mood: data.mood || memory.mood,
        tags: mergedTags,
        aiTags: Array.isArray(data.tags) ? data.tags : memory.aiTags,
        faces,
        updatedAtMs: Date.now(),
      });
      setScanMsg(`AI analysis complete · ${faces.length} faces detected.`);
    } catch (err: any) {
      setScanMsg(err?.message || 'AI analysis is currently unavailable.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close memory inspector"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-label={memory.title}
        className="relative z-10 grid w-full max-w-5xl max-h-[90vh] grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="relative lg:col-span-7 bg-slate-950 flex items-center justify-center min-h-[280px] max-h-[48vh] lg:max-h-[90vh] p-4 sm:p-6 overflow-hidden">
          <div
            className="relative max-h-full max-w-full w-full overflow-hidden rounded-md"
            style={{
              aspectRatio:
                memory.width && memory.height ? `${memory.width} / ${memory.height}` : '16 / 9',
            }}
          >
            <MemoryMedia
              memory={memory}
              className="w-full h-full"
              showBadge={false}
              autoCycleReel
            />
            {showFaces &&
              memory.faces.map((face) => {
                const [ymin, xmin, ymax, xmax] = face.box;
                return (
                  <div
                    key={face.id}
                    style={{
                      top: `${ymin / 10}%`,
                      left: `${xmin / 10}%`,
                      height: `${(ymax - ymin) / 10}%`,
                      width: `${(xmax - xmin) / 10}%`,
                    }}
                    className="pointer-events-none absolute border-2 border-[#60A5FA] rounded-sm"
                  >
                    <span className="absolute -top-6 left-0 rounded bg-[#1E40AF] px-1.5 py-0.5 text-[10px] font-medium text-white whitespace-nowrap">
                      {face.label}
                    </span>
                  </div>
                );
              })}
          </div>
          {memory.faces.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFaces((v) => !v)}
              className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm hover:bg-slate-900"
            >
              {showFaces ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showFaces ? 'Hide faces' : `Show faces (${memory.faces.length})`}
            </button>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col max-h-[42vh] lg:max-h-[90vh] overflow-y-auto p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {formatShortDate(memory.capturedAt)} · {formatBytes(memory.sizeBytes)}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdate(memory.id, { isFavorite: !memory.isFavorite })}
                aria-label="Toggle favorite"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Heart className={`h-4 w-4 ${memory.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Caption
              </label>
              <textarea
                rows={3}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Album
                </label>
                <select
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="">Unassigned</option>
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {memory.exifSummary && (
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                {memory.cameraLabel} · {memory.exifSummary}
              </div>
            )}

            {scanMsg && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {scanMsg}
              </div>
            )}
          </div>

          <div className="mt-auto pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onDelete(memory.id);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenInStudio && memory.mediaType === 'photo' && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenInStudio(memory);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-[#1E40AF] hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-[#93C5FD]"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Edit in Studio
                </button>
              )}
              <button
                type="button"
                onClick={handleAiAnalyze}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {scanning ? 'Scanning…' : 'AI Scan'}
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="rounded-lg bg-[#1E40AF] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
