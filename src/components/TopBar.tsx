import type { AuthDrawerMode, AuthUser } from '../types/auth';
import { AccountMenu } from './AccountMenu';
import type { ThemeMode } from './ThemeToggle';

export type { ThemeMode };
export type AppView = 'home' | 'workspace' | 'index' | 'analytics';

interface TopBarProps {
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  user: AuthUser | null;
  onOpenAuth: (mode: AuthDrawerMode) => void;
  onSignOut: () => void;
}

export function TopBar({
  theme,
  onToggleTheme,
  activeView,
  onSelectView,
  user,
  onOpenAuth,
  onSignOut,
}: TopBarProps) {
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'workspace', label: 'Workspace' },
    { id: 'index', label: 'Index' },
    { id: 'analytics', label: 'Analytics' },
  ];

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'var(--kestrel-glass)',
        borderColor: 'var(--kestrel-border)',
      }}
    >
      <div className="mx-auto grid h-14 max-w-[1440px] grid-cols-[auto_auto] items-center justify-between gap-3 px-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark linking directly to Home */}
        <button
          type="button"
          onClick={() => onSelectView('home')}
          aria-label="MiniSearch Home"
          title="Return to Home"
          className="cursor-pointer justify-self-start whitespace-nowrap shrink-0 text-left text-base font-semibold tracking-tight text-[var(--kestrel-text)] transition-colors hover:text-[#2563EB] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB]"
        >
          MiniSearch
        </button>

        {/* Zone 2: Centered single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center justify-center justify-self-center gap-5 lg:gap-7"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative whitespace-nowrap shrink-0 py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] ${
                  isActive
                    ? 'text-[var(--kestrel-text)]'
                    : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className="kestrel-spring absolute inset-x-0 -bottom-px h-[1.5px] bg-[#2563EB]"
                  style={{
                    opacity: isActive ? 1 : 0,
                    transform: isActive ? 'scaleX(1)' : 'scaleX(0.3)',
                  }}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Clean Account Icon on the Right */}
        <AccountMenu
          theme={theme}
          onToggleTheme={onToggleTheme}
          user={user}
          onOpenAuth={onOpenAuth}
          onSignOut={onSignOut}
        />
      </div>
    </header>
  );
}
