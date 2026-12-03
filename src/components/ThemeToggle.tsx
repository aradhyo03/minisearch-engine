import { Moon, Sun } from 'lucide-react';

export type ThemeMode = 'dark' | 'light';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  alwaysShowLabels?: boolean;
}

export function ThemeToggle({
  theme,
  onToggleTheme,
  alwaysShowLabels = false,
}: ThemeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Theme mode"
      className="kestrel-btn-glass relative grid grid-cols-2 items-center rounded-[7px] p-0.5 shrink-0"
    >
      <span
        aria-hidden="true"
        className="kestrel-spring pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-[5px] bg-[#2563EB]/90"
        style={{
          transform: theme === 'light' ? 'translateX(100%)' : 'translateX(0%)',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.25)',
        }}
      />

      <button
        type="button"
        onClick={() => onToggleTheme('dark')}
        aria-pressed={theme === 'dark'}
        className={`kestrel-tactile relative z-10 flex items-center justify-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
          theme === 'dark'
            ? 'text-white'
            : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
        }`}
      >
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        <span className={alwaysShowLabels ? 'inline' : 'hidden sm:inline'}>
          Dark
        </span>
      </button>

      <button
        type="button"
        onClick={() => onToggleTheme('light')}
        aria-pressed={theme === 'light'}
        className={`kestrel-tactile relative z-10 flex items-center justify-center gap-1 whitespace-nowrap shrink-0 px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] ${
          theme === 'light'
            ? 'text-white'
            : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
        }`}
      >
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        <span className={alwaysShowLabels ? 'inline' : 'hidden sm:inline'}>
          Light
        </span>
      </button>
    </div>
  );
}
