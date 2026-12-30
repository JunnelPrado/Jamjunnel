import {
  ArrowLeft,
  FolderKanban,
  HardDriveUpload,
  Images,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { NavView } from '../types';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  counts: {
    memories: number;
    albums: number;
    people: number;
    unbacked: number;
  };
  syncStatus: 'live' | 'local';
  userEmail: string | null;
  isAuthorizedAdmin: boolean;
  onOpenLogin: () => void;
  onOpenUpload: () => void;
  onViewPublicSite: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavView;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'studio', label: 'Creative Studio', icon: Wand2 },
  { id: 'memories', label: 'Memories', icon: Images },
  { id: 'albums', label: 'Albums', icon: FolderKanban },
  { id: 'people', label: 'People', icon: Users },
  { id: 'holiday', label: 'Holiday Calendar', icon: Sparkles },
  { id: 'access', label: 'Backup & Access', icon: ShieldCheck },
];

export function Sidebar({
  activeView,
  onSelectView,
  counts,
  syncStatus,
  userEmail,
  isAuthorizedAdmin,
  onOpenLogin,
  onOpenUpload,
  onViewPublicSite,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (view: NavView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const countFor = (id: NavView): number | null => {
    if (id === 'memories') return counts.memories;
    if (id === 'albums') return counts.albums;
    if (id === 'people') return counts.people;
    if (id === 'access' && counts.unbacked > 0) return counts.unbacked;
    return null;
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center min-w-0">
          <div className="min-w-0">
            <div className="font-[family-name:var(--font-display)] text-[16px] font-semibold leading-tight text-slate-900 dark:text-slate-100 truncate">
              Jamaica &amp; Junnel
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Archive Console
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
          Workspace
        </div>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          const count = countFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`group flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E40AF]/10 text-[#1E40AF] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? 'text-[#1E40AF] dark:text-[#60A5FA]'
                      : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {count !== null && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    item.id === 'access'
                      ? 'text-amber-600 dark:text-amber-400'
                      : active
                      ? 'text-[#1E40AF] dark:text-[#93C5FD]'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-5 px-2.5">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenUpload();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            <HardDriveUpload className="h-4 w-4 shrink-0" />
            <span>Add Memory</span>
          </button>
        </div>
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800 shrink-0 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onViewPublicSite();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>View Public Site</span>
        </button>

        <div className="flex items-center justify-between px-2 text-[12px]">
          <span className="text-slate-500 dark:text-slate-400">Sync source</span>
          <span
            className={`font-medium ${
              syncStatus === 'live'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {syncStatus === 'live' ? 'Live Cloud' : 'Local Archive'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onOpenLogin();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 text-left transition-colors hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {userEmail ? userEmail.charAt(0).toUpperCase() : 'G'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-medium text-slate-900 dark:text-slate-100">
              {userEmail ? userEmail.split('@')[0] : 'Read-Only Preview'}
            </div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {userEmail
                ? isAuthorizedAdmin
                  ? 'Authorized Admin'
                  : 'Signed-in Viewer'
                : 'Sign in for cloud sync'}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[248px]">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss navigation backdrop"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px] animate-fade-in"
          />
          <div className="relative z-10 w-[264px] max-w-[82vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
