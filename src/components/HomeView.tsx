import {
  Activity,
  ArrowRight,
  Database,
  FileText,
  ListOrdered,
  LogIn,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { AuthUser } from '../types/auth';
import type { IndexStats, IngestionSummary } from '../types/search';
import { AccountMenu } from './AccountMenu';
import type { ThemeMode } from './ThemeToggle';

interface HomeViewProps {
  theme: ThemeMode;
  onToggleTheme: (next: ThemeMode) => void;
  stats: IndexStats;
  ingestion: IngestionSummary;
  user: AuthUser | null;
  onOpenWorkspace: (initialQuery?: string) => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onSignOut: () => void;
}

const PREVIEW_RESULTS = [
  {
    rank: '01',
    filename: 'inverted-index-notes.md',
    path: 'architecture/inverted-index-notes.md',
    score: '11.42',
    ratio: 1,
    segments: [
      { text: 'MiniSearch builds an in-memory ', highlight: false },
      { text: 'inverted index', highlight: true, phrase: true },
      {
        text: ' mapping normalized terms to postings with exact ',
        highlight: false,
      },
      { text: 'ranking', highlight: true, phrase: false },
      { text: ' coordinates.', highlight: false },
    ],
  },
  {
    rank: '02',
    filename: 'relevance-ranking.md',
    path: 'architecture/relevance-ranking.md',
    score: '9.84',
    ratio: 0.86,
    segments: [
      { text: 'Deterministic ', highlight: false },
      { text: 'ranking', highlight: true, phrase: false },
      {
        text: ' combines saturated TF-IDF, coverage, and phrase bonuses.',
        highlight: false,
      },
    ],
  },
  {
    rank: '03',
    filename: 'query-syntax-cheatsheet.txt',
    path: 'guides/query-syntax-cheatsheet.txt',
    score: '7.15',
    ratio: 0.63,
    segments: [
      { text: 'Wrap consecutive words in quotes such as "', highlight: false },
      { text: 'inverted index', highlight: true, phrase: true },
      { text: '" to match adjacent positions.', highlight: false },
    ],
  },
];

const QUICK_HIGHLIGHTS = [
  {
    title: 'Keyword & Phrase Search',
    subtitle: 'Search single words, multiple words, or exact phrases in quotes',
  },
  {
    title: 'Smart Result Ranking',
    subtitle: 'Shows the most relevant files first using clear scoring rules',
  },
  {
    title: 'Safe File Handling',
    subtitle: 'Skips empty or broken files safely without crashing the app',
  },
  {
    title: 'Fast Local Search',
    subtitle: 'Builds a searchable word index right inside your browser',
  },
];

const FEATURE_BOXES = [
  {
    title: 'Flexible Search',
    description:
      'Search across your loaded files using single keywords, multiple words, or exact phrases in quotes.',
    icon: Search,
  },
  {
    title: 'Ranked Results & Snippets',
    description:
      'See the best-matching files at the top with a relevance score and a short preview of where your words appear.',
    icon: ListOrdered,
  },
  {
    title: 'Safe Error Handling',
    description:
      'Automatically detects empty or unreadable files, skips them safely, and lists why they were skipped.',
    icon: ShieldCheck,
  },
  {
    title: 'Full File Reader',
    description:
      'Click any search result to read the complete file inside the app with all matching words highlighted.',
    icon: FileText,
  },
  {
    title: 'Fast Word Index',
    description:
      'Organizes every word from your files into a quick lookup table so searches run in milliseconds.',
    icon: Database,
  },
  {
    title: 'Live File & Speed Stats',
    description:
      'View how many files were indexed, how many unique words were found, and how fast each search ran.',
    icon: Activity,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Load your files or folder',
    description:
      'Use the built-in sample notes or upload your own text files and folders. Empty or broken files are skipped safely.',
  },
  {
    step: '02',
    title: 'Type what you want to find',
    description:
      'Enter keywords or an exact phrase in the search bar to get ranked matches right away.',
  },
  {
    step: '03',
    title: 'Read snippets and full files',
    description:
      'Check the highlighted preview lines or open the full file to verify the exact context.',
  },
];

function handleCardPointerMove(event: React.PointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  event.currentTarget.style.setProperty('--card-mx', `${x}px`);
  event.currentTarget.style.setProperty('--card-my', `${y}px`);
}

export function HomeView({
  theme,
  onToggleTheme,
  user,
  onOpenWorkspace,
  onOpenAuth,
  onSignOut,
}: HomeViewProps) {
  return (
    <div className="flex flex-col gap-10 pt-2 pb-10 sm:pt-4 sm:pb-14">
      {/* Top Row: Brand title on top-left + Account icon on top-right */}
      <div className="flex h-14 items-center justify-between gap-4">
        <span
          className="whitespace-nowrap shrink-0 text-[26px] font-semibold tracking-tight"
          style={{ color: 'var(--kestrel-text)' }}
        >
          MiniSearch
        </span>
        <AccountMenu
          theme={theme}
          onToggleTheme={onToggleTheme}
          user={user}
          onOpenAuth={onOpenAuth}
          onSignOut={onSignOut}
        />
      </div>

      {/* Two-Column Editorial Split (Above the Fold Preserved) */}
      <section className="kestrel-reveal grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
        {/* Left Column: Headline, Description, Primary Actions */}
        <div className="lg:col-span-5">
          <h1
            className="text-balance text-3xl font-normal tracking-tight sm:text-[38px] sm:leading-[1.15]"
            style={{ color: 'var(--kestrel-text)' }}
          >
            Explainable search across local text files and folders.
          </h1>

          <p
            className="mt-4 max-w-lg text-sm leading-relaxed sm:text-[15px]"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            MiniSearch constructs a deterministic in-memory inverted index in
            your browser with TF-IDF relevance scoring, quoted exact-phrase
            matching, contextual snippets, and fault-tolerant ingestion.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="kestrel-btn-primary inline-flex items-center gap-2 whitespace-nowrap rounded-[7px] px-5 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="kestrel-btn-glass inline-flex items-center gap-2 whitespace-nowrap rounded-[7px] px-4 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Log In / Sign Up</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Structured Miniature Workspace Preview Box */}
        <div className="lg:col-span-7">
          <div className="kestrel-glass overflow-hidden rounded-[8px]">
            {/* Window Title Bar */}
            <div
              className="flex items-center justify-between border-b px-4 py-2.5"
              style={{
                backgroundColor: 'var(--kestrel-surface-elevated)',
                borderColor: 'var(--kestrel-border-subtle)',
              }}
            >
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--kestrel-border-strong)' }}
                  />
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--kestrel-border-strong)' }}
                  />
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: 'var(--kestrel-border-strong)' }}
                  />
                </div>
                <span
                  className="ml-1 font-mono text-xs"
                  style={{ color: 'var(--kestrel-text-muted)' }}
                >
                  MiniSearch Workspace Preview
                </span>
              </div>

              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#059669] dark:text-[#10B981]">
                <span
                  aria-hidden="true"
                  className="kestrel-telemetry-dot h-1.5 w-1.5 rounded-full bg-[#10B981]"
                />
                <span>Index Active</span>
              </span>
            </div>

            {/* Miniature Search Bar */}
            <div
              className="border-b px-4 py-3"
              style={{ borderColor: 'var(--kestrel-border-subtle)' }}
            >
              <div className="flex items-center gap-2">
                <div
                  className="flex flex-1 items-center gap-2 rounded-[6px] border px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--kestrel-bg)',
                    borderColor: 'var(--kestrel-border)',
                  }}
                >
                  <Search
                    className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                    aria-hidden="true"
                  />
                  <span
                    className="truncate font-mono text-xs"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    &quot;inverted index&quot; ranking
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenWorkspace('"inverted index" ranking')}
                  className="kestrel-btn-primary shrink-0 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                >
                  Run in Workspace
                </button>
              </div>
            </div>

            {/* Miniature Ranked Results */}
            <div className="kestrel-divide-y">
              {PREVIEW_RESULTS.map((row) => (
                <button
                  key={row.rank}
                  type="button"
                  onClick={() => onOpenWorkspace('"inverted index" ranking')}
                  className="kestrel-tactile flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#2563EB]"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="font-mono text-xs font-semibold tabular-nums"
                        style={{ color: 'var(--kestrel-text-subtle)' }}
                      >
                        #{row.rank}
                      </span>
                      <span
                        className="truncate font-mono text-xs font-semibold"
                        style={{ color: 'var(--kestrel-text)' }}
                      >
                        {row.filename}
                      </span>
                      <span
                        className="hidden truncate font-mono text-[11px] sm:inline"
                        style={{ color: 'var(--kestrel-text-subtle)' }}
                      >
                        {row.path}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <div
                        className="h-1.5 w-14 overflow-hidden rounded-full"
                        style={{
                          backgroundColor: 'var(--kestrel-surface-elevated)',
                        }}
                      >
                        <div
                          className="h-full origin-left rounded-full bg-[#2563EB]"
                          style={{ transform: `scaleX(${row.ratio})` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                        {row.score}
                      </span>
                    </div>
                  </div>

                  <p
                    className="truncate text-xs"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    {row.segments.map((seg, idx) =>
                      seg.highlight ? (
                        <mark
                          key={idx}
                          className="rounded-[2px] px-0.5 font-medium"
                          style={{
                            backgroundColor: seg.phrase
                              ? 'var(--kestrel-highlight-phrase-bg)'
                              : 'var(--kestrel-highlight-bg)',
                            color: 'var(--kestrel-highlight-text)',
                          }}
                        >
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={idx}>{seg.text}</span>
                      ),
                    )}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 1 — 4-Column Quick Highlights Strip */}
      <section
        aria-label="Quick highlights"
        className="kestrel-glass kestrel-reveal rounded-[8px]"
        style={{ animationDelay: '60ms' }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_HIGHLIGHTS.map((item, idx) => {
            const borderClasses =
              idx === 0
                ? ''
                : idx === 1
                  ? 'border-t sm:border-t-0 sm:border-l'
                  : idx === 2
                    ? 'border-t lg:border-t-0 lg:border-l'
                    : 'border-t sm:border-l lg:border-t-0';
            return (
              <div
                key={item.title}
                className={`px-5 py-4 ${borderClasses}`}
                style={{ borderColor: 'var(--kestrel-border-subtle)' }}
              >
                <h2
                  className="text-sm font-medium tracking-tight"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  {item.title}
                </h2>
                <p
                  className="mt-1.5 text-xs leading-relaxed"
                  style={{ color: 'var(--kestrel-text-muted)' }}
                >
                  {item.subtitle}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2 — Two-Column Feature Showcase */}
      <section
        aria-label="Feature showcase"
        className="grid grid-cols-1 gap-8 border-b py-10 lg:grid-cols-12 lg:gap-10 lg:py-12"
        style={{ borderColor: 'var(--kestrel-border)' }}
      >
        {/* Left Column (~34%) */}
        <div className="kestrel-reveal lg:col-span-4">
          <span
            className="block font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#2563EB]"
          >
            BUILT FOR CLARITY
          </span>

          <h2
            className="mt-3 text-balance text-2xl font-normal tracking-[-0.02em] sm:text-[30px] sm:leading-[1.2]"
            style={{ color: 'var(--kestrel-text)' }}
          >
            Everything you need to{' '}
            <span className="text-[#2563EB]">search your files</span> with
            confidence.
          </h2>

          <p
            className="mt-3.5 max-w-sm text-sm leading-relaxed"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Simple, reliable tools that make finding information across local
            notes and folders easy.
          </p>
        </div>

        {/* Right Column (~66%): 3x2 Grid of 6 Kestrel Hairline Boxes */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
          {FEATURE_BOXES.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                onPointerMove={handleCardPointerMove}
                className="kestrel-card-interactive kestrel-reveal rounded-[8px] p-5"
                style={{ animationDelay: `${Math.min(idx * 60, 360)}ms` }}
              >
                <div className="relative z-10 flex items-start gap-3.5">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border text-[#2563EB]"
                    style={{
                      backgroundColor: 'rgba(37, 99, 235, 0.1)',
                      borderColor: 'rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3
                      className="text-sm font-medium tracking-tight"
                      style={{ color: 'var(--kestrel-text)' }}
                    >
                      {feature.title}
                    </h3>
                    <p
                      className="mt-1.5 text-xs leading-relaxed"
                      style={{ color: 'var(--kestrel-text-muted)' }}
                    >
                      {feature.description}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3 — 3-Step Workflow Walkthrough */}
      <section
        aria-label="Workflow walkthrough"
        className="grid grid-cols-1 gap-8 py-6 lg:grid-cols-12 lg:gap-10 lg:py-8"
      >
        {/* Left Column (~34%) */}
        <div className="kestrel-reveal lg:col-span-4">
          <span
            className="block font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#2563EB]"
          >
            SIMPLE BY DESIGN
          </span>

          <h2
            className="mt-3 text-balance text-2xl font-normal tracking-[-0.02em] sm:text-[30px] sm:leading-[1.2]"
            style={{ color: 'var(--kestrel-text)' }}
          >
            From local files to{' '}
            <span className="text-[#2563EB]">clear answers.</span>
          </h2>

          <p
            className="mt-3.5 max-w-sm text-sm leading-relaxed"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Three simple steps to load your notes, search them, and inspect the
            matches.
          </p>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => onOpenWorkspace()}
              className="kestrel-btn-primary inline-flex items-center gap-2 whitespace-nowrap rounded-[7px] px-5 py-2.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Column (~66%): 3 Stacked Horizontal Step Rows */}
        <div className="flex flex-col gap-3.5 lg:col-span-8">
          {WORKFLOW_STEPS.map((item, idx) => (
            <div
              key={item.step}
              onPointerMove={handleCardPointerMove}
              className="kestrel-card-interactive kestrel-reveal rounded-[8px] px-5 py-4"
              style={{ animationDelay: `${Math.min(idx * 60, 180)}ms` }}
            >
              <div className="relative z-10 flex items-start gap-4">
                <span className="mt-0.5 shrink-0 font-mono text-sm font-semibold tabular-nums text-[#2563EB]">
                  {item.step}
                </span>
                <div className="min-w-0 flex-1">
                  <h3
                    className="text-sm font-medium tracking-tight"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    {item.title}
                  </h3>
                  <p
                    className="mt-1 text-xs leading-relaxed"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    {item.description}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
