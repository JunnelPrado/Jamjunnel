import { useEffect, useState } from 'react';
import {
  Download,
  FolderKanban,
  HardDriveUpload,
  Images,
  LayoutDashboard,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Users,
  Wand2,
} from 'lucide-react';
import type { Memory, NavView } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  memories: Memory[];
  isDark: boolean;
  onNavigate: (view: NavView) => void;
  onToggleTheme: () => void;
  onOpenCustomizer: () => void;
  onOpenUpload: () => void;
  onExportCsv: () => void;
  onOpenMemory: (memory: Memory) => void;
}

export function CommandPalette({
  open,
  onClose,
  memories,
  isDark,
  onNavigate,
  onToggleTheme,
  onOpenCustomizer,
  onOpenUpload,
  onExportCsv,
  onOpenMemory,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const actions = [
    { id: 'nav_dash', label: 'Go to Overview & Analytics', icon: LayoutDashboard, run: () => onNavigate('dashboard') },
    { id: 'nav_studio', label: 'Open Creative Studio (Collage & Music)', icon: Wand2, run: () => onNavigate('studio') },
    { id: 'nav_mem', label: 'Go to Memories Library', icon: Images, run: () => onNavigate('memories') },
    { id: 'nav_alb', label: 'Go to Albums', icon: FolderKanban, run: () => onNavigate('albums') },
    { id: 'nav_ppl', label: 'Go to People & Recognition', icon: Users, run: () => onNavigate('people') },
    { id: 'nav_acc', label: 'Go to Backup & Access', icon: ShieldCheck, run: () => onNavigate('access') },
    { id: 'act_upload', label: 'Add New Memory', icon: HardDriveUpload, run: onOpenUpload },
    { id: 'act_widgets', label: 'Customize Dashboard Widgets', icon: SlidersHorizontal, run: onOpenCustomizer },
    { id: 'act_theme', label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode', icon: isDark ? Sun : Moon, run: onToggleTheme },
    { id: 'act_csv', label: 'Export CSV Analytics Report', icon: Download, run: onExportCsv },
  ].filter((a) => !q || a.label.toLowerCase().includes(q));

  const matchedMemories = q
    ? memories
        .filter((m) =>
          `${m.title} ${m.location} ${m.tags.join(' ')}`.toLowerCase().includes(q)
        )
        .slice(0, 5)
    : memories.slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <button
        type="button"
        aria-label="Close command palette"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] animate-fade-in"
      />
      <div
        role="dialog"
        aria-label="Quick search and commands"
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, action, or memory…"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 dark:border-slate-700">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {actions.length > 0 && (
            <div>
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Actions
              </div>
              {actions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      act.run();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchedMemories.length > 0 && (
            <div>
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Memories
              </div>
              {matchedMemories.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMemory(m);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <span className="truncate text-slate-800 dark:text-slate-100">{m.title}</span>
                  <span className="shrink-0 text-xs text-slate-400">{m.location}</span>
                </button>
              ))}
            </div>
          )}

          {actions.length === 0 && matchedMemories.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching commands or memories.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
