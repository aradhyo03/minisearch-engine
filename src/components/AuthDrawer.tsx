import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Lock, X } from 'lucide-react';
import type { AuthDrawerMode, AuthUser } from '../types/auth';

interface StoredLocalAccount {
  id: string;
  name: string;
  email: string;
  password: string;
}

const ACCOUNTS_STORAGE_KEY = 'minisearch-local-accounts';

function loadLocalAccounts(): StoredLocalAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: StoredLocalAccount[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function GoogleLogo({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

interface AuthDrawerProps {
  isOpen: boolean;
  initialMode: AuthDrawerMode;
  quotaBlocked: boolean;
  hasPendingAction: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  onOpenGoogleModal: () => void;
}

export function AuthDrawer({
  isOpen,
  initialMode,
  quotaBlocked,
  hasPendingAction,
  onClose,
  onSuccess,
  onOpenGoogleModal,
}: AuthDrawerProps) {
  const [mode, setMode] = useState<AuthDrawerMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    setMode(initialMode);
    setErrorMessage(null);
    isSubmittingRef.current = false;
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const timer = window.setTimeout(() => {
      emailInputRef.current?.focus();
    }, 80);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmittingRef.current) return;
    setErrorMessage(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (mode === 'signup' && name.trim().length < 2) {
      setErrorMessage('Enter your name (at least 2 characters).');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setErrorMessage('Enter a valid email address.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }

    const accounts = loadLocalAccounts();

    if (mode === 'signup') {
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }

      const existing = accounts.find(
        (acc) => acc.email.toLowerCase() === normalizedEmail,
      );
      if (existing) {
        setErrorMessage(
          'An account with this email already exists. Switch to Log In.',
        );
        return;
      }

      isSubmittingRef.current = true;
      try {
        const newAccount: StoredLocalAccount = {
          id: `local-${Date.now()}`,
          name: name.trim(),
          email: normalizedEmail,
          password,
        };
        saveLocalAccounts([...accounts, newAccount]);

        onSuccess({
          id: newAccount.id,
          name: newAccount.name,
          email: newAccount.email,
          provider: 'local',
          signedIn: true,
          signedInAt: new Date().toISOString(),
        });
      } finally {
        isSubmittingRef.current = false;
      }
      return;
    }

    const matched = accounts.find(
      (acc) => acc.email.toLowerCase() === normalizedEmail,
    );
    if (!matched) {
      setErrorMessage(
        'No account found for that email. Create an account or Continue with Google.',
      );
      return;
    }

    if (matched.password !== password) {
      setErrorMessage('Incorrect password for this account.');
      return;
    }

    isSubmittingRef.current = true;
    try {
      onSuccess({
        id: matched.id,
        name: matched.name,
        email: matched.email,
        provider: 'local',
        signedIn: true,
        signedInAt: new Date().toISOString(),
      });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        isOpen
          ? 'pointer-events-auto opacity-100'
          : 'pointer-events-none opacity-0'
      }`}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
      />

      {/* Left-Sliding Drawer Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={
          mode === 'signin'
            ? 'Sign in to MiniSearch'
            : 'Create MiniSearch account'
        }
        className="kestrel-spring fixed inset-y-0 left-0 flex w-full max-w-[420px] flex-col border-r shadow-2xl"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
          transform: isOpen ? 'translateX(0)' : 'translateX(-100%)',
        }}
      >
        {/* Drawer Header */}
        <div
          className="flex h-14 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--kestrel-border)' }}
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
            <span
              className="text-sm font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              MiniSearch Account
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account drawer"
            className="kestrel-btn-glass rounded-[6px] p-1.5 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6">
          {/* Search Limit Prompt */}
          {quotaBlocked && (
            <div
              role="status"
              className="rounded-[7px] border p-3.5"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#EF4444]"
                  aria-hidden="true"
                />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-[#DC2626] dark:text-[#EF4444]">
                    Sign in required to continue searching
                  </p>
                  <p
                    className="mt-1"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    {hasPendingAction
                      ? 'You have reached the guest search limit. Sign in or create an account and your search will run automatically.'
                      : 'You have reached the guest search limit. Sign in or create an account to continue searching without limits.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <h2
              className="text-xl font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {mode === 'signin' ? 'Sign in to continue' : 'Create your account'}
            </h2>
            <p
              className="mt-1 text-xs leading-relaxed"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Sign in to unlock unlimited searches and local corpus analysis in
              your browser.
            </p>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="relative grid grid-cols-2 rounded-[7px] p-0.5"
            style={{
              backgroundColor: 'var(--kestrel-surface-elevated)',
              border: '1px solid var(--kestrel-border)',
            }}
          >
            <span
              aria-hidden="true"
              className="kestrel-spring pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-[5px] bg-[#2563EB]/90"
              style={{
                transform:
                  mode === 'signup' ? 'translateX(100%)' : 'translateX(0%)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.25)',
              }}
            />
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
              }}
              className={`kestrel-tactile relative z-10 rounded-[5px] py-1.5 text-xs font-medium transition-colors ${
                mode === 'signin'
                  ? 'text-white'
                  : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
              }}
              className={`kestrel-tactile relative z-10 rounded-[5px] py-1.5 text-xs font-medium transition-colors ${
                mode === 'signup'
                  ? 'text-white'
                  : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Inline Validation Error */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[6px] border px-3 py-2.5 text-xs text-[#DC2626] dark:text-[#EF4444]"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <AlertCircle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Email / Password Auth Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-name"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-email"
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Email Address
              </label>
              <input
                ref={emailInputRef}
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="auth-password"
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
              />
            </div>

            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="rounded-[6px] border px-3 py-2 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>
            )}

            <button
              type="submit"
              className="kestrel-btn-primary mt-1 flex w-full items-center justify-center gap-2 rounded-[6px] px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <span>
                {mode === 'signin' ? 'Sign In' : 'Create Account'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center py-1">
            <div
              className="w-full border-t"
              style={{ borderColor: 'var(--kestrel-border-subtle)' }}
            />
            <span
              className="shrink-0 px-3 text-[11px] font-medium"
              style={{
                backgroundColor: 'var(--kestrel-bg)',
                color: 'var(--kestrel-text-subtle)',
              }}
            >
              or
            </span>
            <div
              className="w-full border-t"
              style={{ borderColor: 'var(--kestrel-border-subtle)' }}
            />
          </div>

          {/* Continue with Google Button opening GoogleAccountModal */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenGoogleModal();
            }}
            className="kestrel-btn-glass flex w-full items-center justify-center gap-2.5 rounded-[6px] border border-[var(--kestrel-border-strong)] bg-[var(--kestrel-surface-elevated)] px-4 py-2.5 text-xs font-medium text-[var(--kestrel-text)] transition-all duration-150 hover:border-[#2563EB] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <GoogleLogo className="h-[18px] w-[18px] shrink-0" />
            <span>Continue with Google</span>
          </button>
        </div>

        {/* Drawer Footer */}
        <div
          className="border-t px-6 py-3.5 text-xs"
          style={{
            borderColor: 'var(--kestrel-border)',
            color: 'var(--kestrel-text-subtle)',
          }}
        >
          Session and indexed files remain strictly local in your browser.
        </div>
      </aside>
    </div>
  );
}
