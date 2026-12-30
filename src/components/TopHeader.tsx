import {
  Menu,
  Moon,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { NavView } from '../types';

interface TopHeaderProps {
  activeView: NavView;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenPalette: () => void;
  onOpenCustomizer: () => void;
  onOpenMobileMenu: () => void;
  onOpenUpload: () => void;
}

const VIEW_LABELS: Record<NavView, { short: string; full: string }> = {
  dashboard: { short: 'Overview', full: 'Overview & Analytics' },
  studio: { short: 'Studio', full: 'Creative Studio' },
  memories: { short: 'Memories', full: 'Memories Library' },
  albums: { short: 'Albums', full: 'Albums' },
  people: { short: 'People', full: 'People & Recognition' },
  holiday: { short: 'Holidays', full: 'Holiday Calendar' },
  access: { short: 'Access', full: 'Backup & Access' },
};

export function TopHeader({
  activeView,
  isDark,
  onToggleTheme,
  onOpenPalette,
  onOpenCustomizer,
  onOpenMobileMenu,
  onOpenUpload,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-[#0B0F17]/95">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0 -ml-1"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden md:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
            Admin Console
          </span>
          <span className="hidden md:inline text-slate-300 dark:text-slate-700">/</span>
          <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap sm:hidden">
            {VIEW_LABELS[activeView].short}
          </span>
          <span className="hidden sm:inline font-medium text-slate-900 dark:text-slate-100 truncate">
            {VIEW_LABELS[activeView].full}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200 whitespace-nowrap shrink-0"
        >
          <Search className="h-3.5 w-3.5" />
          <span>Search…</span>
          <kbd className="ml-2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Open quick search"
          className="sm:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0"
        >
          <Search className="h-4 w-4" />
        </button>

        {activeView === 'dashboard' && (
          <button
            type="button"
            onClick={onOpenCustomizer}
            aria-label="Customize Widgets"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 md:px-3 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Customize Widgets</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white shrink-0"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenUpload}
          aria-label="Add Memory"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-2.5 sm:px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 sm:hidden" />
          <span className="hidden sm:inline">Add Memory</span>
        </button>
      </div>
    </header>
  );
}
