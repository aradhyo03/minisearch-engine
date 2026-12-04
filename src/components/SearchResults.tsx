import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CornerDownLeft,
  Search,
  X,
} from 'lucide-react';
const SUGGESTED_QUERIES = [
  'search architecture OR distributed systems',
  'api rate limiting AND security',
  'database performance AND indexing',
];
import { copyTextToClipboard } from '../utils/clipboard';
import type {
  IndexedDocument,
  PageSizeOption,
  QueryLogicMode,
  ResultSortOption,
  SearchResponse,
  SearchResult,
} from '../types/search';

const PAGE_SIZE_OPTIONS: PageSizeOption[] = [10, 20, 30, 50, 100];

const SORT_OPTIONS: Array<{ id: ResultSortOption; label: string }> = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'filename', label: 'Filename (A–Z)' },
  { id: 'length', label: 'Document Length' },
];

interface SearchResultsProps {
  draftQuery: string;
  executedQuery: string;
  recentSearches: string[];
  focusSignal: number;
  logicMode: QueryLogicMode;
  onLogicModeChange: (nextMode: QueryLogicMode) => void;
  pageSize: PageSizeOption;
  onPageSizeChange: (nextSize: PageSizeOption) => void;
  sortBy: ResultSortOption;
  onSortChange: (nextSort: ResultSortOption) => void;
  isModalOpen: boolean;
  onDraftQueryChange: (nextDraft: string) => void;
  onExecuteSearch: (queryToRun: string) => void;
  onSearchLiteralInstead: (literalQuery: string) => void;
  onClearSearch: () => void;
  response: SearchResponse;
  sortedResults: SearchResult[];
  allDocuments: IndexedDocument[];
  hasActiveCorpus?: boolean;
  selectedDocId: string | null;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onSelectResult: (result: SearchResult) => void;
  onSelectDocument: (doc: IndexedDocument) => void;
}

function handleCardPointerMove(event: React.PointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  event.currentTarget.style.setProperty('--card-mx', `${x}px`);
  event.currentTarget.style.setProperty('--card-my', `${y}px`);
}

function formatWordCount(wordCount: number): string {
  return `${wordCount.toLocaleString()} ${wordCount === 1 ? 'word' : 'words'}`;
}

export function SearchResults({
  draftQuery,
  executedQuery,
  recentSearches,
  focusSignal,
  logicMode,
  onLogicModeChange,
  pageSize,
  onPageSizeChange,
  sortBy,
  onSortChange,
  isModalOpen,
  onDraftQueryChange,
  onExecuteSearch,
  onSearchLiteralInstead,
  onClearSearch,
  response,
  sortedResults,
  allDocuments,
  hasActiveCorpus = true,
  selectedDocId,
  scrollContainerRef,
  onSelectResult,
  onSelectDocument,
}: SearchResultsProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const footerControlsRef = useRef<HTMLDivElement>(null);
  const pageSizeButtonRef = useRef<HTMLButtonElement>(null);
  const sortByButtonRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const suppressNextFocusDropdownRef = useRef(false);
  const resultCardRefs = useRef<Array<HTMLElement | null>>([]);
  const [copiedResultId, setCopiedResultId] = useState<string | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeDropdownIndex, setActiveDropdownIndex] = useState(-1);
  const [activeResultNavIndex, setActiveResultNavIndex] = useState(-1);
  const [openFooterDropdown, setOpenFooterDropdown] = useState<
    'pageSize' | 'sortBy' | null
  >(null);
  const [footerDropdownActiveIndex, setFooterDropdownActiveIndex] =
    useState(-1);
  const [currentPage, setCurrentPage] = useState(1);

  const hasExecutedQuery = executedQuery.trim().length > 0;
  const hasParsedUnits =
    response.query.terms.length > 0 || response.query.phrases.length > 0;
  const showRecentDropdown = isDropdownOpen && recentSearches.length > 0;

  const totalPages = Math.max(1, Math.ceil(sortedResults.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safeCurrentPage - 1) * pageSize;
  const paginatedResults = sortedResults.slice(
    pageStartIndex,
    pageStartIndex + pageSize,
  );

  const activeSortOption =
    SORT_OPTIONS.find((opt) => opt.id === sortBy) ?? SORT_OPTIONS[0];

  const canNavigateResults =
    !showRecentDropdown &&
    openFooterDropdown === null &&
    !isModalOpen &&
    hasExecutedQuery &&
    hasParsedUnits &&
    paginatedResults.length > 0;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (focusSignal > 0) {
      inputRef.current?.focus();
    }
  }, [focusSignal]);

  // Reset to page 1 when query, logic mode, sort order, page size, or match count changes
  useEffect(() => {
    setCurrentPage(1);
    setActiveResultNavIndex(-1);
  }, [executedQuery, logicMode, sortBy, pageSize, sortedResults.length]);

  // Reset highlighted result card when changing pages
  useEffect(() => {
    setActiveResultNavIndex(-1);
  }, [safeCurrentPage]);

  // Close open dropdowns when a modal or drawer opens
  useEffect(() => {
    if (isModalOpen) {
      setIsDropdownOpen(false);
      setOpenFooterDropdown(null);
    }
  }, [isModalOpen]);

  // Reset dropdown active index when dropdown closes or items change
  useEffect(() => {
    if (!showRecentDropdown) {
      setActiveDropdownIndex(-1);
    }
  }, [showRecentDropdown, recentSearches.length]);

  // Scroll keyboard-highlighted result card smoothly into view
  useEffect(() => {
    if (activeResultNavIndex < 0) return;
    const el = resultCardRefs.current[activeResultNavIndex];
    if (!el) return;
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    el.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [activeResultNavIndex]);

  // Keyboard navigation across visible result cards when dropdowns and modals are closed
  useEffect(() => {
    if (!canNavigateResults) return;

    const handleResultKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isNonSearchInput =
        (target instanceof HTMLInputElement && target !== inputRef.current) ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if (isNonSearchInput) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveResultNavIndex((prev) =>
          prev < paginatedResults.length - 1 ? prev + 1 : 0,
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveResultNavIndex((prev) =>
          prev > 0 ? prev - 1 : paginatedResults.length - 1,
        );
      } else if (
        event.key === 'Enter' &&
        activeResultNavIndex >= 0 &&
        activeResultNavIndex < paginatedResults.length &&
        !(target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        onSelectResult(paginatedResults[activeResultNavIndex]);
      }
    };

    window.addEventListener('keydown', handleResultKeyDown);
    return () => window.removeEventListener('keydown', handleResultKeyDown);
  }, [
    activeResultNavIndex,
    canNavigateResults,
    onSelectResult,
    paginatedResults,
  ]);

  useEffect(() => {
    if (!isDropdownOpen) return;

    const handlePointerDownOutside = (event: MouseEvent | TouchEvent) => {
      if (
        searchBoxRef.current &&
        event.target instanceof Node &&
        !searchBoxRef.current.contains(event.target)
      ) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('touchstart', handlePointerDownOutside);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('touchstart', handlePointerDownOutside);
    };
  }, [isDropdownOpen]);

  // Close footer dropdowns on outside pointer interaction or Escape
  useEffect(() => {
    if (!openFooterDropdown) return;

    const handlePointerDownOutside = (event: MouseEvent | TouchEvent) => {
      if (
        footerControlsRef.current &&
        event.target instanceof Node &&
        !footerControlsRef.current.contains(event.target)
      ) {
        setOpenFooterDropdown(null);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const triggerToFocus =
          openFooterDropdown === 'pageSize'
            ? pageSizeButtonRef.current
            : sortByButtonRef.current;
        setOpenFooterDropdown(null);
        triggerToFocus?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDownOutside);
    document.addEventListener('touchstart', handlePointerDownOutside);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
      document.removeEventListener('touchstart', handlePointerDownOutside);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [openFooterDropdown]);

  const handleCopySnippet = async (result: SearchResult) => {
    const snippetText = result.snippet.segments
      .map((seg) => seg.text)
      .join('')
      .trim();
    const ok = await copyTextToClipboard(snippetText);
    if (!ok) return;

    setCopiedResultId(result.document.id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedResultId(null);
      copyTimerRef.current = null;
    }, 1800);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setIsDropdownOpen(false);
    setActiveDropdownIndex(-1);
    setActiveResultNavIndex(-1);
    const trimmed = draftQuery.trim();
    if (!trimmed) {
      onClearSearch();
      return;
    }
    onExecuteSearch(trimmed);
  };

  const handleSelectRecentSearch = (query: string) => {
    setIsDropdownOpen(false);
    setActiveDropdownIndex(-1);
    setActiveResultNavIndex(-1);
    onExecuteSearch(query);
  };

  const toggleFooterDropdown = (target: 'pageSize' | 'sortBy') => {
    setIsDropdownOpen(false);
    setOpenFooterDropdown((prev) => {
      if (prev === target) return null;
      const initialIdx =
        target === 'pageSize'
          ? PAGE_SIZE_OPTIONS.indexOf(pageSize)
          : SORT_OPTIONS.findIndex((opt) => opt.id === sortBy);
      setFooterDropdownActiveIndex(initialIdx >= 0 ? initialIdx : 0);
      return target;
    });
  };

  const handleFooterDropdownKeyDown = (
    event: React.KeyboardEvent,
    target: 'pageSize' | 'sortBy',
  ) => {
    const optionCount =
      target === 'pageSize' ? PAGE_SIZE_OPTIONS.length : SORT_OPTIONS.length;
    const isOpen = openFooterDropdown === target;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        const currentIdx =
          target === 'pageSize'
            ? PAGE_SIZE_OPTIONS.indexOf(pageSize)
            : SORT_OPTIONS.findIndex((opt) => opt.id === sortBy);
        setIsDropdownOpen(false);
        setOpenFooterDropdown(target);
        setFooterDropdownActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      } else {
        setFooterDropdownActiveIndex((prev) =>
          prev < optionCount - 1 ? prev + 1 : 0,
        );
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        const currentIdx =
          target === 'pageSize'
            ? PAGE_SIZE_OPTIONS.indexOf(pageSize)
            : SORT_OPTIONS.findIndex((opt) => opt.id === sortBy);
        setIsDropdownOpen(false);
        setOpenFooterDropdown(target);
        setFooterDropdownActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      } else {
        setFooterDropdownActiveIndex((prev) =>
          prev > 0 ? prev - 1 : optionCount - 1,
        );
      }
      return;
    }

    if (isOpen && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      const idx =
        footerDropdownActiveIndex >= 0 &&
        footerDropdownActiveIndex < optionCount
          ? footerDropdownActiveIndex
          : 0;
      if (target === 'pageSize') {
        onPageSizeChange(PAGE_SIZE_OPTIONS[idx]);
      } else {
        onSortChange(SORT_OPTIONS[idx].id);
      }
      setOpenFooterDropdown(null);
      return;
    }

    if (isOpen && event.key === 'Tab') {
      setOpenFooterDropdown(null);
    }
  };

  const scrollResultsToTop = () => {
    window.requestAnimationFrame(() => {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

      if (scrollContainerRef?.current) {
        scrollContainerRef.current.scrollTo({ top: 0, behavior });
      } else {
        let ancestor = sectionRef.current?.parentElement ?? null;
        while (ancestor) {
          const style = window.getComputedStyle(ancestor);
          if (
            (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
            ancestor.scrollHeight > ancestor.clientHeight
          ) {
            ancestor.scrollTo({ top: 0, behavior });
            break;
          }
          ancestor = ancestor.parentElement;
        }
      }

      if (window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior });
      }
    });
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Search and ranked results"
      className="flex flex-col gap-4"
    >
      {/* Standalone Search Bar Box */}
      <div
        className="kestrel-glass kestrel-reveal relative z-20 rounded-[8px] p-4"
        style={{ animationDelay: '60ms' }}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div
            ref={searchBoxRef}
            onBlur={(e) => {
              if (
                e.relatedTarget instanceof Node &&
                searchBoxRef.current?.contains(e.relatedTarget)
              ) {
                return;
              }
              if (e.relatedTarget !== null) {
                setIsDropdownOpen(false);
              }
            }}
            className="relative flex flex-1 items-center"
          >
            <Search
              className="pointer-events-none absolute left-3 h-4 w-4"
              style={{
                color: hasExecutedQuery
                  ? '#2563EB'
                  : 'var(--kestrel-text-subtle)',
              }}
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              value={draftQuery}
              onFocus={() => {
                if (suppressNextFocusDropdownRef.current) {
                  suppressNextFocusDropdownRef.current = false;
                  return;
                }
                if (recentSearches.length > 0) {
                  setIsDropdownOpen(true);
                }
              }}
              onClick={() => {
                if (recentSearches.length > 0) {
                  setIsDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                setActiveResultNavIndex(-1);
                onDraftQueryChange(e.target.value);
              }}
              onKeyDown={(e) => {
                if (showRecentDropdown) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveDropdownIndex((prev) =>
                      prev < recentSearches.length - 1 ? prev + 1 : 0,
                    );
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveDropdownIndex((prev) =>
                      prev > 0 ? prev - 1 : recentSearches.length - 1,
                    );
                    return;
                  }
                  if (
                    e.key === 'Enter' &&
                    activeDropdownIndex >= 0 &&
                    activeDropdownIndex < recentSearches.length
                  ) {
                    e.preventDefault();
                    handleSelectRecentSearch(
                      recentSearches[activeDropdownIndex],
                    );
                    return;
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDropdownOpen(false);
                    setActiveDropdownIndex(-1);
                    return;
                  }
                } else if (e.key === 'Escape' && (draftQuery || executedQuery)) {
                  onClearSearch();
                }
              }}
              placeholder='Search keywords or "exact phrases"...'
              aria-label="Search corpus"
              aria-expanded={showRecentDropdown}
              aria-haspopup={recentSearches.length > 0 ? 'listbox' : undefined}
              aria-activedescendant={
                showRecentDropdown && activeDropdownIndex >= 0
                  ? `recent-search-option-${activeDropdownIndex}`
                  : undefined
              }
              className={`kestrel-input w-full rounded-[6px] py-2 pl-9 pr-12 text-sm placeholder:opacity-60 ${
                hasExecutedQuery
                  ? 'border-[rgba(37,99,235,0.55)] focus:border-[#2563EB]'
                  : ''
              }`}
              style={{
                backgroundColor: 'var(--kestrel-surface-elevated)',
                color: 'var(--kestrel-text)',
              }}
            />

            {(draftQuery || executedQuery) && (
              <button
                type="button"
                onClick={() => {
                  suppressNextFocusDropdownRef.current = true;
                  setIsDropdownOpen(false);
                  setActiveDropdownIndex(-1);
                  setActiveResultNavIndex(-1);
                  onClearSearch();
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                title="Clear search"
                className="kestrel-tactile absolute right-2 inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-xs font-medium text-[#DC2626] dark:text-[#EF4444] hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            {/* Recent Searches Dropdown (renders ONLY when recentSearches.length > 0) */}
            {showRecentDropdown && (
              <div
                role="listbox"
                aria-label="Recent searches"
                className="absolute top-[calc(100%+6px)] right-0 left-0 z-30 overflow-hidden rounded-[8px] border shadow-xl backdrop-blur-md"
                style={{
                  backgroundColor: 'var(--kestrel-bg)',
                  borderColor: 'var(--kestrel-border-strong)',
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--kestrel-surface)',
                    borderColor: 'var(--kestrel-border-subtle)',
                  }}
                >
                  <span
                    className="font-mono text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                  >
                    Recent searches
                  </span>
                </div>

                <ul className="kestrel-divide-y max-h-60 overflow-y-auto">
                  {recentSearches.map((recentQuery, idx) => {
                    const isHighlighted = idx === activeDropdownIndex;
                    return (
                      <li key={recentQuery}>
                        <button
                          id={`recent-search-option-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={
                            isHighlighted ||
                            executedQuery.trim() === recentQuery
                          }
                          onMouseEnter={() => setActiveDropdownIndex(idx)}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleSelectRecentSearch(recentQuery)}
                          className="group flex w-full items-center justify-between gap-2.5 border-l-2 px-3 py-2 text-left transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                          style={{
                            borderLeftColor: isHighlighted
                              ? '#2563EB'
                              : 'transparent',
                            backgroundColor: isHighlighted
                              ? 'rgba(37, 99, 235, 0.1)'
                              : undefined,
                          }}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Clock
                              className="h-3.5 w-3.5 shrink-0"
                              style={{
                                color: isHighlighted
                                  ? '#2563EB'
                                  : 'var(--kestrel-text-subtle)',
                              }}
                              aria-hidden="true"
                            />
                            <span
                              className="truncate font-mono text-xs"
                              style={{ color: 'var(--kestrel-text)' }}
                            >
                              {recentQuery}
                            </span>
                          </span>
                          <CornerDownLeft
                            className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                              isHighlighted
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100'
                            }`}
                            style={{ color: '#2563EB' }}
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={draftQuery.trim().length === 0}
            className="kestrel-btn-primary shrink-0 whitespace-nowrap rounded-[6px] px-4 py-2 text-xs font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            Search
          </button>
        </form>

        {/* Quick Suggested Queries */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            Try:
          </span>
          {SUGGESTED_QUERIES.map((example) => {
            const isCurrent = executedQuery.trim() === example;
            return (
              <button
                key={example}
                type="button"
                onClick={() => onExecuteSearch(example)}
                className={`kestrel-tactile whitespace-nowrap font-mono text-xs underline-offset-4 hover:underline transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  isCurrent
                    ? 'font-semibold text-[#2563EB]'
                    : 'font-normal text-[var(--kestrel-text-muted)] hover:text-[#2563EB]'
                }`}
              >
                {example}
              </button>
            );
          })}
        </div>

        {/* Search Box Footer Controls: Logic Mode, Results Page Size, and Sort By */}
        <div
          ref={footerControlsRef}
          className="mt-3 flex flex-wrap items-center justify-between gap-4 border-t pt-3 text-xs leading-none"
          style={{ borderColor: 'var(--kestrel-border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-4">
            {/* Logic mode OR / AND toggle */}
            <div className="inline-flex items-center gap-2">
              <span
                className="whitespace-nowrap text-xs font-medium leading-none"
                style={{ color: 'var(--kestrel-text-subtle)' }}
              >
                Logic mode
              </span>
              <div
                role="radiogroup"
                aria-label="Query logic mode"
                className="inline-flex items-center gap-1"
              >
                {(['OR', 'AND'] as const).map((mode) => {
                  const isActive = logicMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => onLogicModeChange(mode)}
                      className={`kestrel-tactile inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[6px] border px-2.5 font-mono text-xs font-medium leading-none transition-all duration-200 focus-visible:border-[#2563EB] focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                        isActive
                          ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-xs'
                          : 'border-[var(--border-interactive)] bg-[var(--kestrel-btn-glass-bg)] text-[var(--kestrel-text-muted)] hover:border-[var(--border-interactive-hover)] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[var(--kestrel-text)] dark:bg-[var(--kestrel-surface-elevated)] dark:hover:border-[#2563EB]'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Results per page custom Kestrel dropdown */}
            <div className="relative inline-flex items-center gap-2">
              <span
                id="results-per-page-label"
                className="whitespace-nowrap text-xs font-medium leading-none"
                style={{ color: 'var(--kestrel-text-subtle)' }}
              >
                Results
              </span>
              <div className="relative inline-flex items-center">
                <button
                  ref={pageSizeButtonRef}
                  type="button"
                  aria-labelledby="results-per-page-label"
                  aria-haspopup="listbox"
                  aria-expanded={openFooterDropdown === 'pageSize'}
                  onClick={() => toggleFooterDropdown('pageSize')}
                  onKeyDown={(e) => handleFooterDropdownKeyDown(e, 'pageSize')}
                  className={`kestrel-tactile inline-flex h-8 items-center justify-between gap-2 whitespace-nowrap rounded-[6px] border px-2.5 font-mono text-xs font-medium leading-none tabular-nums transition-all duration-200 focus-visible:border-[#2563EB] focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                    openFooterDropdown === 'pageSize'
                      ? 'border-[#2563EB] bg-[var(--kestrel-surface-elevated)] text-[#2563EB]'
                      : 'border-[var(--border-interactive)] bg-[var(--kestrel-btn-glass-bg)] text-[var(--kestrel-text)] hover:border-[var(--border-interactive-hover)] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[#2563EB] dark:bg-[var(--kestrel-surface-elevated)] dark:hover:border-[#2563EB]'
                  }`}
                >
                  <span>{pageSize}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      openFooterDropdown === 'pageSize' ? 'rotate-180' : ''
                    }`}
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                    aria-hidden="true"
                  />
                </button>

                {openFooterDropdown === 'pageSize' && (
                  <ul
                    role="listbox"
                    aria-label="Results per page"
                    className="kestrel-divide-y absolute top-[calc(100%+6px)] left-0 z-30 min-w-[84px] overflow-hidden rounded-[8px] border shadow-xl backdrop-blur-md"
                    style={{
                      backgroundColor: 'var(--kestrel-bg)',
                      borderColor: 'var(--kestrel-border-strong)',
                    }}
                  >
                    {PAGE_SIZE_OPTIONS.map((sizeOption, idx) => {
                      const isSelected = pageSize === sizeOption;
                      const isFocused = idx === footerDropdownActiveIndex;
                      return (
                        <li key={sizeOption}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() =>
                              setFooterDropdownActiveIndex(idx)
                            }
                            onClick={() => {
                              onPageSizeChange(sizeOption);
                              setOpenFooterDropdown(null);
                              pageSizeButtonRef.current?.focus();
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left font-mono text-xs leading-normal tabular-nums transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                            style={{
                              backgroundColor: isFocused
                                ? 'rgba(37, 99, 235, 0.12)'
                                : isSelected
                                  ? 'rgba(37, 99, 235, 0.06)'
                                  : undefined,
                              color: isSelected
                                ? '#2563EB'
                                : 'var(--kestrel-text)',
                              fontWeight: isSelected ? 600 : 400,
                            }}
                          >
                            <span>{sizeOption}</span>
                            {isSelected && (
                              <Check
                                className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Sort by custom Kestrel dropdown (bottom-right of search card) */}
          <div className="relative inline-flex items-center gap-2">
            <span
              id="sort-results-label"
              className="whitespace-nowrap text-xs font-medium leading-none"
              style={{ color: 'var(--kestrel-text-subtle)' }}
            >
              Sort by
            </span>
            <div className="relative inline-flex items-center">
              <button
                ref={sortByButtonRef}
                type="button"
                aria-labelledby="sort-results-label"
                aria-haspopup="listbox"
                aria-expanded={openFooterDropdown === 'sortBy'}
                onClick={() => toggleFooterDropdown('sortBy')}
                onKeyDown={(e) => handleFooterDropdownKeyDown(e, 'sortBy')}
                className={`kestrel-tactile inline-flex h-8 items-center justify-between gap-2 whitespace-nowrap rounded-[6px] border px-2.5 text-xs font-medium leading-none transition-all duration-200 focus-visible:border-[#2563EB] focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  openFooterDropdown === 'sortBy'
                    ? 'border-[#2563EB] bg-[var(--kestrel-surface-elevated)] text-[#2563EB]'
                    : 'border-[var(--border-interactive)] bg-[var(--kestrel-btn-glass-bg)] text-[var(--kestrel-text)] hover:border-[var(--border-interactive-hover)] hover:bg-[var(--kestrel-btn-glass-hover)] hover:text-[#2563EB] dark:bg-[var(--kestrel-surface-elevated)] dark:hover:border-[#2563EB]'
                }`}
              >
                <span>{activeSortOption.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    openFooterDropdown === 'sortBy' ? 'rotate-180' : ''
                  }`}
                  style={{ color: 'var(--kestrel-text-subtle)' }}
                  aria-hidden="true"
                />
              </button>

              {openFooterDropdown === 'sortBy' && (
                <ul
                  role="listbox"
                  aria-label="Sort search results"
                  className="kestrel-divide-y absolute top-[calc(100%+6px)] right-0 z-30 min-w-[168px] overflow-hidden rounded-[8px] border shadow-xl backdrop-blur-md"
                  style={{
                    backgroundColor: 'var(--kestrel-bg)',
                    borderColor: 'var(--kestrel-border-strong)',
                  }}
                >
                  {SORT_OPTIONS.map((option, idx) => {
                    const isSelected = sortBy === option.id;
                    const isFocused = idx === footerDropdownActiveIndex;
                    return (
                      <li key={option.id}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setFooterDropdownActiveIndex(idx)}
                          onClick={() => {
                            onSortChange(option.id);
                            setOpenFooterDropdown(null);
                            sortByButtonRef.current?.focus();
                          }}
                          className="flex w-full items-center justify-between gap-2.5 whitespace-nowrap px-3 py-1.5 text-left text-xs leading-normal transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                          style={{
                            backgroundColor: isFocused
                              ? 'rgba(37, 99, 235, 0.12)'
                              : isSelected
                                ? 'rgba(37, 99, 235, 0.06)'
                                : undefined,
                            color: isSelected
                              ? '#2563EB'
                              : 'var(--kestrel-text)',
                            fontWeight: isSelected ? 600 : 400,
                          }}
                        >
                          <span>{option.label}</span>
                          {isSelected && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Automatic Typo Correction Notice */}
      {hasExecutedQuery &&
        response.correctedQuery &&
        response.originalQuery &&
        !response.usedLiteralFallback && (
          <div
            role="status"
            className="kestrel-glass kestrel-reveal rounded-[8px] px-4 py-2.5 text-xs"
          >
            <span style={{ color: 'var(--kestrel-text-muted)' }}>
              Showing results for{' '}
            </span>
            <strong
              className="font-mono font-semibold"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {response.correctedQuery}
            </strong>
            <span style={{ color: 'var(--kestrel-text-muted)' }}>
              . Search instead for{' '}
            </span>
            <button
              type="button"
              onClick={() => onSearchLiteralInstead(response.originalQuery!)}
              className="font-mono font-medium text-[#2563EB] underline underline-offset-4 hover:text-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              {response.originalQuery}
            </button>
          </div>
        )}

      {/* Literal Fallback Notice */}
      {hasExecutedQuery &&
        response.usedLiteralFallback &&
        response.originalQuery && (
          <div
            role="status"
            className="kestrel-glass kestrel-reveal rounded-[8px] px-4 py-2.5 text-xs"
          >
            <span style={{ color: 'var(--kestrel-text-muted)' }}>
              Showing literal results for{' '}
            </span>
            <strong
              className="font-mono font-semibold"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {response.originalQuery}
            </strong>
          </div>
        )}

      {/* Empty Search / Browse All Separate Cards */}
      {!hasExecutedQuery && (
        <CorpusDirectoryCards
          documents={allDocuments}
          hasActiveCorpus={hasActiveCorpus}
          selectedDocId={selectedDocId}
          onSelectDocument={onSelectDocument}
        />
      )}

      {/* Punctuation-only Empty Query State */}
      {hasExecutedQuery && !hasParsedUnits && (
        <div className="kestrel-glass rounded-[8px] px-4 py-12 text-center">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--kestrel-text)' }}
          >
            Enter at least one alphanumeric term or quoted phrase
          </p>
          <p
            className="mt-1 text-xs"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Punctuation-only input has no searchable tokens after
            normalization.
          </p>
        </div>
      )}

      {/* Zero Match State */}
      {hasExecutedQuery && hasParsedUnits && response.results.length === 0 && (
        <div className="kestrel-glass rounded-[8px] px-4 py-12 text-center">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--kestrel-text)' }}
          >
            No matching documents found
          </p>
          <p
            className="mt-1 text-xs"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            {logicMode === 'AND' &&
            response.query.terms.length + response.query.phrases.length > 1
              ? 'AND mode requires every search term and phrase to appear in the same document. Switch to OR mode or adjust your query.'
              : response.query.phrases.length > 0
                ? 'Exact phrases require consecutive words in the same order.'
                : 'Try another keyword or clear your query to browse all documents.'}
          </p>
          <button
            type="button"
            onClick={onClearSearch}
            className="kestrel-btn-primary mt-4 inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium"
          >
            Clear query
          </button>
        </div>
      )}

      {/* Stacked Separate Ranked Result Cards + Pagination */}
      {hasExecutedQuery && hasParsedUnits && sortedResults.length > 0 && (
        <div className="flex flex-col gap-3.5">
          {paginatedResults.map((result, index) => {
            const isSelected = result.document.id === selectedDocId;
            const isKeyboardActive = index === activeResultNavIndex;
            const globalResultNumber = pageStartIndex + index + 1;

            return (
              <article
                key={result.document.id}
                ref={(el) => {
                  resultCardRefs.current[index] = el;
                }}
                onPointerMove={handleCardPointerMove}
                className="kestrel-card-interactive kestrel-reveal rounded-[8px] p-4 sm:p-5"
                style={{
                  animationDelay: `${Math.min(index * 60, 360)}ms`,
                  borderColor:
                    isKeyboardActive || isSelected ? '#2563EB' : undefined,
                  boxShadow: isKeyboardActive
                    ? '0 0 0 1px #2563EB'
                    : undefined,
                }}
              >
                <div className="relative z-10 flex flex-col gap-3">
                  {/* Top Row: Rank Badge + Editorial Sans Document Title & Path + Word Count */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2.5">
                        <span
                          className="shrink-0 font-mono text-xs font-semibold tabular-nums"
                          style={{ color: '#2563EB' }}
                        >
                          #{String(globalResultNumber).padStart(2, '0')}
                        </span>
                        <h3
                          className="truncate text-[16px] font-medium leading-snug tracking-[-0.015em]"
                          style={{ color: 'var(--kestrel-text)' }}
                          title={result.document.name}
                        >
                          {result.document.name}
                        </h3>
                      </div>
                      <p
                        className="mt-1 truncate font-mono text-[11px]"
                        style={{ color: 'var(--kestrel-text-subtle)' }}
                        title={result.document.path}
                      >
                        {result.document.path}
                      </p>
                    </div>

                    <span
                      className="shrink-0 font-mono text-[11px] tabular-nums"
                      style={{ color: 'var(--kestrel-text-subtle)' }}
                    >
                      {formatWordCount(result.document.tokenCount)}
                    </span>
                  </div>

                  {/* Eye-Soothing Editorial Serif Snippet */}
                  <p
                    className="font-reading text-[14px] leading-[1.62]"
                    style={{ color: 'var(--kestrel-snippet-ink)' }}
                  >
                    {result.snippet.leadingEllipsis && (
                      <span style={{ color: 'var(--kestrel-text-subtle)' }}>
                        ...{' '}
                      </span>
                    )}
                    {result.snippet.segments.map((seg, segIdx) =>
                      seg.highlight ? (
                        <mark
                          key={segIdx}
                          className="rounded-[3px] px-1 py-0.5 font-medium"
                          style={{
                            backgroundColor:
                              seg.kind === 'phrase'
                                ? 'var(--kestrel-highlight-phrase-bg)'
                                : 'var(--kestrel-highlight-bg)',
                            color: 'var(--kestrel-highlight-text)',
                          }}
                        >
                          {seg.text}
                        </mark>
                      ) : (
                        <span key={segIdx}>{seg.text}</span>
                      ),
                    )}
                    {result.snippet.trailingEllipsis && (
                      <span style={{ color: 'var(--kestrel-text-subtle)' }}>
                        {' '}
                        ...
                      </span>
                    )}
                  </p>

                  {/* Bottom Row: Copy Snippet + Open Document Glass Buttons (Bottom-Right) */}
                  <div
                    className="flex flex-wrap items-center justify-end gap-2 border-t pt-3"
                    style={{ borderColor: 'var(--kestrel-border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => void handleCopySnippet(result)}
                      className="kestrel-btn-glass inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      {copiedResultId === result.document.id ? (
                        <>
                          <Check
                            className="h-3.5 w-3.5 text-[#059669] dark:text-[#10B981]"
                            aria-hidden="true"
                          />
                          <span className="text-[#059669] dark:text-[#10B981]">
                            Copied
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copy Snippet</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectResult(result)}
                      className="kestrel-btn-glass inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      <span>Open Document</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {totalPages > 1 && (
            <nav
              aria-label="Search results pagination"
              className="kestrel-glass flex flex-wrap items-center justify-between gap-3 rounded-[8px] px-4 py-3"
            >
              <button
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => {
                  setCurrentPage((prev) => Math.max(1, prev - 1));
                  setActiveResultNavIndex(-1);
                  scrollResultsToTop();
                }}
                className="kestrel-btn-glass inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <span
                className="font-mono text-xs tabular-nums"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Page{' '}
                <strong style={{ color: 'var(--kestrel-text)' }}>
                  {safeCurrentPage}
                </strong>{' '}
                of{' '}
                <strong style={{ color: 'var(--kestrel-text)' }}>
                  {totalPages}
                </strong>
              </span>

              <button
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => {
                  setCurrentPage((prev) => Math.min(totalPages, prev + 1));
                  setActiveResultNavIndex(-1);
                  scrollResultsToTop();
                }}
                className="kestrel-btn-glass inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}

function CorpusDirectoryCards({
  documents,
  hasActiveCorpus,
  selectedDocId,
  onSelectDocument,
}: {
  documents: IndexedDocument[];
  hasActiveCorpus: boolean;
  selectedDocId: string | null;
  onSelectDocument: (doc: IndexedDocument) => void;
}) {
  if (documents.length === 0) {
    return (
      <div className="kestrel-glass rounded-[8px] px-4 py-12 text-center">
        <p
          className="text-sm font-medium"
          style={{ color: 'var(--kestrel-text)' }}
        >
          {hasActiveCorpus
            ? 'No searchable documents loaded'
            : 'No active corpus selected'}
        </p>
        <p
          className="mt-1 text-xs"
          style={{ color: 'var(--kestrel-text-muted)' }}
        >
          {hasActiveCorpus
            ? 'Use Add File or +Upload to ingest text files into this corpus.'
            : 'Click +Upload to create a new corpus from files, folders, or sample notes.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      {documents.map((doc, idx) => {
        const isSelected = doc.id === selectedDocId;
        const previewLine = doc.content.replace(/\s+/g, ' ').trim().slice(0, 175);
        return (
          <article
            key={doc.id}
            onPointerMove={handleCardPointerMove}
            className="kestrel-card-interactive kestrel-reveal rounded-[8px] p-4 sm:p-5"
            style={{
              animationDelay: `${Math.min(idx * 60, 360)}ms`,
              borderColor: isSelected ? '#2563EB' : undefined,
            }}
          >
            <div className="relative z-10 flex flex-col gap-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3
                    className="truncate text-[16px] font-medium leading-snug tracking-[-0.015em]"
                    style={{ color: 'var(--kestrel-text)' }}
                    title={doc.name}
                  >
                    {doc.name}
                  </h3>
                  <p
                    className="mt-0.5 truncate font-mono text-[11px]"
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                  >
                    {doc.path}
                  </p>
                </div>

                <span
                  className="shrink-0 font-mono text-[11px] tabular-nums"
                  style={{ color: 'var(--kestrel-text-subtle)' }}
                >
                  {formatWordCount(doc.tokenCount)}
                </span>
              </div>

              <p
                className="font-reading text-[14px] leading-[1.62]"
                style={{ color: 'var(--kestrel-snippet-ink)' }}
              >
                {previewLine}
                {doc.content.length > 175 ? ' ...' : ''}
              </p>

              <div
                className="flex items-center justify-end border-t pt-3"
                style={{ borderColor: 'var(--kestrel-border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => onSelectDocument(doc)}
                  className="kestrel-btn-glass inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  <span>Open Document</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
