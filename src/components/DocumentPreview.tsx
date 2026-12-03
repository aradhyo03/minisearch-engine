import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, X } from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';
import type {
  IndexedDocument,
  MatchSpan,
  SearchResult,
} from '../types/search';

interface DocumentPreviewProps {
  document: IndexedDocument | null;
  activeResult: SearchResult | null;
  totalDocuments: number;
  currentDocumentIndex: number;
  onNavigateDocument: (direction: 'prev' | 'next') => void;
  onClose: () => void;
}

function renderHighlightedContent(content: string, spans: MatchSpan[]) {
  if (spans.length === 0) {
    return <span>{content}</span>;
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  spans.forEach((span, idx) => {
    const start = Math.max(cursor, span.start);
    const end = Math.min(content.length, span.end);

    if (start > cursor) {
      nodes.push(
        <span key={`plain-${idx}`}>{content.slice(cursor, start)}</span>,
      );
    }

    if (end > start) {
      nodes.push(
        <mark
          key={`match-${idx}`}
          data-first-match={idx === 0 ? 'true' : undefined}
          className="rounded-[3px] px-0.5 font-medium"
          style={{
            backgroundColor:
              span.kind === 'phrase'
                ? 'var(--kestrel-highlight-phrase-bg)'
                : 'var(--kestrel-highlight-bg)',
            color: 'var(--kestrel-highlight-text)',
          }}
        >
          {content.slice(start, end)}
        </mark>,
      );
    }

    cursor = end;
  });

  if (cursor < content.length) {
    nodes.push(<span key="tail">{content.slice(cursor)}</span>);
  }

  return nodes;
}

export function DocumentPreview({
  document,
  activeResult,
  totalDocuments,
  currentDocumentIndex,
  onNavigateDocument,
  onClose,
}: DocumentPreviewProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const previousDocIdRef = useRef<string | null>(null);
  const [copiedDocId, setCopiedDocId] = useState<string | null>(null);

  const isOpen = document !== null;
  const hasPosition =
    totalDocuments > 0 &&
    currentDocumentIndex >= 0 &&
    currentDocumentIndex < totalDocuments;
  const canGoPrev = hasPosition && currentDocumentIndex > 0;
  const canGoNext = hasPosition && currentDocumentIndex < totalDocuments - 1;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Focus Close button when modal initially opens
  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 40);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen]);

  // Modal keyboard controls: Escape to close, ArrowLeft / ArrowRight to step between documents
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (event.key === 'ArrowLeft' && canGoPrev) {
        event.preventDefault();
        onNavigateDocument('prev');
      } else if (event.key === 'ArrowRight' && canGoNext) {
        event.preventDefault();
        onNavigateDocument('next');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [canGoNext, canGoPrev, isOpen, onClose, onNavigateDocument]);

  // Reset scroll position to the top when switching between open documents,
  // and scroll to first match when initially opening a search result
  useEffect(() => {
    const currentId = document?.id ?? null;
    const previousId = previousDocIdRef.current;
    previousDocIdRef.current = currentId;

    if (!document || !scrollContainerRef.current) return;

    if (previousId !== null && previousId !== currentId) {
      scrollContainerRef.current.scrollTop = 0;
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const firstMark = scrollContainerRef.current.querySelector(
      '[data-first-match="true"]',
    );
    if (firstMark instanceof HTMLElement) {
      firstMark.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    } else {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [document?.id, activeResult?.matchSpans.length]);

  if (!document) {
    return null;
  }

  const isCopied = copiedDocId === document.id;

  const handleCopyDocument = async () => {
    const ok = await copyTextToClipboard(document.content);
    if (!ok) return;

    setCopiedDocId(document.id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedDocId(null);
      copyTimerRef.current = null;
    }, 1800);
  };

  const spans = activeResult?.matchSpans ?? [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Document reader: ${document.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Blurred Backdrop Overlay */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/45 dark:bg-black/60 transition-opacity"
        style={{
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      />

      {/* Centered Document Reader Modal */}
      <article
        className="kestrel-reveal relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[8px] border shadow-2xl"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
        }}
      >
        {/* Modal Header */}
        <div
          className="flex flex-col gap-2 border-b px-5 py-4"
          style={{
            backgroundColor: 'var(--kestrel-surface)',
            borderColor: 'var(--kestrel-border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2.5">
                <h2
                  className="truncate text-base font-medium leading-snug tracking-[-0.015em]"
                  style={{ color: 'var(--kestrel-text)' }}
                  title={document.name}
                >
                  {document.name}
                </h2>
                {activeResult && (
                  <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                    #{String(activeResult.rank).padStart(2, '0')}
                  </span>
                )}
              </div>
              <p
                className="mt-0.5 truncate font-mono text-xs"
                style={{ color: 'var(--kestrel-text-subtle)' }}
                title={document.path}
              >
                {document.path}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyDocument()}
                className="kestrel-btn-glass inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] px-2.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                {isCopied ? (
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
                    <span>Copy Document</span>
                  </>
                )}
              </button>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close document reader"
                className="kestrel-btn-glass inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>
          </div>
        </div>

        {/* Full Document Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-7"
        >
          <div
            className="mx-auto max-w-[68ch] whitespace-pre-wrap break-words font-reading text-[15.5px] leading-[1.76]"
            style={{ color: 'var(--kestrel-reading-ink)' }}
          >
            {renderHighlightedContent(document.content, spans)}
          </div>
        </div>

        {/* Modal Footer: Previous / Document X of Y / Next Navigation */}
        {hasPosition && (
          <nav
            aria-label="Document reader navigation"
            className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
            style={{
              backgroundColor: 'var(--kestrel-surface)',
              borderColor: 'var(--kestrel-border)',
            }}
          >
            <button
              type="button"
              disabled={!canGoPrev}
              onClick={() => onNavigateDocument('prev')}
              className="kestrel-btn-glass inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-xs font-medium leading-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous Document</span>
            </button>

            <span
              className="font-mono text-xs leading-none tabular-nums"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Document{' '}
              <strong style={{ color: 'var(--kestrel-text)' }}>
                {currentDocumentIndex + 1}
              </strong>{' '}
              of{' '}
              <strong style={{ color: 'var(--kestrel-text)' }}>
                {totalDocuments}
              </strong>
            </span>

            <button
              type="button"
              disabled={!canGoNext}
              onClick={() => onNavigateDocument('next')}
              className="kestrel-btn-glass inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[6px] px-3 text-xs font-medium leading-none disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <span>Next Document</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </nav>
        )}
      </article>
    </div>
  );
}
