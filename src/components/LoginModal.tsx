import { useState } from 'react';
import { X } from 'lucide-react';
import { signInWithGooglePopup } from '../lib/firebase';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function formatAuthError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
  const message = typeof err === 'object' && err && 'message' in err ? String((err as { message?: unknown }).message) : '';
  if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `This domain (${host}) is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up blocked by browser. Please allow pop-ups for this site and try again.';
  }
  return message || 'Google sign-in failed.';
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      const user = await signInWithGooglePopup();
      onSuccess(`Signed in as ${user.email}`);
      onClose();
    } catch (err: unknown) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close sign-in dialog"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] animate-fade-in"
      />
      <div
        role="dialog"
        aria-label="Sign In"
        className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-[#0F172A] animate-modal-in"
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
              Sign In
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Admins manage the main archive. Other Gmail accounts get their own private Gallery and profile.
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

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          {busy ? 'Signing in…' : 'Continue with Google'}
        </button>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
