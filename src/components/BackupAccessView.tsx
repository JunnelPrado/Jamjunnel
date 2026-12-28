import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  LogOut,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { AuthorizedAdmin, BackupLog } from '../types';
import { formatBytes, formatRelativeTime } from '../utils/archive';
import { PRIMARY_OWNER_EMAIL } from '../lib/firebase';

interface BackupAccessViewProps {
  userEmail: string | null;
  isAuthorizedAdmin: boolean;
  syncStatus: 'live' | 'local';
  admins: AuthorizedAdmin[];
  backupLogs: BackupLog[];
  memoryCount: number;
  unbackedCount: number;
  busy: boolean;
  onOpenLogin: () => void;
  onSignOut: () => void;
  onPushCloud: () => void;
  onPullCloud: () => void;
  onSyncPublic: () => void;
  onExportJson: () => void;
  onExportCsv: () => void;
  onImportJson: (file: File) => void;
  onAddAdmin: (email: string, name: string) => Promise<void>;
  onRemoveAdmin: (email: string) => Promise<void>;
}

export function BackupAccessView({
  userEmail,
  isAuthorizedAdmin,
  syncStatus,
  admins,
  backupLogs,
  memoryCount,
  unbackedCount,
  busy,
  onOpenLogin,
  onSignOut,
  onPushCloud,
  onPullCloud,
  onSyncPublic,
  onExportJson,
  onExportCsv,
  onImportJson,
  onAddAdmin,
  onRemoveAdmin,
}: BackupAccessViewProps) {
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [dlState, setDlState] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle');
  const [dlMessage, setDlMessage] = useState<string | null>(null);
  const [showFiles, setShowFiles] = useState(false);
  const [htdocsFiles, setHtdocsFiles] = useState<Array<{ name: string; size: number }>>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const fetchArchiveBlob = async (urls: string[]): Promise<Blob> => {
    let lastErr = 'Download request failed.';
    for (const url of urls) {
      try {
        const resp = await fetch(url, { credentials: 'include' });
        if (!resp.ok) {
          lastErr = `HTTP ${resp.status}`;
          continue;
        }
        const b = await resp.blob();
        if (b.size > 0) return b;
      } catch (err: any) {
        lastErr = err?.message || lastErr;
      }
    }
    throw new Error(lastErr);
  };

  const triggerBlobDownload = async (urls: string[], filename: string) => {
    setDlState('downloading');
    setDlMessage(`Preparing ${filename}…`);
    try {
      const blob = await fetchArchiveBlob(urls);
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(objectUrl);
      }, 2000);

      setDlState('done');
      setDlMessage(`Saved ${filename} (${formatBytes(blob.size)}). If your browser blocked the save, tap "Share / Save" below.`);
    } catch (err: any) {
      setDlState('error');
      setDlMessage(`Could not download ${filename}: ${err?.message || 'Blocked by browser'}`);
    }
  };

  const triggerNativeShare = async (urls: string[], filename: string, mimeType: string) => {
    setDlState('downloading');
    setDlMessage(`Preparing ${filename} for Save / Share…`);
    try {
      const blob = await fetchArchiveBlob(urls);
      const file = new File([blob], filename, { type: mimeType });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        setDlState('done');
        setDlMessage(`Shared ${filename} (${formatBytes(blob.size)}).`);
      } else {
        await triggerBlobDownload(urls, filename);
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setDlState('idle');
        setDlMessage(null);
        return;
      }
      setDlState('error');
      setDlMessage(`Share failed: ${err?.message || 'Try Download instead.'}`);
    }
  };

  const toggleFilesList = async () => {
    const next = !showFiles;
    setShowFiles(next);
    if (next && htdocsFiles.length === 0) {
      setFilesLoading(true);
      try {
        const resp = await fetch('/api/htdocs/list', { credentials: 'include' });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.files)) setHtdocsFiles(data.files);
        }
      } catch {
        // leave empty
      } finally {
        setFilesLoading(false);
      }
    }
  };

  const copyTextFile = async (name: string) => {
    try {
      const resp = await fetch(`/api/htdocs/file/${encodeURIComponent(name)}`, {
        credentials: 'include',
      });
      if (!resp.ok) throw new Error('Could not read file.');
      const text = await resp.text();
      await navigator.clipboard.writeText(text);
      setCopiedName(name);
      window.setTimeout(() => setCopiedName(null), 2000);
    } catch {
      setDlState('error');
      setDlMessage(`Could not copy ${name} to clipboard.`);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    try {
      await onAddAdmin(newEmail, newName);
      setNewEmail('');
      setNewName('');
    } catch (err: any) {
      setAdminError(err?.message || 'Could not add administrator.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Backup &amp; Access
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage cloud synchronization, portable exports, and authorized administrators.
        </p>
      </div>

      {/* Account & Cloud Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                Admin Session
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {syncStatus === 'live' ? 'Connected to live cloud database' : 'Using local browser archive'}
              </p>
            </div>
            <ShieldCheck
              className={`h-5 w-5 ${
                userEmail && isAuthorizedAdmin
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
          </div>

          {userEmail ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{userEmail}</div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isAuthorizedAdmin ? 'Authorized Admin — full cloud sync enabled' : 'Signed in as read-only viewer'}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You are browsing the archive console in local preview mode. Sign in with an authorized account to push or pull cloud backups.
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {userEmail ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] dark:bg-[#2563EB]"
              >
                Sign In to Admin Account
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
          <div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
              Cloud Sync &amp; Portable Backups
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {memoryCount} total items · {unbackedCount} awaiting cloud backup
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy || !userEmail}
              onClick={onPushCloud}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E40AF] px-3 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50 dark:bg-[#2563EB]"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Push Private Backup
            </button>
            <button
              type="button"
              disabled={busy || !userEmail}
              onClick={onPullCloud}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CloudDownload className="h-3.5 w-3.5" />
              Restore Backup
            </button>
            <button
              type="button"
              disabled={busy || !isAuthorizedAdmin}
              onClick={onSyncPublic}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Publish Live Archive
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV Report
            </button>
            <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportJson(file);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              disabled={dlState === 'downloading'}
              onClick={() =>
                triggerBlobDownload(['/api/download/htdocs.zip', '/htdocs.zip'], 'htdocs.zip')
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1E40AF]/25 bg-[#1E40AF]/[0.06] px-3 py-2 text-xs font-medium text-[#1E40AF] hover:bg-[#1E40AF]/[0.12] disabled:opacity-60 dark:border-[#60A5FA]/30 dark:bg-[#3B82F6]/15 dark:text-[#93C5FD] dark:hover:bg-[#3B82F6]/25"
            >
              <Download className="h-3.5 w-3.5" />
              {dlState === 'downloading' ? 'Preparing…' : 'Download htdocs.zip'}
            </button>
            <button
              type="button"
              disabled={dlState === 'downloading'}
              onClick={() =>
                triggerNativeShare(
                  ['/api/download/htdocs.zip', '/htdocs.zip'],
                  'htdocs.zip',
                  'application/zip'
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share / Save (Mobile)
            </button>
          </div>

          {dlMessage && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                dlState === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200'
              }`}
            >
              {dlMessage}
            </div>
          )}

          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={toggleFilesList}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {showFiles ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {showFiles ? 'Hide individual htdocs files' : 'Download individual htdocs files (10)'}
            </button>

            {showFiles && (
              <div className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {filesLoading ? (
                  <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                    Loading file list…
                  </div>
                ) : htdocsFiles.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
                    Individual file list unavailable in static preview.
                  </div>
                ) : (
                  htdocsFiles.map((file) => {
                    const isCopyable =
                      file.name === '.htaccess' ||
                      file.name === 'index.html' ||
                      file.name.endsWith('.css');
                    return (
                      <div
                        key={file.name}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 truncate font-mono text-slate-700 dark:text-slate-200">
                          {file.name}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatBytes(file.size)}
                          </span>
                          {isCopyable && (
                            <button
                              type="button"
                              onClick={() => copyTextFile(file.name)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              {copiedName === file.name ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                [`/api/htdocs/file/${encodeURIComponent(file.name)}`],
                                file.name
                              )
                            }
                            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                          >
                            <Download className="h-3 w-3" />
                            Get
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Authorized Admins */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#111827]">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
            Authorized Administrators
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Only listed emails can publish live archive changes or manage backup vaults.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {admins.map((admin) => (
            <div key={admin.email} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {admin.name || admin.email}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {admin.email} · {admin.role === 'owner' ? 'Primary Owner' : 'Admin'}
                </div>
              </div>
              {admin.email !== PRIMARY_OWNER_EMAIL && isAuthorizedAdmin && (
                <button
                  type="button"
                  onClick={() => onRemoveAdmin(admin.email)}
                  aria-label={`Remove ${admin.email}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        {isAuthorizedAdmin && (
          <form onSubmit={handleAddAdmin} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="admin@example.com"
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Display name"
                className="sm:w-44 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-[#1E40AF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Grant Access
              </button>
            </div>
            {adminError && <p className="text-xs text-red-600 dark:text-red-400">{adminError}</p>}
          </form>
        )}
      </section>

      {/* Backup History */}
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
            Backup &amp; Export History
          </h2>
        </div>
        {backupLogs.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
            No backup snapshots or exports recorded yet.
          </div>
        ) : (
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-2.5">Action</th>
                <th className="px-3 py-2.5">Summary</th>
                <th className="px-3 py-2.5 text-right">Records</th>
                <th className="px-5 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {backupLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                  <td className="px-5 py-2.5 font-medium text-slate-800 dark:text-slate-100 capitalize">
                    {log.action.replace('_', ' ')}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                    {log.summary}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {log.memoryCount}m / {log.albumCount}a
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {formatRelativeTime(log.createdAtMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
