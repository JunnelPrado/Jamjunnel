import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  HolidayCalendarEntry,
  HolidayConfig,
  HolidayMovableRule,
  HolidayStickerType,
} from '../types';
import {
  HOLIDAY_STICKERS,
  cloneDefaultCalendarHolidays,
  getCalendarSchedule,
  normalizeHolidayConfig,
  resolveActiveHolidayGreeting,
} from '../utils/holiday';
import { makeId } from '../utils/archive';
import { HolidayStickerArt } from './HolidayStickerArt';

interface HolidayAdminViewProps {
  config: HolidayConfig;
  isAuthorizedAdmin: boolean;
  onSave: (next: HolidayConfig) => Promise<void>;
  onOpenLogin: () => void;
  onViewPublicSite: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const SHORT_MD_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
});

type QuarterFilter = 'all' | 'active' | 'q1' | 'q2' | 'q3' | 'q4';

export function HolidayAdminView({
  config,
  isAuthorizedAdmin,
  onSave,
  onOpenLogin,
  onViewPublicSite,
}: HolidayAdminViewProps) {
  const [draft, setDraft] = useState<HolidayConfig>(() => normalizeHolidayConfig(config));
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<QuarterFilter>('all');
  const [editing, setEditing] = useState<HolidayCalendarEntry | null>(null);
  const [isNewEntry, setIsNewEntry] = useState(false);

  useEffect(() => {
    setDraft(normalizeHolidayConfig(config));
  }, [config]);

  const schedule = useMemo(
    () => getCalendarSchedule(draft.calendarEntries || [], new Date()),
    [draft.calendarEntries]
  );

  const activePreview = useMemo(
    () => resolveActiveHolidayGreeting(draft, new Date()),
    [draft]
  );

  const nextUpcoming = useMemo(
    () => schedule.find((item) => item.entry.enabled && item.daysUntil >= 0) || null,
    [schedule]
  );

  const filteredSchedule = useMemo(() => {
    return schedule.filter((item) => {
      const m = item.nextDate.getMonth() + 1;
      if (filter === 'active') return item.isActiveNow;
      if (filter === 'q1') return m >= 1 && m <= 3;
      if (filter === 'q2') return m >= 4 && m <= 6;
      if (filter === 'q3') return m >= 7 && m <= 9;
      if (filter === 'q4') return m >= 10 && m <= 12;
      return true;
    });
  }, [schedule, filter]);

  const handleSaveAll = async () => {
    setError(null);
    if (!isAuthorizedAdmin) {
      onOpenLogin();
      return;
    }
    const greeting = draft.greeting.trim();
    const about = draft.about.trim();
    if (!draft.autoByCalendar && (!greeting || !about)) {
      setError('Enter both a greeting headline and what the holiday is about for manual mode.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...draft,
        seasonLabel: draft.seasonLabel.trim().slice(0, 100),
        greeting: (greeting || 'Season Greetings').slice(0, 160),
        about: (about || 'Celebrating seasonal traditions together.').slice(0, 1200),
        updatedAtMs: Date.now(),
      });
      setSavedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save holiday calendar.');
    } finally {
      setSaving(false);
    }
  };

  const toggleEntryEnabled = (id: string) => {
    setSavedAt(null);
    setDraft((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.map((h) =>
        h.id === id ? { ...h, enabled: !h.enabled } : h
      ),
    }));
  };

  const deleteCustomEntry = (id: string) => {
    setSavedAt(null);
    setDraft((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.filter((h) => h.id !== id),
    }));
  };

  const openAddModal = () => {
    const now = new Date();
    setIsNewEntry(true);
    setEditing({
      id: makeId('hol'),
      name: '',
      month: now.getMonth() + 1,
      day: now.getDate(),
      windowBefore: 2,
      windowAfter: 1,
      stickerId: 'gift',
      seasonLabel: 'Special Celebration',
      greeting: '',
      about: '',
      enabled: true,
      movableRule: 'fixed',
      isCustom: true,
    });
  };

  const openEditModal = (entry: HolidayCalendarEntry) => {
    setIsNewEntry(false);
    setEditing({ ...entry });
  };

  const saveEditingEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name.trim() || !editing.greeting.trim() || !editing.about.trim()) {
      setError('Holiday name, greeting headline, and about description are all required.');
      return;
    }
    setError(null);
    setSavedAt(null);
    const cleaned: HolidayCalendarEntry = {
      ...editing,
      name: editing.name.trim().slice(0, 80),
      seasonLabel: editing.seasonLabel.trim().slice(0, 80) || editing.name.trim().slice(0, 80),
      greeting: editing.greeting.trim().slice(0, 140),
      about: editing.about.trim().slice(0, 600),
      month: Math.max(1, Math.min(12, Math.round(editing.month))),
      day: Math.max(1, Math.min(31, Math.round(editing.day))),
      windowBefore: Math.max(0, Math.min(30, Math.round(editing.windowBefore))),
      windowAfter: Math.max(0, Math.min(14, Math.round(editing.windowAfter))),
    };
    setDraft((prev) => ({
      ...prev,
      calendarEntries: isNewEntry
        ? [...prev.calendarEntries, cleaned]
        : prev.calendarEntries.map((h) => (h.id === cleaned.id ? cleaned : h)),
    }));
    setEditing(null);
  };

  const handleResetDefaults = () => {
    setSavedAt(null);
    setDraft((prev) => ({
      ...prev,
      autoByCalendar: true,
      calendarEntries: cloneDefaultCalendarHolidays(),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Holiday Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage all seasonal holidays across the year. Active greetings post automatically on the main public webpage only—never on the Admin Console or non-admin Gmail pages.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onViewPublicSite}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview Main Page</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving…' : 'Save & Publish'}</span>
          </button>
        </div>
      </div>

      {!isAuthorizedAdmin && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span>Sign in with an authorized administrator account to save holiday calendar changes.</span>
          <button
            type="button"
            onClick={onOpenLogin}
            className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700 shrink-0 self-start sm:self-auto"
          >
            Admin Sign In
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}

      {savedAt && (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Check className="h-3.5 w-3.5" />
          <span>Calendar saved and synced live to all devices and browsers.</span>
        </div>
      )}

      {/* Top Settings + Live Today Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 cursor-pointer hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Main Page On
              </span>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => {
                  setSavedAt(null);
                  setDraft((prev) => ({ ...prev, enabled: e.target.checked }));
                }}
                className="h-4 w-4 rounded border-slate-300 text-[#1E40AF] focus:ring-[#1E40AF]"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Show holiday sticker and banner publicly.
            </p>
          </label>

          <label className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 cursor-pointer hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Auto Calendar
              </span>
              <input
                type="checkbox"
                checked={draft.autoByCalendar}
                onChange={(e) => {
                  setSavedAt(null);
                  setDraft((prev) => ({ ...prev, autoByCalendar: e.target.checked }));
                }}
                className="h-4 w-4 rounded border-slate-300 text-[#1E40AF] focus:ring-[#1E40AF]"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Automatically post the active seasonal holiday.
            </p>
          </label>

          <label className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 cursor-pointer hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:hover:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Glide Effects
              </span>
              <input
                type="checkbox"
                checked={draft.snowEnabled}
                onChange={(e) => {
                  setSavedAt(null);
                  setDraft((prev) => ({ ...prev, snowEnabled: e.target.checked }));
                }}
                className="h-4 w-4 rounded border-slate-300 text-[#1E40AF] focus:ring-[#1E40AF]"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Season-matched drifting animations on the main page.
            </p>
          </label>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Posting Today on Main Page
            </span>
            {activePreview && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {activePreview.isAuto ? 'Auto' : 'Manual'}
              </span>
            )}
          </div>
          {activePreview ? (
            <div className="flex items-start gap-3">
              <HolidayStickerArt id={activePreview.stickerId} className="h-11 w-11 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  {activePreview.seasonLabel}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                  {activePreview.greeting}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                  {activePreview.about}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              <EyeOff className="h-4 w-4 shrink-0" />
              <span>
                {draft.enabled
                  ? nextUpcoming
                    ? `No holiday window active today. Next automatic post: ${nextUpcoming.entry.name} (${SHORT_DATE_FMT.format(nextUpcoming.nextDate)}).`
                    : 'No enabled holidays scheduled.'
                  : 'Holiday greetings are currently turned off on the main page.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Manual Override Form when Auto Calendar is OFF */}
      {!draft.autoByCalendar && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#0F172A]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Manual Greeting Override
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
            {HOLIDAY_STICKERS.map((s) => {
              const selected = draft.stickerId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  title={`${s.shortLabel} — ${s.seasonTag}`}
                  onClick={() => {
                    setSavedAt(null);
                    setDraft((prev) => ({ ...prev, stickerId: s.id as HolidayStickerType }));
                  }}
                  aria-pressed={selected}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition-all ${
                    selected
                      ? 'border-[#1E40AF] bg-[#1E40AF]/5 ring-1 ring-[#1E40AF]/30 dark:border-[#3B82F6] dark:bg-[#3B82F6]/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <HolidayStickerArt id={s.id} className="h-8 w-8" />
                  <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-tight text-center">
                    {s.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={draft.seasonLabel}
              onChange={(e) => {
                setSavedAt(null);
                setDraft((prev) => ({ ...prev, seasonLabel: e.target.value }));
              }}
              placeholder="Season label"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={draft.greeting}
              onChange={(e) => {
                setSavedAt(null);
                setDraft((prev) => ({ ...prev, greeting: e.target.value }));
              }}
              placeholder="Greeting headline"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <textarea
            rows={3}
            value={draft.about}
            onChange={(e) => {
              setSavedAt(null);
              setDraft((prev) => ({ ...prev, about: e.target.value }));
            }}
            placeholder="What this holiday is about"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </section>
      )}

      {/* Full-Year Seasonal Holiday Calendar */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${schedule.length})` },
                { id: 'active', label: 'Active Now' },
                { id: 'q1', label: 'Jan–Mar' },
                { id: 'q2', label: 'Apr–Jun' },
                { id: 'q3', label: 'Jul–Sep' },
                { id: 'q4', label: 'Oct–Dec' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#0F172A] dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Holiday</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200 dark:border-slate-800 dark:bg-[#0F172A] dark:divide-slate-800">
          {filteredSchedule.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No holidays in this filter right now.
            </div>
          ) : (
            filteredSchedule.map(({ entry, nextDate, daysUntil, isActiveNow, windowStart, windowEnd }) => (
              <div
                key={entry.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition-colors ${
                  entry.enabled ? '' : 'opacity-55'
                } ${isActiveNow && draft.autoByCalendar && draft.enabled ? 'bg-amber-50/50 dark:bg-amber-500/5' : ''}`}
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <HolidayStickerArt id={entry.stickerId} className="h-10 w-10 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {entry.name}
                      </span>
                      {isActiveNow && draft.autoByCalendar && draft.enabled && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                          Active Now
                        </span>
                      )}
                      {entry.isCustom && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                          Custom
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {SHORT_DATE_FMT.format(nextDate)}
                      </span>
                      <span>
                        Window: {SHORT_MD_FMT.format(windowStart)} – {SHORT_MD_FMT.format(windowEnd)}
                      </span>
                      {!isActiveNow && daysUntil > 0 && (
                        <span>In {daysUntil} {daysUntil === 1 ? 'day' : 'days'}</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                      <strong>{entry.greeting}</strong> — {entry.about}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleEntryEnabled(entry.id)}
                    aria-pressed={entry.enabled}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      entry.enabled
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                    }`}
                  >
                    {entry.enabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    aria-label={`Edit ${entry.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  {entry.isCustom && (
                    <button
                      type="button"
                      onClick={() => deleteCustomEntry(entry.id)}
                      aria-label={`Delete ${entry.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Edit / Add Holiday Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close holiday editor"
            onClick={() => setEditing(null)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          />
          <form
            onSubmit={saveEditingEntry}
            role="dialog"
            aria-label={isNewEntry ? 'Add Custom Holiday' : `Edit ${editing.name}`}
            className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-[#0F172A]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {isNewEntry ? 'Add Custom Holiday' : `Edit ${editing.name}`}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This holiday will post automatically on the main page during its date window.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Holiday Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={editing.name}
                onChange={(e) => setEditing((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                placeholder="e.g., Anniversary Day"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Date Rule
                </label>
                <select
                  value={editing.movableRule || 'fixed'}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, movableRule: e.target.value as HolidayMovableRule } : prev
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="fixed">Fixed Date</option>
                  <option value="lunar_new_year">Lunar New Year</option>
                  <option value="easter">Easter Sunday</option>
                  <option value="mothers_day">Mother&apos;s Day</option>
                  <option value="fathers_day">Father&apos;s Day</option>
                  <option value="friendship_day">Friendship Day</option>
                  <option value="thanksgiving">Thanksgiving</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Month
                </label>
                <select
                  disabled={(editing.movableRule || 'fixed') !== 'fixed'}
                  value={editing.month}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, month: Number(e.target.value) } : prev))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Day
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  disabled={(editing.movableRule || 'fixed') !== 'fixed'}
                  value={editing.day}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, day: Number(e.target.value) } : prev))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Days Before to Post
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={editing.windowBefore}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, windowBefore: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Days After to Keep
                </label>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={editing.windowAfter}
                  onChange={(e) =>
                    setEditing((prev) =>
                      prev ? { ...prev, windowAfter: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Seasonal Sticker
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {HOLIDAY_STICKERS.map((s) => {
                  const selected = editing.stickerId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      title={`${s.shortLabel} — ${s.seasonTag}`}
                      onClick={() =>
                        setEditing((prev) =>
                          prev
                            ? {
                                ...prev,
                                stickerId: s.id as HolidayStickerType,
                                stickerLocked: true,
                              }
                            : prev
                        )
                      }
                      aria-label={`Use ${s.shortLabel} sticker for ${s.seasonTag}`}
                      aria-pressed={selected}
                      className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-2 transition-all ${
                        selected
                          ? 'border-[#1E40AF] bg-[#1E40AF]/10 ring-1 ring-[#1E40AF]/30 dark:border-[#3B82F6]'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                    >
                      <HolidayStickerArt id={s.id} className="h-7 w-7" />
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 leading-tight text-center">
                        {s.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Season Label
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editing.seasonLabel}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, seasonLabel: e.target.value } : prev))
                  }
                  placeholder="e.g., Season of Love"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Greeting Headline
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={editing.greeting}
                  onChange={(e) =>
                    setEditing((prev) => (prev ? { ...prev, greeting: e.target.value } : prev))
                  }
                  placeholder="e.g., Happy Anniversary!"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                What This Holiday Is About
              </label>
              <textarea
                rows={3}
                required
                maxLength={600}
                value={editing.about}
                onChange={(e) =>
                  setEditing((prev) => (prev ? { ...prev, about: e.target.value } : prev))
                }
                placeholder="Explain what this holiday celebrates…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                {isNewEntry ? 'Add to Calendar' : 'Update Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
