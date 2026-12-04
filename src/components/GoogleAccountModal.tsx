import { useState } from 'react';
import { ArrowLeft, UserCircle, X } from 'lucide-react';
import type { AuthUser } from '../types/auth';

interface StoredGoogleAccount {
  id: string;
  name: string;
  email: string;
  lastUsedAt: string;
}

const GOOGLE_ACCOUNTS_STORAGE_KEY = 'minisearch-google-accounts';

export function loadGoogleAccounts(): StoredGoogleAccount[] {
  try {
    const raw = window.localStorage.getItem(GOOGLE_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const deduped: StoredGoogleAccount[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.email === 'string'
      ) {
        const key = item.email.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        deduped.push({
          id: item.id,
          name: item.name.trim() || deriveNameFromEmail(key),
          email: key,
          lastUsedAt:
            typeof item.lastUsedAt === 'string'
              ? item.lastUsedAt
              : new Date().toISOString(),
        });
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

export function saveGoogleAccounts(accounts: StoredGoogleAccount[]): void {
  try {
    window.localStorage.setItem(
      GOOGLE_ACCOUNTS_STORAGE_KEY,
      JSON.stringify(accounts),
    );
  } catch {
    // Ignore quota errors
  }
}

function deriveNameFromEmail(email: string): string {
  const localPart = email.split('@')[0] ?? 'Google User';
  const cleaned = localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  return cleaned || 'Google User';
}

export function upsertGoogleAccount(params: {
  externalId?: string;
  name?: string;
  email: string;
}): AuthUser {
  const normalizedEmail = params.email.trim().toLowerCase();
  const resolvedName =
    params.name && params.name.trim().length > 0
      ? params.name.trim()
      : deriveNameFromEmail(normalizedEmail);
  const nowIso = new Date().toISOString();

  const existingAccounts = loadGoogleAccounts();
  const existingIndex = existingAccounts.findIndex(
    (acc) => acc.email.toLowerCase() === normalizedEmail,
  );

  let resolvedId =
    existingIndex >= 0
      ? existingAccounts[existingIndex].id
      : params.externalId
        ? `google-${params.externalId}`
        : `google-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  if (
    existingIndex >= 0 &&
    params.externalId &&
    !resolvedId.startsWith('google-')
  ) {
    resolvedId = `google-${params.externalId}`;
  }

  const nextAccount: StoredGoogleAccount = {
    id: resolvedId,
    name: resolvedName,
    email: normalizedEmail,
    lastUsedAt: nowIso,
  };

  const remaining = existingAccounts.filter(
    (acc) => acc.email.toLowerCase() !== normalizedEmail,
  );
  saveGoogleAccounts([nextAccount, ...remaining]);

  return {
    id: nextAccount.id,
    name: nextAccount.name,
    email: nextAccount.email,
    provider: 'google',
    signedIn: true,
    signedInAt: nowIso,
  };
}

function GoogleLogo({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

interface GoogleAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  onOpenLegal: (type: 'privacy' | 'terms') => void;
}

export function GoogleAccountModal({
  isOpen,
  onClose,
  onSuccess,
  onOpenLegal,
}: GoogleAccountModalProps) {
  const [step, setStep] = useState<'chooser' | 'manual'>('chooser');
  const [inputEmail, setInputEmail] = useState('');
  const [inputName, setInputName] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const accounts = loadGoogleAccounts();
  const hasSavedAccounts = accounts.length > 0;

  const handleSelectAccount = (acc: StoredGoogleAccount) => {
    const user = upsertGoogleAccount({
      externalId: acc.id,
      name: acc.name,
      email: acc.email,
    });
    onSuccess(user);
    onClose();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = inputEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid Google email address.');
      return;
    }
    const user = upsertGoogleAccount({
      email: trimmedEmail,
      name: inputName.trim() || undefined,
    });
    onSuccess(user);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in with Google"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
      />

      {/* Modal Dialog Card */}
      <div
        className="relative w-full max-w-[440px] rounded-[16px] border shadow-2xl transition-all overflow-hidden"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
        }}
      >
        {/* Top Bar */}
        <div
          className="flex h-14 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--kestrel-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <GoogleLogo className="h-[22px] w-[22px]" />
            <span
              className="text-sm font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              Sign in with Google
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-full p-1.5 transition-colors hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex flex-col gap-5 px-6 py-7">
          {/* Header Subtext */}
          <div className="text-center">
            <h2
              className="text-2xl font-normal tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {step === 'chooser' && hasSavedAccounts ? 'Choose an account' : 'Continue to MiniSearch'}
            </h2>
            <p className="mt-1.5 text-xs" style={{ color: 'var(--kestrel-text-muted)' }}>
              to continue to <span className="font-semibold text-[#2563EB]">MiniSearch</span>
            </p>
          </div>

          {step === 'chooser' ? (
            <div className="flex flex-col gap-4">
              {hasSavedAccounts ? (
                <div
                  className="divide-y rounded-[12px] border overflow-hidden shadow-sm"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                  }}
                >
                  {accounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectAccount(acc)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#2563EB]/10 group"
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm"
                        style={{ backgroundColor: '#2563EB' }}
                      >
                        {(acc.name || acc.email).charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-xs font-semibold truncate group-hover:text-[#2563EB]"
                          style={{ color: 'var(--kestrel-text)' }}
                        >
                          {acc.name}
                        </div>
                        <div
                          className="text-[11px] font-mono truncate"
                          style={{ color: 'var(--kestrel-text-muted)' }}
                        >
                          {acc.email}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Use another account button */}
              <button
                type="button"
                onClick={() => {
                  setStep('manual');
                  setError(null);
                }}
                className="flex items-center gap-3 rounded-[12px] border px-4 py-3 text-left transition-colors hover:border-[#2563EB] hover:bg-[#2563EB]/5"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                }}
              >
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border"
                  style={{
                    backgroundColor: 'var(--kestrel-surface-elevated)',
                    borderColor: 'var(--kestrel-border-strong)',
                    color: 'var(--kestrel-text-muted)',
                  }}
                >
                  <UserCircle className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-semibold"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    Use another account
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    Sign in with a different Google email
                  </div>
                </div>
              </button>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="flex flex-col gap-4" noValidate>
              {hasSavedAccounts && (
                <button
                  type="button"
                  onClick={() => {
                    setStep('chooser');
                    setError(null);
                  }}
                  className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline self-start"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to saved accounts</span>
                </button>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-[6px] border px-3 py-2 text-xs text-[#DC2626] dark:text-[#EF4444]"
                  style={{
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  }}
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="modal-g-email"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Google Email
                </label>
                <input
                  id="modal-g-email"
                  type="email"
                  value={inputEmail}
                  onChange={(e) => setInputEmail(e.target.value)}
                  placeholder="name@gmail.com"
                  autoFocus
                  className="rounded-[8px] border px-3.5 py-2.5 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="modal-g-name"
                  className="text-xs font-medium"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  Display Name (optional)
                </label>
                <input
                  id="modal-g-name"
                  type="text"
                  value={inputName}
                  onChange={(e) => setInputName(e.target.value)}
                  placeholder="Auto-derived from email if empty"
                  className="rounded-[8px] border px-3.5 py-2.5 text-sm transition-colors focus:border-[#2563EB] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border)',
                    color: 'var(--kestrel-text)',
                  }}
                />
              </div>

              <button
                type="submit"
                className="kestrel-btn-primary mt-2 flex w-full items-center justify-center rounded-[8px] py-2.5 text-xs font-semibold shadow-sm focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                Continue with Google
              </button>
            </form>
          )}

          {/* Consent Notice & Legal Links */}
          <div
            className="mt-2 text-[11px] leading-relaxed border-t pt-4"
            style={{
              borderColor: 'var(--kestrel-border)',
              color: 'var(--kestrel-text-subtle)',
            }}
          >
            To continue, Google will share your name, email address, language preference, and profile picture with MiniSearch. See Google's{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="text-[#2563EB] hover:underline font-medium"
            >
              Privacy Policy
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="text-[#2563EB] hover:underline font-medium"
            >
              Terms of Service
            </button>.
          </div>
        </div>
      </div>
    </div>
  );
}
