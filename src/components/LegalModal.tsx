import { X } from 'lucide-react';

interface LegalModalProps {
  type: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export function LegalModal({ type, onClose }: LegalModalProps) {
  if (!type) return null;

  const isPrivacy = type === 'privacy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
      />

      {/* Modal Card */}
      <div
        className="relative w-full max-w-[560px] rounded-[16px] border shadow-2xl transition-all overflow-hidden"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="flex h-14 items-center justify-between border-b px-6"
          style={{ borderColor: 'var(--kestrel-border)' }}
        >
          <h2
            className="text-sm font-semibold tracking-tight"
            style={{ color: 'var(--kestrel-text)' }}
          >
            {isPrivacy ? 'Privacy Policy & Local Storage' : 'MiniSearch Terms of Service'}
          </h2>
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

        {/* Content */}
        <div
          className="max-h-[70vh] overflow-y-auto px-6 py-6 text-xs leading-relaxed space-y-4 font-sans"
          style={{ color: 'var(--kestrel-text-muted)' }}
        >
          {isPrivacy ? (
            <>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">1. 100% Local Browser Storage:</strong> MiniSearch operates entirely client-side in your browser. All uploaded documents, corpora, indexes, search history, and account session records are stored locally in your browser's <code className="font-mono text-[#2563EB]">localStorage</code>.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">2. Zero Server Uploads:</strong> Your documents and personal data are never uploaded to any remote server, cloud database, or third-party analytics tracker.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">3. Account Isolation:</strong> When signed in with Email/Password or Google, your workspace corpora are strictly isolated in dedicated account storage scopes (<code className="font-mono text-[#2563EB]">minisearch_ws_user_*</code>), preventing data leaks between distinct accounts.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">4. Data Control:</strong> You maintain full ownership and control of your data. Clearing your browser storage or signing out preserves saved account records until manually removed.
              </p>
            </>
          ) : (
            <>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">1. Acceptance of Terms:</strong> By accessing and using MiniSearch, you agree to these local-first terms of service.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">2. Local Processing Engine:</strong> MiniSearch provides deterministic client-side search indexing and multi-corpus analysis executed locally within your web browser environment.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">3. Intellectual Property:</strong> MiniSearch and the Kestrel design system are provided under local-first engineering standards. Source code is openly accessible via GitHub.
              </p>
              <p>
                <strong className="text-[var(--kestrel-text)] font-semibold">4. Disclaimer:</strong> MiniSearch is provided "as is" without warranty of any kind, express or implied.
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-end border-t px-6 py-3.5"
          style={{ borderColor: 'var(--kestrel-border)', backgroundColor: 'var(--kestrel-surface)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="kestrel-btn-primary rounded-[6px] px-4 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
