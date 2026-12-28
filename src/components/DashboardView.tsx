import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Download,
  Maximize2,
  Minimize2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type {
  AiInsightsResult,
  Album,
  AnalyticsSnapshot,
  AuditEntry,
  HealthFilterKey,
  Memory,
  TimeRangeKey,
  WidgetConfig,
} from '../types';
import { formatBytes, formatDuration, formatRelativeTime } from '../utils/archive';
import { MemoryMedia } from './MemoryMedia';
import { PersonAvatar } from './PersonAvatar';

interface DashboardViewProps {
  analytics: AnalyticsSnapshot;
  memories: Memory[];
  albums: Album[];
  widgets: WidgetConfig[];
  auditLog: AuditEntry[];
  timeRange: TimeRangeKey;
  onChangeTimeRange: (range: TimeRangeKey) => void;
  isDark: boolean;
  onJumpToHealth: (key: HealthFilterKey) => void;
  onJumpToAlbum: (albumId: string) => void;
  onJumpToTag: (tag: string) => void;
  onJumpToPerson: (personId: string) => void;
  onOpenCustomizer: () => void;
  onReorderWidget: (id: string, dir: 'up' | 'down') => void;
  onToggleWidgetSize: (id: string) => void;
  onRemoveCustomWidget: (id: string) => void;
  onUpdateCustomNote: (id: string, note: string) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onOpenMemory: (memory: Memory) => void;
}

const TIME_OPTIONS: Array<{ key: TimeRangeKey; label: string }> = [
  { key: '3m', label: 'Last 3M' },
  { key: '6m', label: 'Last 6M' },
  { key: 'all', label: 'All Time' },
];

export function DashboardView({
  analytics,
  memories,
  albums,
  widgets,
  auditLog,
  timeRange,
  onChangeTimeRange,
  isDark,
  onJumpToHealth,
  onJumpToAlbum,
  onJumpToTag,
  onJumpToPerson,
  onOpenCustomizer,
  onReorderWidget,
  onToggleWidgetSize,
  onRemoveCustomWidget,
  onUpdateCustomNote,
  onExportCsv,
  onExportJson,
  onOpenMemory,
}: DashboardViewProps) {
  const [aiInsights, setAiInsights] = useState<AiInsightsResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const visibleWidgets = [...widgets]
    .filter((w) => w.visible)
    .sort((a, b) => a.order - b.order);

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
    borderRadius: '8px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  const generateInsights = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const resp = await fetch('/api/ai/admin-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summaryStats: {
            totalMemories: analytics.totalMemories,
            photos: analytics.totalPhotos,
            videos: analytics.totalVideos,
            favoritesPct: analytics.favoritesPct,
            cloudCoveragePct: analytics.cloudCoveragePct,
            faceRecognitionPct: analytics.faceRecognitionPct,
            topTags: analytics.topTags.slice(0, 6),
            albums: analytics.albumDistribution.map((a) => ({ title: a.title, count: a.count })),
            healthIssues: analytics.healthIssues.filter((i) => i.count > 0),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Could not generate insights.');
      setAiInsights(data);
    } catch (err: any) {
      setAiError(err?.message || 'Insights are currently unavailable.');
    } finally {
      setAiLoading(false);
    }
  };

  const renderCustomMetricValue = (w: WidgetConfig): { value: string; subtitle: string } => {
    switch (w.customMetricKey) {
      case 'favorites_pct':
        return {
          value: `${analytics.favoritesPct}%`,
          subtitle: `${analytics.totalFavorites} of ${analytics.totalMemories} memories starred`,
        };
      case 'avg_size_mb':
        return {
          value: `${analytics.avgSizeMb} MB`,
          subtitle: `Across ${formatBytes(analytics.totalBytes)} total storage`,
        };
      case 'video_seconds':
        return {
          value: formatDuration(analytics.totalVideoSeconds),
          subtitle: `${analytics.totalVideos} motion reels & clips`,
        };
      case 'tags_per_item':
        return {
          value: `${analytics.avgTagsPerMemory}`,
          subtitle: `${analytics.uniqueTags} unique tags indexed`,
        };
      case 'face_pct':
        return {
          value: `${analytics.faceRecognitionPct}%`,
          subtitle: `${analytics.identifiedFaces} of ${analytics.totalFaces} detected faces linked`,
        };
      case 'cloud_pct':
      default:
        return {
          value: `${analytics.cloudCoveragePct}%`,
          subtitle: `${analytics.syncedCount} of ${analytics.totalMemories} synced to cloud`,
        };
    }
  };

  const renderWidgetBody = (w: WidgetConfig) => {
    switch (w.type) {
      case 'upload_velocity':
        return (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.monthlySeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="photoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isDark ? '#60A5FA' : '#1E40AF'} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={isDark ? '#60A5FA' : '#1E40AF'} stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="videoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="photos"
                  name="Photos"
                  stroke={isDark ? '#60A5FA' : '#1E40AF'}
                  strokeWidth={2}
                  fill="url(#photoGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="videos"
                  name="Videos & Reels"
                  stroke="#0D9488"
                  strokeWidth={2}
                  fill="url(#videoGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        );

      case 'media_mix':
        return (
          <div className="flex flex-col sm:flex-row items-center gap-6 py-2">
            <div className="h-[190px] w-[190px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.mediaMix}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={82}
                    paddingAngle={3}
                    strokeWidth={0}
                  >
                    {analytics.mediaMix.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={idx === 0 ? (isDark ? '#60A5FA' : '#1E40AF') : '#0D9488'}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 w-full space-y-4">
              {analytics.mediaMix.map((item, idx) => {
                const pct =
                  analytics.totalMemories > 0
                    ? Math.round((item.value / analytics.totalMemories) * 100)
                    : 0;
                return (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                        <span
                          className="h-2.5 w-2.5 rounded-sm"
                          style={{
                            backgroundColor: idx === 0 ? (isDark ? '#60A5FA' : '#1E40AF') : '#0D9488',
                          }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.value} · {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: idx === 0 ? (isDark ? '#60A5FA' : '#1E40AF') : '#0D9488',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>Total runtime</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formatDuration(analytics.totalVideoSeconds)}
                </span>
              </div>
            </div>
          </div>
        );

      case 'album_distribution':
        return (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.albumDistribution}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="title"
                  width={150}
                  tick={{ fill: axisColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar
                  dataKey="count"
                  name="Memories"
                  fill={isDark ? '#60A5FA' : '#1E40AF'}
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry?.id) onJumpToAlbum(String(entry.id));
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        );

      case 'archive_health':
        return (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {analytics.healthIssues.map((issue) => (
              <button
                key={issue.key}
                type="button"
                onClick={() => issue.count > 0 && onJumpToHealth(issue.key)}
                disabled={issue.count === 0}
                className={`flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors ${
                  issue.count > 0
                    ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                    : 'cursor-default opacity-80'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {issue.count === 0 ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        issue.severity === 'alert'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-slate-800 dark:text-slate-100 truncate">
                      {issue.label}
                    </div>
                    <div className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                      {issue.description}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs tabular-nums">
                  <span
                    className={
                      issue.count === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : issue.severity === 'alert'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }
                  >
                    {issue.count}
                  </span>
                  {issue.count > 0 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" />}
                </div>
              </button>
            ))}
          </div>
        );

      case 'top_tags':
        return (
          <div className="space-y-2.5">
            {analytics.topTags.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No tags indexed yet.</p>
            ) : (
              analytics.topTags.slice(0, 7).map((item) => {
                const max = analytics.topTags[0]?.count || 1;
                const width = Math.max(8, Math.round((item.count / max) * 100));
                return (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => onJumpToTag(item.tag)}
                    className="group flex w-full items-center gap-3 text-left"
                  >
                    <span className="w-28 truncate text-[13px] font-medium text-slate-700 group-hover:text-[#1E40AF] dark:text-slate-300 dark:group-hover:text-[#93C5FD]">
                      #{item.tag}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#1E40AF]/80 transition-all group-hover:bg-[#1E40AF] dark:bg-[#60A5FA]/80 dark:group-hover:bg-[#60A5FA]"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                    <span className="w-6 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        );

      case 'people_coverage':
        return (
          <div className="space-y-3">
            {analytics.peopleStats.map((person) => {
              const pct =
                analytics.totalMemories > 0
                  ? Math.round((person.appearances / analytics.totalMemories) * 100)
                  : 0;
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onJumpToPerson(person.id)}
                  className="flex w-full items-center gap-3 rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
                >
                  <PersonAvatar
                    person={person}
                    className="h-10 w-10 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    fallbackClassName="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {person.name}
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {person.appearances} · {pct}%
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#1E40AF] dark:bg-[#60A5FA]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Face recognition accuracy</span>
              <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {analytics.faceRecognitionPct}% ({analytics.identifiedFaces}/{analytics.totalFaces})
              </span>
            </div>
          </div>
        );

      case 'recent_activity':
        return (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[240px] overflow-y-auto pr-1">
            {auditLog.slice(0, 8).map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-slate-800 dark:text-slate-100">
                    {entry.action}
                  </div>
                  <div className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                    {entry.actor} · {entry.detail}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  {formatRelativeTime(entry.timestampMs)}
                </span>
              </div>
            ))}
          </div>
        );

      case 'ai_insights':
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                Review archive coverage, tagging gaps, and curation opportunities using live archive metrics.
              </p>
              <button
                type="button"
                onClick={generateInsights}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E40AF] px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {aiLoading ? 'Analyzing…' : aiInsights ? 'Refresh Insights' : 'Generate Insights'}
              </button>
            </div>

            {aiError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                {aiError}
              </div>
            )}

            {aiInsights ? (
              <div className="space-y-3">
                <div className="text-[15px] font-medium text-slate-900 dark:text-slate-100">
                  {aiInsights.headline}
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  {aiInsights.recommendations.map((rec, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                          {rec.priority} priority
                        </span>
                      </div>
                      <div className="mt-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                        {rec.title}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {rec.action}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onJumpToHealth('unbacked')}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700"
                >
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Cloud Backup Gap
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {analytics.totalMemories - analytics.syncedCount} items
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Pending remote sync in archive
                  </div>
                </button>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Dominant Mood
                  </div>
                  <div className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {analytics.moodDistribution[0]?.mood || '—'}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {analytics.moodDistribution[0]?.count || 0} memories tagged with this mood
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Health Readiness
                  </div>
                  <div className="mt-1 font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {analytics.healthScorePct}%
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Captions, tags, albums, and cloud sync
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case 'custom_metric': {
        const m = renderCustomMetricValue(w);
        return (
          <div className="flex flex-col justify-center py-4">
            <div className="font-mono text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
              {m.value}
            </div>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{m.subtitle}</p>
          </div>
        );
      }

      case 'pinned_album': {
        const album = albums.find((a) => a.id === w.pinnedAlbumId) || albums[0];
        if (!album) {
          return <p className="text-sm text-slate-500 dark:text-slate-400">No album selected.</p>;
        }
        const items = memories.filter((m) => m.albumId === album.id);
        const cover = items.find((m) => m.id === album.coverMemoryId) || items[0];
        return (
          <div className="space-y-3">
            {cover && (
              <button
                type="button"
                onClick={() => onOpenMemory(cover)}
                className="block w-full overflow-hidden rounded-lg"
              >
                <MemoryMedia memory={cover} className="h-36 w-full" showBadge />
              </button>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {album.title}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {album.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToAlbum(album.id)}
                className="shrink-0 text-xs font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
              >
                Open ({items.length})
              </button>
            </div>
          </div>
        );
      }

      case 'custom_note':
        return (
          <textarea
            value={w.customNote || ''}
            onChange={(e) => onUpdateCustomNote(w.id, e.target.value)}
            placeholder="Write an editorial reminder, curation checklist, or release note…"
            rows={4}
            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#60A5FA]"
          />
        );

      default:
        return null;
    }
  };

  const isCustom = (w: WidgetConfig) =>
    w.type === 'custom_note' || w.type === 'custom_metric' || w.type === 'pinned_album';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Archive Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {analytics.totalMemories} memories · {albums.length} albums · {analytics.peopleStats.length} profiles
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Analytics time range"
            className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-[#111827]"
          >
            {TIME_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChangeTimeRange(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  timeRange === opt.key
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      {/* Key Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
        <div className="bg-white p-4 sm:p-5 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Memories</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {analytics.totalMemories}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.totalPhotos} photos · {analytics.totalVideos} video
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Archive Footprint</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatBytes(analytics.totalBytes)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.avgSizeMb} MB avg per item
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Cloud Coverage</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {analytics.cloudCoveragePct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.syncedCount} synced · {analytics.totalMemories - analytics.syncedCount} pending
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 dark:bg-[#111827]">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Health Readiness</div>
          <div className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {analytics.healthScorePct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.faceRecognitionPct}% faces linked · {analytics.favoritesPct}% starred
          </div>
        </div>
      </div>

      {/* Customizable Widget Board */}
      {visibleWidgets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            All dashboard widgets are currently hidden.
          </p>
          <button
            type="button"
            onClick={onOpenCustomizer}
            className="mt-4 inline-flex items-center rounded-lg bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
          >
            Customize Widgets
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleWidgets.map((w, idx) => (
            <section
              key={w.id}
              data-widget-id={w.id}
              className={`group rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] ${
                w.size === 'wide' ? 'lg:col-span-2' : 'lg:col-span-1'
              }`}
            >
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {w.title}
                </h2>
                <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onReorderWidget(w.id, 'up')}
                    aria-label={`Move ${w.title} up`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === visibleWidgets.length - 1}
                    onClick={() => onReorderWidget(w.id, 'down')}
                    aria-label={`Move ${w.title} down`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleWidgetSize(w.id)}
                    aria-label={w.size === 'wide' ? `Make ${w.title} compact` : `Expand ${w.title}`}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    {w.size === 'wide' ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  {isCustom(w) && (
                    <button
                      type="button"
                      onClick={() => onRemoveCustomWidget(w.id)}
                      aria-label={`Remove ${w.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {renderWidgetBody(w)}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
