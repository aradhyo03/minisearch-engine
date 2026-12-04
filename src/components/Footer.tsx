import type { AppView } from './TopBar';
import type { AuthUser } from '../types/auth';

interface FooterProps {
  user: AuthUser | null;
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onOpenAuth: () => void;
  onOpenLegal: (type: 'privacy' | 'terms') => void;
}

export function Footer({
  user,
  activeView,
  onSelectView,
  onOpenAuth,
  onOpenLegal,
}: FooterProps) {
  const isSignedIn = Boolean(user && user.signedIn);

  return (
    <footer
      className="mt-auto border-t transition-colors duration-200"
      style={{
        backgroundColor: 'var(--kestrel-surface)',
        borderColor: 'var(--kestrel-border)',
      }}
    >
      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          {/* Left Brand & Subtitle */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span
                className="text-sm font-semibold tracking-tight"
                style={{ color: 'var(--kestrel-text)' }}
              >
                MiniSearch
              </span>
              <span className="text-[var(--kestrel-border-strong)]">•</span>
              <span
                className="text-xs font-medium"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Deterministic Client-Side Search & Multi-Corpus Engine
              </span>
            </div>
            <p
              className="text-[11px]"
              style={{ color: 'var(--kestrel-text-subtle)' }}
            >
              100% Local Browser Storage · Zero Server Uploads
            </p>
          </div>

          {/* Navigation & Utility Links */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
            <button
              type="button"
              onClick={() => onSelectView('home')}
              className={`transition-colors duration-200 hover:text-[#2563EB] ${
                activeView === 'home'
                  ? 'font-semibold text-[var(--kestrel-text)]'
                  : 'text-[var(--kestrel-text-muted)]'
              }`}
            >
              Home
            </button>

            {isSignedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => onSelectView('workspace')}
                  className={`transition-colors duration-200 hover:text-[#2563EB] ${
                    activeView === 'workspace'
                      ? 'font-semibold text-[var(--kestrel-text)]'
                      : 'text-[var(--kestrel-text-muted)]'
                  }`}
                >
                  Workspace
                </button>
                <button
                  type="button"
                  onClick={() => onSelectView('index')}
                  className={`transition-colors duration-200 hover:text-[#2563EB] ${
                    activeView === 'index'
                      ? 'font-semibold text-[var(--kestrel-text)]'
                      : 'text-[var(--kestrel-text-muted)]'
                  }`}
                >
                  Index
                </button>
                <button
                  type="button"
                  onClick={() => onSelectView('analytics')}
                  className={`transition-colors duration-200 hover:text-[#2563EB] ${
                    activeView === 'analytics'
                      ? 'font-semibold text-[var(--kestrel-text)]'
                      : 'text-[var(--kestrel-text-muted)]'
                  }`}
                >
                  Analytics
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-[var(--kestrel-text-muted)] transition-colors duration-200 hover:text-[#2563EB]"
              >
                Sign In
              </button>
            )}

            <a
              href="https://github.com/aradhyo03/minisearch-engine"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--kestrel-text-muted)] transition-colors duration-200 hover:text-[#2563EB]"
            >
              GitHub
            </a>

            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="text-[var(--kestrel-text-muted)] transition-colors duration-200 hover:text-[#2563EB]"
            >
              Privacy
            </button>

            <button
              type="button"
              onClick={() => onOpenLegal('terms')}
              className="text-[var(--kestrel-text-muted)] transition-colors duration-200 hover:text-[#2563EB]"
            >
              Terms
            </button>
          </div>
        </div>

        {/* Bottom Metadata & Version Tag */}
        <div
          className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t pt-6 text-[11px]"
          style={{
            borderColor: 'var(--kestrel-border)',
            color: 'var(--kestrel-text-subtle)',
          }}
        >
          <div className="font-mono">
            v1.0 · Kestrel Engine
          </div>
          <div>
            © 2026 MiniSearch. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}
