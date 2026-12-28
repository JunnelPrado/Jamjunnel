import { useState } from 'react';
import { X } from 'lucide-react';
import {
  registerWithEmail,
  signInWithEmail,
  signInWithGooglePopup,
} from '../lib/firebase';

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
    return `This domain (${host}) is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains, or sign in with Email & Password below.`;
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up blocked by browser. Allow pop-ups for this site or use Email & Password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & Password sign-in is not enabled on this Firebase project. Use Continue with Google above.';
  }
  return message || 'Authentication failed.';
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const user =
        mode === 'signin'
          ? await signInWithEmail(email, password)
          : await registerWithEmail(email, password);
      onSuccess(`Signed in as ${user.email}`);
      onClose();
    } catch (err: unknown) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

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
              {mode === 'signin' ? 'Sign In' : 'Create Account'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Admins manage the main archive. Other Gmail accounts get their own private memories space.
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
          Continue with Google
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
          <span className="px-3 text-[11px] uppercase tracking-[0.08em] text-slate-400">or</span>
          <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="name@example.com"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="At least 6 characters"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#1E40AF] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60 dark:bg-[#2563EB]"
          >
            {busy ? 'Signing in…' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-500 dark:text-slate-400">
          {mode === 'signin' ? (
            <>
              Need an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
              >
                Register
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className="font-medium text-[#1E40AF] hover:underline dark:text-[#60A5FA]"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
