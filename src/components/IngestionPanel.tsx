import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { CorpusRecord } from '../types/corpus';
import type {
  IndexedDocument,
  IngestionSummary,
  SkippedFile,
} from '../types/search';

type SummaryTab = 'indexed' | 'empty' | 'unreadable';

interface IngestionPanelProps {
  corpora: CorpusRecord[];
  activeCorpus: CorpusRecord | null;
  selectedDocId: string | null;
  isIngesting: boolean;
  onSelectCorpus: (corpusId: string) => void;
  onRenameCorpus: (corpusId: string, nextName: string) => void;
  onRequestDeleteCorpus: (corpus: CorpusRecord) => void;
  onRequestAddFilesToCorpus: (corpusId: string) => void;
  onOpenCreateCorpus: () => void;
  onSelectDocument: (doc: IndexedDocument) => void;
  onRemoveDocument: (doc: IndexedDocument) => void;
}

interface MenuAnchorState {
  corpusId: string;
  top: number;
  left: number;
}

const EMPTY_SUMMARY: IngestionSummary = {
  totalScanned: 0,
  indexedCount: 0,
  skippedEmptyCount: 0,
  skippedUnreadableCount: 0,
  indexedDocuments: [],
  skippedEmpty: [],
  skippedUnreadable: [],
  ingestedAtMs: 0,
};

export function IngestionPanel({
  corpora,
  activeCorpus,
  selectedDocId,
  isIngesting,
  onSelectCorpus,
  onRenameCorpus,
  onRequestDeleteCorpus,
  onRequestAddFilesToCorpus,
  onOpenCreateCorpus,
  onSelectDocument,
  onRemoveDocument,
}: IngestionPanelProps) {
  const [activeTab, setActiveTab] = useState<SummaryTab>('indexed');
  const [openMenu, setOpenMenu] = useState<MenuAnchorState | null>(null);
  const [renamingCorpusId, setRenamingCorpusId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameCancelledRef = useRef(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const menuPopoverRef = useRef<HTMLDivElement>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);

  const summary = activeCorpus?.summary ?? EMPTY_SUMMARY;
  const tabIndex =
    activeTab === 'indexed' ? 0 : activeTab === 'empty' ? 1 : 2;

  useEffect(() => {
    if (renamingCorpusId) {
      renameCancelledRef.current = false;
      const timer = window.setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 15);
      return () => window.clearTimeout(timer);
    }
  }, [renamingCorpusId]);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuPopoverRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest(`[data-corpus-menu-trigger="${openMenu.corpusId}"]`)
      ) {
        return;
      }
      setOpenMenu(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpenMenu(null);
      }
    };

    const handleScrollOrResize = () => {
      setOpenMenu(null);
    };

    const listEl = listScrollRef.current;
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    listEl?.addEventListener('scroll', handleScrollOrResize, { passive: true });

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      listEl?.removeEventListener('scroll', handleScrollOrResize);
    };
  }, [openMenu]);

  const handleToggleMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    corpusId: string,
  ) => {
    event.stopPropagation();
    if (openMenu?.corpusId === corpusId) {
      setOpenMenu(null);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 148;
    const estimatedHeight = 80;
    const placeAbove = rect.bottom + 6 + estimatedHeight > window.innerHeight;
    const top = placeAbove
      ? Math.max(12, rect.top - estimatedHeight - 6)
      : rect.bottom + 6;
    const left = Math.min(
      window.innerWidth - menuWidth - 12,
      Math.max(12, rect.right - menuWidth),
    );

    setOpenMenu({ corpusId, top, left });
  };

  const commitRename = (corpus: CorpusRecord) => {
    if (renameCancelledRef.current) {
      renameCancelledRef.current = false;
      setRenamingCorpusId(null);
      return;
    }
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== corpus.name) {
      onRenameCorpus(corpus.id, trimmed);
    }
    setRenamingCorpusId(null);
  };

  const openMenuCorpus = openMenu
    ? corpora.find((c) => c.id === openMenu.corpusId) ?? null
    : null;

  return (
    <aside
      aria-label="Corpora and ingestion health"
      className="flex flex-col gap-4 lg:h-full lg:min-h-0"
    >
      {/* Box A: Corpora List Card */}
      <section
        aria-label="Corpora list"
        className="kestrel-glass kestrel-reveal flex shrink-0 flex-col rounded-[8px] p-4 max-h-[232px]"
        style={{ animationDelay: '60ms' }}
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            className="text-sm font-semibold tracking-tight"
            style={{ color: 'var(--kestrel-text)' }}
          >
            Corpora
          </h2>
          <span
            className="font-mono text-xs tabular-nums"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            {corpora.length} {corpora.length === 1 ? 'corpus' : 'corpora'}
          </span>
        </div>

        <div
          ref={listScrollRef}
          className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5"
        >
          {corpora.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center gap-2 rounded-[6px] border px-3 py-5 text-center"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <p
                className="text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                No corpora loaded yet.
              </p>
              <button
                type="button"
                disabled={isIngesting}
                onClick={onOpenCreateCorpus}
                className="kestrel-btn-primary inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload</span>
              </button>
            </div>
          ) : (
            <ul className="space-y-1">
              {corpora.map((corpus) => {
                const isActive = corpus.id === activeCorpus?.id;
                const isRenaming = renamingCorpusId === corpus.id;

                return (
                  <li
                    key={corpus.id}
                    className={`group flex items-center justify-between gap-1.5 rounded-[6px] border px-2 py-1.5 transition-all duration-200 ${
                      isActive
                        ? 'border-[rgba(37,99,235,0.5)] bg-[rgba(37,99,235,0.1)]'
                        : 'border-[var(--border-primary)] bg-[var(--kestrel-surface)] hover:border-[var(--border-interactive-hover)] dark:hover:border-[rgba(37,99,235,0.4)] hover:bg-[var(--kestrel-surface-elevated)]'
                    }`}
                  >
                    {isRenaming ? (
                      <input
                        ref={renameInputRef}
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => commitRename(corpus)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitRename(corpus);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            renameCancelledRef.current = true;
                            setRenamingCorpusId(null);
                          }
                        }}
                        aria-label={`Rename corpus ${corpus.name}`}
                        className="min-w-0 flex-1 rounded-[4px] border px-2 py-0.5 text-xs font-medium focus:border-[#2563EB] focus:outline-none"
                        style={{
                          backgroundColor: 'var(--kestrel-bg)',
                          borderColor: '#2563EB',
                          color: 'var(--kestrel-text)',
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectCorpus(corpus.id)}
                        className="kestrel-tactile flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[4px] px-1 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                      >
                        <span
                          className={`truncate text-xs font-medium transition-colors ${
                            isActive
                              ? 'font-semibold text-[#2563EB]'
                              : 'text-[var(--kestrel-text)] group-hover:text-[#2563EB]'
                          }`}
                          title={corpus.name}
                        >
                          {corpus.name}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[11px] tabular-nums transition-colors ${
                            isActive
                              ? 'text-[#2563EB]'
                              : 'text-[var(--kestrel-text-subtle)] group-hover:text-[var(--kestrel-text)]'
                          }`}
                        >
                          {corpus.summary.indexedCount}
                        </span>
                      </button>
                    )}

                    {!isRenaming && (
                      <button
                        type="button"
                        data-corpus-menu-trigger={corpus.id}
                        aria-label={`Actions for ${corpus.name}`}
                        aria-haspopup="menu"
                        aria-expanded={openMenu?.corpusId === corpus.id}
                        onClick={(e) => handleToggleMenu(e, corpus.id)}
                        className={`kestrel-tactile shrink-0 rounded-[4px] p-1 transition-colors hover:bg-black/[0.06] hover:text-[#2563EB] dark:hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                          openMenu?.corpusId === corpus.id
                            ? 'text-[#2563EB]'
                            : 'text-[var(--kestrel-text-subtle)]'
                        }`}
                      >
                        <MoreHorizontal
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Portal Popover Menu for Corpus Actions (prevents clipping inside scroll containers) */}
      {openMenu &&
        openMenuCorpus &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuPopoverRef}
            role="menu"
            aria-label={`Corpus actions for ${openMenuCorpus.name}`}
            className="kestrel-divide-y fixed z-50 w-[148px] overflow-hidden rounded-[8px] border shadow-xl backdrop-blur-md"
            style={{
              top: `${openMenu.top}px`,
              left: `${openMenu.left}px`,
              backgroundColor: 'var(--kestrel-bg)',
              borderColor: 'var(--kestrel-border-strong)',
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null);
                setRenameDraft(openMenuCorpus.name);
                setRenamingCorpusId(openMenuCorpus.id);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              style={{ color: 'var(--kestrel-text)' }}
            >
              <Pencil
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--kestrel-text-subtle)' }}
                aria-hidden="true"
              />
              <span>Rename</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null);
                onRequestDeleteCorpus(openMenuCorpus);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#DC2626] dark:text-[#EF4444] transition-colors hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>,
          document.body,
        )}

      {/* Box B: Per-Corpus Ingestion Health & File List */}
      <section
        aria-label="Ingestion health and files"
        className="kestrel-glass kestrel-reveal flex max-h-[360px] flex-col rounded-[8px] p-4 lg:min-h-0"
        style={{ animationDelay: '120ms' }}
      >
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              className="truncate text-sm font-semibold tracking-tight"
              style={{ color: 'var(--kestrel-text)' }}
            >
              Ingestion Health
            </h2>
          </div>

          {activeCorpus && (
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => onRequestAddFilesToCorpus(activeCorpus.id)}
              className="kestrel-btn-glass inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] px-2 py-1 text-[11px] font-medium disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              title={`Add files to ${activeCorpus.name}`}
            >
              <Plus className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
              <span>Add File</span>
            </button>
          )}
        </div>

        {/* Segmented Filter Tabs */}
        <div
          role="tablist"
          aria-label="Ingestion file lists"
          className="relative mt-3 grid shrink-0 grid-cols-3 rounded-[6px] p-0.5"
          style={{
            backgroundColor: 'var(--kestrel-surface-elevated)',
            border: '1px solid var(--border-interactive)',
          }}
        >
          <span
            aria-hidden="true"
            className="kestrel-spring pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(33.333%-1.5px)] rounded-[4px] bg-[#2563EB]/90"
            style={{
              transform: `translateX(${tabIndex * 100}%)`,
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.25)',
            }}
          />

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'indexed'}
            onClick={() => setActiveTab('indexed')}
            className={`kestrel-tactile relative z-10 whitespace-nowrap rounded-[4px] py-1 text-xs font-medium transition-colors ${
              activeTab === 'indexed'
                ? 'text-white'
                : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
            }`}
          >
            Indexed ({summary.indexedCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'empty'}
            onClick={() => setActiveTab('empty')}
            className={`kestrel-tactile relative z-10 whitespace-nowrap rounded-[4px] py-1 text-xs font-medium transition-colors ${
              activeTab === 'empty'
                ? 'text-white'
                : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
            }`}
          >
            Empty ({summary.skippedEmptyCount})
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'unreadable'}
            onClick={() => setActiveTab('unreadable')}
            className={`kestrel-tactile relative z-10 whitespace-nowrap rounded-[4px] py-1 text-xs font-medium transition-colors ${
              activeTab === 'unreadable'
                ? 'text-white'
                : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)]'
            }`}
          >
            Skipped ({summary.skippedUnreadableCount})
          </button>
        </div>

        {/* Bounded Scrollable File Diagnostic List */}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5">
          {!activeCorpus ? (
            <p
              className="py-6 text-center text-xs"
              style={{ color: 'var(--kestrel-text-subtle)' }}
            >
              Select or upload a corpus to inspect file health.
            </p>
          ) : (
            <>
              {activeTab === 'indexed' && (
                <IndexedList
                  documents={summary.indexedDocuments}
                  selectedDocId={selectedDocId}
                  onSelectDocument={onSelectDocument}
                  onRemoveDocument={onRemoveDocument}
                />
              )}
              {activeTab === 'empty' && (
                <SkippedList
                  files={summary.skippedEmpty}
                  emptyText="No empty or whitespace-only files detected."
                />
              )}
              {activeTab === 'unreadable' && (
                <SkippedList
                  files={summary.skippedUnreadable}
                  emptyText="No skipped, duplicate, or unreadable files."
                />
              )}
            </>
          )}
        </div>
      </section>
    </aside>
  );
}

function IndexedList({
  documents,
  selectedDocId,
  onSelectDocument,
  onRemoveDocument,
}: {
  documents: IndexedDocument[];
  selectedDocId: string | null;
  onSelectDocument: (doc: IndexedDocument) => void;
  onRemoveDocument: (doc: IndexedDocument) => void;
}) {
  if (documents.length === 0) {
    return (
      <p
        className="py-6 text-center text-xs"
        style={{ color: 'var(--kestrel-text-subtle)' }}
      >
        No searchable text files indexed.
      </p>
    );
  }

  return (
    <ul className="kestrel-divide-y">
      {documents.map((doc) => {
        const isSelected = doc.id === selectedDocId;
        return (
          <li
            key={doc.id}
            className="flex items-center justify-between gap-1.5 rounded-[5px] px-1.5 py-1 transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
            style={{
              backgroundColor: isSelected
                ? 'rgba(37, 99, 235, 0.1)'
                : undefined,
            }}
          >
            <button
              type="button"
              onClick={() => onSelectDocument(doc)}
              title={doc.path}
              className="kestrel-tactile min-w-0 flex-1 rounded-[4px] px-1 py-1 text-left focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <span
                className={`block truncate font-mono text-xs font-medium transition-colors ${
                  isSelected ? 'text-[#2563EB]' : 'text-[var(--kestrel-text)] hover:text-[#2563EB]'
                }`}
              >
                {doc.name}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onRemoveDocument(doc)}
              aria-label={`Remove ${doc.name}`}
              title="Remove from corpus"
              className="kestrel-tactile shrink-0 rounded-[4px] p-1 text-[var(--kestrel-text-subtle)] transition-colors hover:bg-red-500/10 hover:text-[#DC2626] dark:hover:text-[#EF4444] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SkippedList({
  files,
  emptyText,
}: {
  files: SkippedFile[];
  emptyText: string;
}) {
  if (files.length === 0) {
    return (
      <p
        className="py-6 text-center text-xs"
        style={{ color: 'var(--kestrel-text-subtle)' }}
      >
        {emptyText}
      </p>
    );
  }

  return (
    <ul className="kestrel-divide-y">
      {files.map((file) => (
        <li
          key={file.id}
          className="flex flex-col gap-0.5 px-2.5 py-2"
        >
          <span
            className="truncate font-mono text-xs font-medium text-[#DC2626] dark:text-[#EF4444]"
            title={file.path}
          >
            {file.name}
          </span>
          <p
            className="text-xs leading-snug"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            {file.detail}
          </p>
        </li>
      ))}
    </ul>
  );
}
