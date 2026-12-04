import { useEffect, useRef, useState } from 'react';
import {
  LogIn,
  LogOut,
  Moon,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import type { AuthDrawerMode, AuthUser } from '../types/auth';
import type { ThemeMode } from './ThemeToggle';

interface AccountMenuProps {
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  user: AuthUser | null;
  onOpenAuth: (mode: AuthDrawerMode) => void;
  onSignOut: () => void;
  className?: string;
}

export function AccountMenu({
  theme,
  onToggleTheme,
  user,
  onOpenAuth,
  onSignOut,
  className = '',
}: AccountMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handleScrollOrResize = () => {
      setMenuOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [menuOpen]);

  const toggleMenu = () => {
    setMenuOpen((prev) => !prev);
  };

  const userInitial = user?.name
    ? user.name.charAt(0).toUpperCase()
    : user?.email
      ? user.email.charAt(0).toUpperCase()
      : '';

  return (
    <div className={`relative flex min-w-0 items-center justify-end shrink-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className={`kestrel-btn-glass relative flex h-9 w-9 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
          menuOpen
            ? 'border-[#2563EB] bg-[rgba(37,99,235,0.12)] text-[#2563EB]'
            : 'border-[var(--border-interactive)] bg-[var(--kestrel-btn-glass-bg)] text-[var(--kestrel-text)] hover:border-[var(--border-interactive-hover)] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[#2563EB] dark:hover:border-[#2563EB] focus-visible:border-[#2563EB]'
        }`}
      >
        {user ? (
          <span className="font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
            {userInitial || 'U'}
          </span>
        ) : (
          <User className="h-4 w-4 shrink-0 transition-colors" aria-hidden="true" />
        )}
      </button>

      {/* Account Popover Menu */}
      {menuOpen && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Account and theme options"
          className="absolute top-[calc(100%+8px)] right-0 z-50 w-72 overflow-hidden rounded-[10px] border shadow-2xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--kestrel-bg)',
            borderColor: 'var(--border-interactive)',
          }}
        >
          {/* Account Info Header */}
          <div
            className="border-b px-4 py-3"
            style={{
              backgroundColor: 'var(--kestrel-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {user ? (
              <div className="flex items-start gap-3">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold text-white"
                  style={{ backgroundColor: '#2563EB' }}
                  aria-hidden="true"
                >
                  {userInitial || 'U'}
                </div>
                <div className="min-w-0 flex-1">
                  <span
                    className="block truncate text-xs font-semibold"
                    style={{ color: 'var(--kestrel-text)' }}
                    title={user.name}
                  >
                    {user.name}
                  </span>
                  <p
                    className="mt-0.5 truncate font-mono text-[11px]"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                    title={user.email}
                  >
                    {user.email}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <UserCheck
                    className="h-4 w-4 text-[#2563EB]"
                    aria-hidden="true"
                  />
                  <span
                    className="text-xs font-semibold"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    Guest Workspace
                  </span>
                </div>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--kestrel-text-muted)' }}
                >
                  Sign in or create an account to unlock unlimited searches and
                  isolated corpora.
                </p>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuth('signin');
                  }}
                  className="kestrel-btn-primary mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-[6px] px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Log In / Sign Up</span>
                </button>
              </div>
            )}
          </div>

          {/* Menu Actions Body */}
          <div className="p-1.5">
            {/* Theme Mode Toggle Row */}
            <div
              className="flex items-center justify-between rounded-[6px] px-3 py-2 text-xs font-medium transition-colors"
              style={{ color: 'var(--kestrel-text)' }}
            >
              <span className="flex items-center gap-2">
                {theme === 'dark' ? (
                  <Moon
                    className="h-3.5 w-3.5 text-[#2563EB]"
                    aria-hidden="true"
                  />
                ) : (
                  <Sun
                    className="h-3.5 w-3.5 text-[#2563EB]"
                    aria-hidden="true"
                  />
                )}
                <span>Appearance</span>
              </span>

              <div
                role="radiogroup"
                aria-label="Display theme mode"
                className="inline-flex items-center gap-1 rounded-[6px] border p-0.5"
                style={{
                  backgroundColor: 'var(--kestrel-surface-elevated)',
                  borderColor: 'var(--border-interactive)',
                }}
              >
                {(['dark', 'light'] as const).map((mode) => {
                  const isActive = theme === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => onToggleTheme(mode)}
                      className={`kestrel-tactile rounded-[4px] px-2.5 py-1 text-[11px] font-medium capitalize transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                        isActive
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)] hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Log Out Action (When Signed In) */}
            {user && (
              <div
                className="border-t pt-1.5 mt-1.5"
                style={{ borderColor: 'var(--kestrel-border-subtle)' }}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex w-full items-center gap-2 rounded-[6px] px-3 py-2 text-left text-xs font-medium text-[#DC2626] dark:text-[#EF4444] transition-colors hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
