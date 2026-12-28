import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { Album, WidgetConfig } from '../types';

interface WidgetCustomizerDrawerProps {
  open: boolean;
  onClose: () => void;
  widgets: WidgetConfig[];
  albums: Album[];
  onToggleVisibility: (id: string) => void;
  onToggleSize: (id: string) => void;
  onReorder: (id: string, dir: 'up' | 'down') => void;
  onAddCustomWidget: (widget: Omit<WidgetConfig, 'id' | 'order'>) => void;
  onRemoveCustomWidget: (id: string) => void;
  onResetDefaults: () => void;
}

export function WidgetCustomizerDrawer({
  open,
  onClose,
  widgets,
  albums,
  onToggleVisibility,
  onToggleSize,
  onReorder,
  onAddCustomWidget,
  onRemoveCustomWidget,
  onResetDefaults,
}: WidgetCustomizerDrawerProps) {
  const [newType, setNewType] = useState<'custom_note' | 'custom_metric' | 'pinned_album'>('custom_note');
  const [newTitle, setNewTitle] = useState('');
  const [metricKey, setMetricKey] = useState<NonNullable<WidgetConfig['customMetricKey']>>('favorites_pct');
  const [albumId, setAlbumId] = useState(albums[0]?.id || '');

  if (!open) return null;

  const sorted = [...widgets].sort((a, b) => a.order - b.order);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultTitle =
      newType === 'custom_note'
        ? 'Admin Note'
        : newType === 'custom_metric'
        ? 'Pinned Metric'
        : 'Featured Album';
    onAddCustomWidget({
      type: newType,
      title: newTitle.trim() || defaultTitle,
      visible: true,
      size: 'compact',
      customNote: newType === 'custom_note' ? '' : undefined,
      customMetricKey: newType === 'custom_metric' ? metricKey : undefined,
      pinnedAlbumId: newType === 'pinned_album' ? albumId || albums[0]?.id : undefined,
    });
    setNewTitle('');
  };

  const isCustom = (w: WidgetConfig) =>
    w.type === 'custom_note' || w.type === 'custom_metric' || w.type === 'pinned_album';

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close widget customizer"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] animate-fade-in"
      />
      <aside
        aria-label="Customize dashboard widgets"
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] animate-drawer-right"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Customize Widgets
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show, reorder, resize, or pin custom admin panels.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Active & Hidden Widgets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400 dark:text-slate-500">
                Dashboard Layout
              </span>
              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {sorted.map((w, idx) => (
                <div key={w.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-medium truncate ${
                        w.visible
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 line-through dark:text-slate-500'
                      }`}
                    >
                      {w.title}
                    </div>
                    <div className="text-[11px] text-slate-400 dark:text-slate-500">
                      {w.size === 'wide' ? 'Full width' : 'Half width'}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onReorder(w.id, 'up')}
                      aria-label={`Move ${w.title} up`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sorted.length - 1}
                      onClick={() => onReorder(w.id, 'down')}
                      aria-label={`Move ${w.title} down`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSize(w.id)}
                      aria-label={`Toggle width for ${w.title}`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                    >
                      {w.size === 'wide' ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleVisibility(w.id)}
                      aria-label={w.visible ? `Hide ${w.title}` : `Show ${w.title}`}
                      className={`rounded p-1.5 ${
                        w.visible
                          ? 'text-[#1E40AF] hover:bg-blue-50 dark:text-[#60A5FA] dark:hover:bg-blue-500/15'
                          : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {w.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    {isCustom(w) && (
                      <button
                        type="button"
                        onClick={() => onRemoveCustomWidget(w.id)}
                        aria-label={`Delete ${w.title}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Add Custom Widget */}
          <form
            onSubmit={handleAdd}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500 dark:text-slate-400">
              Add Custom Widget
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Widget Type
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as any)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="custom_note">Editorial Admin Note</option>
                <option value="custom_metric">Pinned KPI Metric</option>
                <option value="pinned_album">Featured Album Spotlight</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Widget Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Weekend Backup Checklist"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {newType === 'custom_metric' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Metric
                </label>
                <select
                  value={metricKey}
                  onChange={(e) => setMetricKey(e.target.value as any)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="favorites_pct">Favorites Ratio (%)</option>
                  <option value="cloud_pct">Cloud Backup Coverage (%)</option>
                  <option value="face_pct">Face Recognition Rate (%)</option>
                  <option value="avg_size_mb">Average File Size (MB)</option>
                  <option value="video_seconds">Total Video Runtime</option>
                  <option value="tags_per_item">Avg Tags per Memory</option>
                </select>
              </div>
            )}

            {newType === 'pinned_album' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Album
                </label>
                <select
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Widget to Dashboard
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
