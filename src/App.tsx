import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, LogIn, Plus } from 'lucide-react';
import { AnalyticsView } from './components/AnalyticsView';
import { AuthDrawer } from './components/AuthDrawer';
import {
  ConfirmDialog,
  type PendingConfirmAction,
} from './components/ConfirmDialog';
import { DocumentPreview } from './components/DocumentPreview';
import { Footer } from './components/Footer';
import { GoogleAccountModal } from './components/GoogleAccountModal';
import { HomeView } from './components/HomeView';
import { IndexInspector } from './components/IndexInspector';
import { IngestionPanel } from './components/IngestionPanel';
import { KestrelBackdrop } from './components/KestrelBackdrop';
import { LegalModal } from './components/LegalModal';
import { SearchResults } from './components/SearchResults';
import { ToastNotification } from './components/ToastNotification';
import { TopBar, type AppView, type ThemeMode } from './components/TopBar';
import { UploadModal } from './components/UploadModal';
import {
  createEmptyIngestionSummary,
  ingestFiles,
  removeDocumentFromSummary,
} from './engine/ingestion';
import { buildInvertedIndex } from './engine/indexer';
import { searchIndex } from './engine/searcher';
import {
  GUEST_ACTION_LIMIT,
  type AuthDrawerMode,
  type AuthUser,
  type PendingGuestAction,
} from './types/auth';
import type { QueryMode, SearchSessionRecord } from './types/analytics';
import type {
  CorpusRecord,
  ToastMessage,
  UploadModalMode,
} from './types/corpus';
import type {
  IndexedDocument,
  IngestionSummary,
  PageSizeOption,
  QueryLogicMode,
  ResultSortOption,
} from './types/search';
import {
  GUEST_WORKSPACE_SCOPE,
  getWorkspaceScopeKey,
  loadPersistedCorporaState,
  savePersistedCorporaState,
} from './utils/storage';

const THEME_STORAGE_KEY = 'minisearch-kestrel-theme';
const SESSION_STORAGE_KEY = 'minisearch-session';
const SEARCH_QUOTA_STORAGE_KEY = 'minisearch-guest-searches-used';
const ACTIVE_VIEW_STORAGE_KEY = 'minisearch-active-view';
const EMPTY_SUMMARY: IngestionSummary = createEmptyIngestionSummary();

function createCorpusId(): string {
  return `corpus-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadSavedUser(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser> & { provider?: string };
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.email === 'string' &&
      parsed.email &&
      (parsed.provider === 'local' || parsed.provider === 'google')
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        provider: parsed.provider,
        signedIn: parsed.signedIn ?? true,
        signedInAt:
          typeof parsed.signedInAt === 'string'
            ? parsed.signedInAt
            : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function loadSavedGuestSearches(): number {
  try {
    const raw = window.localStorage.getItem(SEARCH_QUOTA_STORAGE_KEY);
    if (!raw) return 0;
    const num = Number.parseInt(raw, 10);
    if (Number.isNaN(num)) return 0;
    return Math.min(GUEST_ACTION_LIMIT, Math.max(0, num));
  } catch {
    return 0;
  }
}

function loadInitialAppView(): AppView {
  if (typeof window === 'undefined') return 'home';
  const savedUser = loadSavedUser();
  if (!savedUser) {
    try {
      window.localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, 'home');
    } catch {}
    return 'home';
  }
  try {
    const saved = window.localStorage.getItem(ACTIVE_VIEW_STORAGE_KEY);
    if (saved === 'workspace' || saved === 'index' || saved === 'analytics') {
      return saved;
    }
  } catch {}
  return 'workspace';
}

interface WorkspaceState {
  scopeKey: string;
  corpora: CorpusRecord[];
  activeCorpusId: string | null;
}

function createDefaultWorkspaceState(scopeKey: string): WorkspaceState {
  return {
    scopeKey,
    corpora: [],
    activeCorpusId: null,
  };
}

function loadOrCreateWorkspaceState(scopeKey: string): WorkspaceState {
  const restored = loadPersistedCorporaState(scopeKey);
  if (restored) {
    return {
      scopeKey,
      corpora: restored.corpora,
      activeCorpusId: restored.activeCorpusId,
    };
  }
  const fresh = createDefaultWorkspaceState(scopeKey);
  savePersistedCorporaState(scopeKey, fresh.corpora, fresh.activeCorpusId);
  return fresh;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  const [activeView, setActiveView] = useState<AppView>(loadInitialAppView);
  const handleSelectView = useCallback((nextView: AppView) => {
    setActiveView(nextView);
    try {
      window.localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, nextView);
    } catch {}
  }, []);

  const [initialUser] = useState<AuthUser | null>(() =>
    typeof window !== 'undefined' ? loadSavedUser() : null,
  );
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const currentScopeKey = getWorkspaceScopeKey(user);

  const [guestSearchesUsed, setGuestSearchesUsed] = useState<number>(() =>
    typeof window !== 'undefined' ? loadSavedGuestSearches() : 0,
  );

  const [authDrawerOpen, setAuthDrawerOpen] = useState(false);
  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms' | null>(null);
  const [authDrawerMode, setAuthDrawerMode] =
    useState<AuthDrawerMode>('signin');
  const [quotaBlockedNotice, setQuotaBlockedNotice] = useState(false);
  const [pendingAction, setPendingAction] =
    useState<PendingGuestAction | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    loadOrCreateWorkspaceState(getWorkspaceScopeKey(initialUser)),
  );
  const workspaceRef = useRef<WorkspaceState>(workspace);
  workspaceRef.current = workspace;

  const corpora = workspace.corpora;
  const activeCorpusId = workspace.activeCorpusId;
  const corporaRef = useRef<CorpusRecord[]>(corpora);
  corporaRef.current = corpora;
  const activeCorpusIdRef = useRef<string | null>(activeCorpusId);
  activeCorpusIdRef.current = activeCorpusId;

  const activeCorpus = useMemo(() => {
    if (corpora.length === 0) return null;
    if (activeCorpusId) {
      const found = corpora.find((c) => c.id === activeCorpusId);
      if (found) return found;
    }
    return corpora[0];
  }, [corpora, activeCorpusId]);

  const activeSummary = activeCorpus?.summary ?? EMPTY_SUMMARY;
  const lastIndexedAt = activeCorpus ? activeCorpus.lastIndexedAt : null;
  const searchHistory = useMemo(
    () => activeCorpus?.analytics ?? [],
    [activeCorpus],
  );

  const [isIngesting, setIsIngesting] = useState(false);
  const [uploadModalState, setUploadModalState] = useState<{
    isOpen: boolean;
    initialMode: UploadModalMode;
    targetCorpusId: string | null;
  }>({
    isOpen: false,
    initialMode: 'create',
    targetCorpusId: null,
  });

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [draftQuery, setDraftQuery] = useState('');
  const [executedQuery, setExecutedQuery] = useState('');
  const [searchLiteralOnly, setSearchLiteralOnly] = useState(false);
  const [logicMode, setLogicMode] = useState<QueryLogicMode>('OR');
  const logicModeRef = useRef<QueryLogicMode>(logicMode);
  logicModeRef.current = logicMode;
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);
  const [sortBy, setSortBy] = useState<ResultSortOption>('relevance');
  const [focusSearchSignal, setFocusSearchSignal] = useState(0);

  // Modal opens strictly when user clicks "Open Document" or selects a file
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] =
    useState<PendingConfirmAction | null>(null);
  const workspaceResultsScrollRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' = 'success') => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const nextId = Date.now() + Math.random();
      setToast({ id: nextId, message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3200);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Sync `.dark` class on <html> for Tailwind v4 @custom-variant dark and Kestrel CSS tokens
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Persist active view across browser refreshes
  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, activeView);
    } catch {
      // Ignore storage errors
    }
  }, [activeView]);

  // Silently persist guest search count (strictly for unauthenticated guest sessions)
  useEffect(() => {
    if (user) return;
    try {
      window.localStorage.setItem(
        SEARCH_QUOTA_STORAGE_KEY,
        String(guestSearchesUsed),
      );
    } catch {
      // Ignore storage errors
    }
  }, [guestSearchesUsed, user]);

  // Persist account-isolated multi-corpus state & per-corpus analytics across refreshes
  useEffect(() => {
    if (workspace.scopeKey !== currentScopeKey) return;
    savePersistedCorporaState(
      workspace.scopeKey,
      workspace.corpora,
      workspace.activeCorpusId,
    );
  }, [workspace, currentScopeKey]);

  // Global keyboard shortcut: '/' or Ctrl+K / Cmd+K focuses Workspace search bar
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const hasOpenModalOrDrawer =
        selectedDocId !== null ||
        authDrawerOpen ||
        pendingConfirm !== null ||
        uploadModalState.isOpen;
      if (hasOpenModalOrDrawer) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTypingElement =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      const isSlashShortcut =
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isTypingElement;

      const isCommandKShortcut =
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key.toLowerCase() === 'k';

      if (isSlashShortcut || isCommandKShortcut) {
        event.preventDefault();
        setActiveView('workspace');
        setFocusSearchSignal((prev) => prev + 1);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    authDrawerOpen,
    pendingConfirm,
    selectedDocId,
    uploadModalState.isOpen,
  ]);

  // Rebuild inverted index deterministically whenever the active corpus changes
  const invertedIndex = useMemo(
    () => buildInvertedIndex(activeSummary.indexedDocuments),
    [activeSummary.indexedDocuments],
  );
  const invertedIndexRef = useRef(invertedIndex);
  invertedIndexRef.current = invertedIndex;

  // Evaluate committed search query against the active corpus's inverted index
  const searchResponse = useMemo(
    () =>
      searchIndex(invertedIndex, executedQuery, {
        disableTypoCorrection: searchLiteralOnly,
        logicMode,
      }),
    [invertedIndex, executedQuery, searchLiteralOnly, logicMode],
  );

  const sortedResults = useMemo(() => {
    const base = [...searchResponse.results];
    if (sortBy === 'filename') {
      base.sort(
        (a, b) =>
          a.document.name.localeCompare(b.document.name, undefined, {
            sensitivity: 'base',
          }) ||
          a.document.path.localeCompare(b.document.path, undefined, {
            sensitivity: 'base',
          }) ||
          a.rank - b.rank,
      );
    } else if (sortBy === 'length') {
      base.sort(
        (a, b) => b.document.tokenCount - a.document.tokenCount || a.rank - b.rank,
      );
    }
    return base;
  }, [searchResponse.results, sortBy]);

  const hasExecutedQuery = executedQuery.trim().length > 0;

  const activeResultIndex = useMemo(() => {
    if (!hasExecutedQuery || !selectedDocId) return -1;
    return sortedResults.findIndex(
      (result) => result.document.id === selectedDocId,
    );
  }, [hasExecutedQuery, sortedResults, selectedDocId]);

  const activeResult =
    activeResultIndex >= 0 ? sortedResults[activeResultIndex] : null;

  const selectedDocument: IndexedDocument | null = useMemo(() => {
    if (!selectedDocId) return null;
    if (hasExecutedQuery && activeResult) {
      return activeResult.document;
    }
    return invertedIndex.documentsById.get(selectedDocId) ?? null;
  }, [
    activeResult,
    hasExecutedQuery,
    invertedIndex.documentsById,
    selectedDocId,
  ]);

  const orderedNavigationDocs = useMemo(() => {
    if (hasExecutedQuery && activeResultIndex >= 0) {
      return sortedResults.map((result) => result.document);
    }
    return activeSummary.indexedDocuments;
  }, [
    activeResultIndex,
    activeSummary.indexedDocuments,
    hasExecutedQuery,
    sortedResults,
  ]);

  const activeDocumentIndex = useMemo(() => {
    if (!selectedDocId) return -1;
    return orderedNavigationDocs.findIndex((doc) => doc.id === selectedDocId);
  }, [orderedNavigationDocs, selectedDocId]);

  const openAuthDrawer = useCallback(
    (mode: AuthDrawerMode, triggeredByQuota = false) => {
      setAuthDrawerMode(mode);
      if (triggeredByQuota) {
        setQuotaBlockedNotice(true);
      }
      setAuthDrawerOpen(true);
    },
    [],
  );

  const handleOpenCreateUpload = useCallback(() => {
    setUploadModalState({
      isOpen: true,
      initialMode: 'create',
      targetCorpusId: activeCorpusIdRef.current,
    });
  }, []);

  const handleRequestAddFilesToCorpus = useCallback((corpusId: string) => {
    setWorkspace((prev) => ({ ...prev, activeCorpusId: corpusId }));
    setSelectedDocId(null);
    setUploadModalState({
      isOpen: true,
      initialMode: 'update',
      targetCorpusId: corpusId,
    });
  }, []);

  const handleSelectCorpus = useCallback((corpusId: string) => {
    setWorkspace((prev) => ({ ...prev, activeCorpusId: corpusId }));
    setSelectedDocId(null);
  }, []);

  const handleRenameCorpus = useCallback(
    (corpusId: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setWorkspace((prev) => ({
        ...prev,
        corpora: prev.corpora.map((c) =>
          c.id === corpusId ? { ...c, name: trimmed } : c,
        ),
      }));
      showToast('Corpus renamed');
    },
    [showToast],
  );

  const handleUploadFiles = useCallback(
    async ({
      mode,
      corpusName,
      files,
      source,
      targetCorpusId,
    }: {
      mode: UploadModalMode;
      corpusName: string;
      files: File[];
      source: 'file' | 'folder';
      targetCorpusId?: string;
    }) => {
      if (files.length === 0) return;
      setIsIngesting(true);

      try {
        const now = Date.now();
        if (mode === 'create') {
          const summary = await ingestFiles(files, source);
          const newCorpus: CorpusRecord = {
            id: createCorpusId(),
            name: corpusName.trim() || 'New Corpus',
            summary,
            lastIndexedAt: now,
            analytics: [],
            createdAt: now,
          };
          setWorkspace((prev) => ({
            ...prev,
            corpora: [...prev.corpora, newCorpus],
            activeCorpusId: newCorpus.id,
          }));
          setSelectedDocId(null);
          setUploadModalState((prev) => ({ ...prev, isOpen: false }));
          showToast('Corpus created successfully');
          return;
        }

        const resolvedTargetId = targetCorpusId ?? activeCorpusIdRef.current;
        const target = corporaRef.current.find(
          (c) => c.id === resolvedTargetId,
        );
        if (!target) {
          const summary = await ingestFiles(files, source);
          const newCorpus: CorpusRecord = {
            id: createCorpusId(),
            name: corpusName.trim() || 'New Corpus',
            summary,
            lastIndexedAt: now,
            analytics: [],
            createdAt: now,
          };
          setWorkspace((prev) => ({
            ...prev,
            corpora: [...prev.corpora, newCorpus],
            activeCorpusId: newCorpus.id,
          }));
          setSelectedDocId(null);
          setUploadModalState((prev) => ({ ...prev, isOpen: false }));
          showToast('Corpus created successfully');
          return;
        }

        const updatedSummary = await ingestFiles(files, source, target.summary);
        setWorkspace((prev) => ({
          ...prev,
          corpora: prev.corpora.map((c) =>
            c.id === target.id
              ? { ...c, summary: updatedSummary, lastIndexedAt: now }
              : c,
          ),
          activeCorpusId: target.id,
        }));
        setSelectedDocId(null);
        setUploadModalState((prev) => ({ ...prev, isOpen: false }));
        showToast('Files updated successfully');
      } finally {
        setIsIngesting(false);
      }
    },
    [showToast],
  );

  const handleUploadSample = useCallback(
    async ({
      mode,
      corpusName,
      targetCorpusId,
    }: {
      mode: UploadModalMode;
      corpusName?: string;
      targetCorpusId?: string;
    }) => {
      // no-op or placeholder if sample upload is removed
    },
    [],
  );

  const handleRequestRemoveDocument = useCallback(
    (doc: IndexedDocument) => {
      setPendingConfirm({
        type: 'remove-file',
        document: doc,
        corpusName: activeCorpus?.name ?? 'Corpus',
      });
    },
    [activeCorpus?.name],
  );

  const handleRequestDeleteCorpus = useCallback((corpus: CorpusRecord) => {
    setPendingConfirm({
      type: 'delete-corpus',
      corpusId: corpus.id,
      corpusName: corpus.name,
      indexedCount: corpus.summary.indexedCount,
      totalScanned: corpus.summary.totalScanned,
    });
  }, []);

  const handleConfirmDestructiveAction = useCallback(() => {
    if (!pendingConfirm) return;
    const now = Date.now();

    if (pendingConfirm.type === 'remove-file') {
      const targetDocId = pendingConfirm.document.id;
      const targetCorpusId = activeCorpusIdRef.current;
      if (targetCorpusId) {
        setWorkspace((prev) => ({
          ...prev,
          corpora: prev.corpora.map((corpus) =>
            corpus.id === targetCorpusId
              ? {
                  ...corpus,
                  summary: removeDocumentFromSummary(
                    corpus.summary,
                    targetDocId,
                  ),
                  lastIndexedAt: now,
                }
              : corpus,
          ),
        }));
      }
      setSelectedDocId((prevSelected) =>
        prevSelected === targetDocId ? null : prevSelected,
      );
      showToast('File removed from corpus');
    } else {
      const deletedCorpusId = pendingConfirm.corpusId;
      setWorkspace((prev) => {
        const remaining = prev.corpora.filter((c) => c.id !== deletedCorpusId);
        const nextActiveId =
          prev.activeCorpusId === deletedCorpusId
            ? remaining.length > 0
              ? remaining[0].id
              : null
            : prev.activeCorpusId;
        return {
          ...prev,
          corpora: remaining,
          activeCorpusId: nextActiveId,
        };
      });
      if (activeCorpusIdRef.current === deletedCorpusId) {
        setSelectedDocId(null);
      }
      showToast('Corpus deleted');
    }

    setPendingConfirm(null);
  }, [pendingConfirm, showToast]);

  const runSearchQuery = useCallback(
    (nextQuery: string, disableTypoCorrection = false) => {
      const trimmed = nextQuery.trim();
      setDraftQuery(nextQuery);
      setExecutedQuery(trimmed);
      setSearchLiteralOnly(disableTypoCorrection);
      setSelectedDocId(null);

      const targetCorpusId = activeCorpusIdRef.current;
      if (trimmed.length > 0 && targetCorpusId) {
        const activeMode: QueryMode = logicModeRef.current;
        const response = searchIndex(invertedIndexRef.current, trimmed, {
          disableTypoCorrection,
          logicMode: activeMode,
        });

        const loggedQuery =
          !disableTypoCorrection &&
          response.correctedQuery &&
          !response.usedLiteralFallback
            ? response.correctedQuery
            : trimmed;

        const record: SearchSessionRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          query: loggedQuery,
          mode: activeMode,
          resultCount: response.results.length,
          latencyMs: response.queryTimeMs,
          status: response.results.length > 0 ? 'Matched' : 'Zero results',
          timestamp: Date.now(),
        };

        setWorkspace((prev) => ({
          ...prev,
          corpora: prev.corpora.map((corpus) =>
            corpus.id === targetCorpusId
              ? { ...corpus, analytics: [record, ...corpus.analytics] }
              : corpus,
          ),
        }));
      }
    },
    [],
  );

  const handleExecuteSearch = useCallback(
    (queryToRun: string) => {
      const trimmed = queryToRun.trim();
      if (!trimmed) {
        setDraftQuery('');
        setExecutedQuery('');
        setSearchLiteralOnly(false);
        return;
      }

      if (!user) {
        if (guestSearchesUsed >= GUEST_ACTION_LIMIT) {
          setPendingAction({ type: 'search', query: trimmed });
          openAuthDrawer('signin', true);
          return;
        }
        setGuestSearchesUsed((prev) =>
          Math.min(GUEST_ACTION_LIMIT, prev + 1),
        );
      }

      runSearchQuery(trimmed, false);
    },
    [guestSearchesUsed, openAuthDrawer, runSearchQuery, user],
  );

  const handleSearchLiteralInstead = useCallback(
    (literalQuery: string) => {
      const trimmed = literalQuery.trim();
      if (!trimmed) return;
      runSearchQuery(trimmed, true);
    },
    [runSearchQuery],
  );

  const handleClearSearch = useCallback(() => {
    setDraftQuery('');
    setExecutedQuery('');
    setSearchLiteralOnly(false);
    setSelectedDocId(null);
  }, []);

  const handleClearAnalytics = useCallback(() => {
    const targetCorpusId = activeCorpusIdRef.current;
    if (!targetCorpusId) return;
    setWorkspace((prev) => ({
      ...prev,
      corpora: prev.corpora.map((corpus) =>
        corpus.id === targetCorpusId ? { ...corpus, analytics: [] } : corpus,
      ),
    }));
  }, []);

  const recentSearches = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of searchHistory) {
      const trimmed = item.query.trim();
      const key = trimmed.toLowerCase();
      if (!trimmed || seen.has(key)) continue;
      seen.add(key);
      list.push(trimmed);
      if (list.length >= 6) break;
    }
    return list;
  }, [searchHistory]);

  const handleOpenWorkspace = useCallback(
    (initialQuery?: string) => {
      setActiveView('workspace');
      if (initialQuery && initialQuery.trim().length > 0) {
        handleExecuteSearch(initialQuery);
      }
    },
    [handleExecuteSearch],
  );

  const handleNavigateDocument = useCallback(
    (direction: 'prev' | 'next') => {
      if (orderedNavigationDocs.length === 0 || activeDocumentIndex === -1) {
        return;
      }

      if (direction === 'prev' && activeDocumentIndex > 0) {
        setSelectedDocId(orderedNavigationDocs[activeDocumentIndex - 1].id);
      } else if (
        direction === 'next' &&
        activeDocumentIndex < orderedNavigationDocs.length - 1
      ) {
        setSelectedDocId(orderedNavigationDocs[activeDocumentIndex + 1].id);
      }
    },
    [activeDocumentIndex, orderedNavigationDocs],
  );

  const handleAuthSuccess = useCallback(
    async (authenticatedUser: AuthUser) => {
      const normalizedUser: AuthUser = {
        ...authenticatedUser,
        signedIn: true,
      };

      // Flush current workspace state under its existing scope before switching accounts
      savePersistedCorporaState(
        workspaceRef.current.scopeKey,
        workspaceRef.current.corpora,
        workspaceRef.current.activeCorpusId,
      );

      // Load or initialize the authenticated user's isolated workspace
      const nextScopeKey = getWorkspaceScopeKey(normalizedUser);
      const nextWorkspace = loadOrCreateWorkspaceState(nextScopeKey);
      const nextActiveCorpus =
        nextWorkspace.corpora.find(
          (c) => c.id === nextWorkspace.activeCorpusId,
        ) ??
        nextWorkspace.corpora[0] ??
        null;

      workspaceRef.current = nextWorkspace;
      corporaRef.current = nextWorkspace.corpora;
      activeCorpusIdRef.current = nextActiveCorpus?.id ?? null;
      invertedIndexRef.current = buildInvertedIndex(
        nextActiveCorpus?.summary.indexedDocuments ?? [],
      );

      setWorkspace(nextWorkspace);
      setUser(normalizedUser);
      setDraftQuery('');
      setExecutedQuery('');
      setSearchLiteralOnly(false);
      setSelectedDocId(null);
      setPendingConfirm(null);
      setQuotaBlockedNotice(false);
      setAuthDrawerOpen(false);

      try {
        window.localStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify(normalizedUser),
        );
      } catch {
        // Ignore storage errors
      }

      showToast(
        normalizedUser.provider === 'google'
          ? 'Signed in with Google'
          : 'Signed in successfully',
      );

      const actionToResume = pendingAction;
      setPendingAction(null);

      if (actionToResume) {
        if (actionToResume.type === 'search') {
          setActiveView('workspace');
          runSearchQuery(actionToResume.query);
        } else if (actionToResume.type === 'sample') {
          setActiveView('workspace');
          await handleUploadSample({
            mode: 'create',
            corpusName: 'Sample Notes',
          });
        } else if (actionToResume.type === 'files') {
          setActiveView('workspace');
          await handleUploadFiles({
            mode: activeCorpusIdRef.current ? 'update' : 'create',
            corpusName: 'Uploaded Corpus',
            files: actionToResume.files,
            source: actionToResume.source,
            targetCorpusId: activeCorpusIdRef.current ?? undefined,
          });
        }
      }
    },
    [
      handleUploadFiles,
      handleUploadSample,
      pendingAction,
      runSearchQuery,
      showToast,
    ],
  );

  const handleSignOut = useCallback(() => {
    // Flush current signed-in user's workspace state before returning to guest scope
    savePersistedCorporaState(
      workspaceRef.current.scopeKey,
      workspaceRef.current.corpora,
      workspaceRef.current.activeCorpusId,
    );

    const guestWorkspace = loadOrCreateWorkspaceState(GUEST_WORKSPACE_SCOPE);
    const guestActiveCorpus =
      guestWorkspace.corpora.find(
        (c) => c.id === guestWorkspace.activeCorpusId,
      ) ??
      guestWorkspace.corpora[0] ??
      null;

    workspaceRef.current = guestWorkspace;
    corporaRef.current = guestWorkspace.corpora;
    activeCorpusIdRef.current = guestActiveCorpus?.id ?? null;
    invertedIndexRef.current = buildInvertedIndex(
      guestActiveCorpus?.summary.indexedDocuments ?? [],
    );

    setUser(null);
    setWorkspace(guestWorkspace);
    setGuestSearchesUsed(loadSavedGuestSearches());
    setPendingAction(null);
    setQuotaBlockedNotice(false);
    setDraftQuery('');
    setExecutedQuery('');
    setSearchLiteralOnly(false);
    setSelectedDocId(null);
    setPendingConfirm(null);
    setUploadModalState((prev) => ({ ...prev, isOpen: false }));

    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }

    setActiveView('home');
    try {
      window.localStorage.setItem(ACTIVE_VIEW_STORAGE_KEY, 'home');
    } catch {
      // Ignore storage errors
    }

    showToast('Logged out');
  }, [showToast]);

  const uploadTargetCorpus = useMemo(() => {
    if (uploadModalState.targetCorpusId) {
      const found = corpora.find(
        (c) => c.id === uploadModalState.targetCorpusId,
      );
      if (found) return found;
    }
    return activeCorpus;
  }, [activeCorpus, corpora, uploadModalState.targetCorpusId]);

  const isWorkspaceView = activeView === 'workspace';

  return (
    <div
      className="min-h-screen flex flex-col transition-colors duration-200"
      style={{
        backgroundColor: 'var(--kestrel-bg)',
        color: 'var(--kestrel-text)',
      }}
    >
      <KestrelBackdrop />

      <div
        className={`relative z-10 flex flex-1 flex-col text-[28px] ${
          isWorkspaceView
            ? 'min-h-screen lg:h-screen lg:overflow-hidden'
            : 'min-h-screen'
        }`}
      >
        {activeView !== 'home' && (
          <TopBar
            theme={theme}
            onToggleTheme={setTheme}
            activeView={activeView}
            onSelectView={handleSelectView}
            user={user}
            onOpenAuth={(mode) => openAuthDrawer(mode, false)}
            onSignOut={handleSignOut}
          />
        )}

        <main
          className={`mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 pt-6 sm:px-6 lg:px-8 ${
            isWorkspaceView
              ? 'pb-6 lg:min-h-0 lg:overflow-hidden lg:pb-0'
              : 'pb-6'
          }`}
        >
          {/* Mobile Navigation Switcher (Non-Home views) */}
          {activeView !== 'home' && (
            <div
              role="tablist"
              aria-label="Mobile view switcher"
              className="grid shrink-0 grid-cols-3 rounded-[6px] p-0.5 md:hidden"
              style={{
                backgroundColor: 'var(--kestrel-surface-elevated)',
                border: '1px solid var(--border-interactive)',
              }}
            >
              {(['workspace', 'index', 'analytics'] as const).map((view) => {
                const active = activeView === view;
                return (
                  <button
                    key={view}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveView(view)}
                    className={`kestrel-tactile rounded-[4px] py-1.5 text-xs font-medium capitalize transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)] hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    {view}
                  </button>
                );
              })}
            </div>
          )}

          {/* Search Gate Notice (shown only after guest hits 6th search and closes drawer) */}
          {!user && quotaBlockedNotice && activeView !== 'home' && (
            <div
              role="status"
              className="kestrel-reveal flex shrink-0 flex-col gap-3 rounded-[8px] border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#EF4444]"
                  aria-hidden="true"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#DC2626] dark:text-[#EF4444]">
                    Sign in required to continue searching
                  </p>
                  <p
                    className="mt-0.5"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    You have reached the guest search limit. Sign in or create an
                    account to run unlimited searches.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openAuthDrawer('signin', true)}
                className="kestrel-btn-primary inline-flex shrink-0 items-center gap-1.5 self-start rounded-[6px] px-3 py-1.5 text-xs font-medium sm:self-center"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Log In / Sign Up</span>
              </button>
            </div>
          )}

          {/* HOME VIEW (No top navigation bar) */}
          {activeView === 'home' && (
            <HomeView
              theme={theme}
              onToggleTheme={setTheme}
              stats={invertedIndex.stats}
              ingestion={activeSummary}
              user={user}
              onOpenWorkspace={handleOpenWorkspace}
              onOpenAuth={(mode) => openAuthDrawer(mode, false)}
              onSignOut={handleSignOut}
            />
          )}

          {/* OPTION A STICKY WORKSPACE SHELL */}
          {activeView === 'workspace' && (
            <>
              <div className="kestrel-reveal flex shrink-0 flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h1
                    className="text-balance text-2xl font-normal tracking-tight sm:text-[26px]"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    Search Workspace
                  </h1>
                  <p
                    className="mt-1 text-sm"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    Manage corpora, evaluate queries, and open any result to
                    inspect full-document matches.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleOpenCreateUpload}
                  aria-label="Upload corpus or files"
                  className="kestrel-btn-primary inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-[6px] px-3.5 text-xs font-medium leading-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>

              <div className="grid grid-cols-1 items-start gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:items-stretch">
                <div className="lg:col-span-4 xl:col-span-3 lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:pb-6">
                  <IngestionPanel
                    corpora={corpora}
                    activeCorpus={activeCorpus}
                    selectedDocId={selectedDocId}
                    isIngesting={isIngesting}
                    onSelectCorpus={handleSelectCorpus}
                    onRenameCorpus={handleRenameCorpus}
                    onRequestDeleteCorpus={handleRequestDeleteCorpus}
                    onRequestAddFilesToCorpus={handleRequestAddFilesToCorpus}
                    onOpenCreateCorpus={handleOpenCreateUpload}
                    onSelectDocument={(doc) => {
                      setSelectedDocId(doc.id);
                    }}
                    onRemoveDocument={handleRequestRemoveDocument}
                  />
                </div>

                <div
                  ref={workspaceResultsScrollRef}
                  className="lg:col-span-8 xl:col-span-9 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1 pb-6"
                >
                  <SearchResults
                    draftQuery={draftQuery}
                    executedQuery={executedQuery}
                    recentSearches={recentSearches}
                    focusSignal={focusSearchSignal}
                    logicMode={logicMode}
                    onLogicModeChange={setLogicMode}
                    pageSize={pageSize}
                    onPageSizeChange={setPageSize}
                    sortBy={sortBy}
                    onSortChange={setSortBy}
                    isModalOpen={
                      selectedDocId !== null ||
                      authDrawerOpen ||
                      pendingConfirm !== null ||
                      uploadModalState.isOpen
                    }
                    onDraftQueryChange={setDraftQuery}
                    onExecuteSearch={handleExecuteSearch}
                    onSearchLiteralInstead={handleSearchLiteralInstead}
                    onClearSearch={handleClearSearch}
                    response={searchResponse}
                    sortedResults={sortedResults}
                    allDocuments={activeSummary.indexedDocuments}
                    hasActiveCorpus={activeCorpus !== null}
                    selectedDocId={selectedDocId}
                    scrollContainerRef={workspaceResultsScrollRef}
                    onSelectResult={(result) =>
                      setSelectedDocId(result.document.id)
                    }
                    onSelectDocument={(doc) => setSelectedDocId(doc.id)}
                  />
                </div>
              </div>
            </>
          )}

          {/* INDEX VIEW (Per-Corpus Metrics + Visual Flow + Active Corpus Label) */}
          {activeView === 'index' && (
            <>
              <div className="kestrel-reveal flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1
                    className="text-balance text-2xl font-normal tracking-tight sm:text-[26px]"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    Search Index
                  </h1>
                  <p
                    className="mt-1 text-sm"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    Live overview of indexed documents, vocabulary size, build
                    duration, and index freshness.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span style={{ color: 'var(--kestrel-text-subtle)' }}>
                    Active corpus
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                  >
                    ·
                  </span>
                  <span
                    className="font-mono font-semibold"
                    style={{
                      color: activeCorpus
                        ? '#2563EB'
                        : 'var(--kestrel-text-muted)',
                    }}
                  >
                    {activeCorpus ? activeCorpus.name : 'No corpus selected'}
                  </span>
                </div>
              </div>
              <IndexInspector
                index={invertedIndex}
                ingestion={activeSummary}
                lastUpdatedAt={lastIndexedAt}
              />
            </>
          )}

          {/* ANALYTICS VIEW (Per-Corpus Metrics, Latency Graph, Popular Items & Recent Activity + Active Corpus Label) */}
          {activeView === 'analytics' && (
            <>
              <div className="kestrel-reveal flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1
                    className="text-balance text-2xl font-normal tracking-tight sm:text-[26px]"
                    style={{ color: 'var(--kestrel-text)' }}
                  >
                    Search Analytics
                  </h1>
                  <p
                    className="mt-1 text-sm"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    Live session telemetry for search volume, query latency,
                    repeated terms, and recent search activity.
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span style={{ color: 'var(--kestrel-text-subtle)' }}>
                    Active corpus
                  </span>
                  <span
                    aria-hidden="true"
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                  >
                    ·
                  </span>
                  <span
                    className="font-mono font-semibold"
                    style={{
                      color: activeCorpus
                        ? '#2563EB'
                        : 'var(--kestrel-text-muted)',
                    }}
                  >
                    {activeCorpus ? activeCorpus.name : 'No corpus selected'}
                  </span>
                </div>
              </div>
              <AnalyticsView
                records={searchHistory}
                onClearActivity={handleClearAnalytics}
              />
            </>
          )}
        </main>
      </div>

      {/* Architectural Footer */}
      <Footer
        user={user}
        activeView={activeView}
        onSelectView={handleSelectView}
        onOpenAuth={() => openAuthDrawer('signin', false)}
        onOpenLegal={(type) => setLegalModalType(type)}
      />

      {/* Blurred-Backdrop Document Reader Modal */}
      <DocumentPreview
        document={selectedDocument}
        activeResult={activeResult}
        totalDocuments={orderedNavigationDocs.length}
        currentDocumentIndex={activeDocumentIndex}
        onNavigateDocument={handleNavigateDocument}
        onClose={() => setSelectedDocId(null)}
      />

      {/* Blurred-Backdrop +Upload Modal */}
      <UploadModal
        isOpen={uploadModalState.isOpen}
        initialMode={uploadModalState.initialMode}
        targetCorpus={uploadTargetCorpus}
        existingCorpusNames={corpora.map((c) => c.name)}
        isIngesting={isIngesting}
        onClose={() =>
          setUploadModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onUploadFiles={handleUploadFiles}
        onLoadSample={(params) => void handleUploadSample(params)}
      />

      {/* Left-Sliding Log In / Sign Up Drawer */}
      <AuthDrawer
        isOpen={authDrawerOpen}
        initialMode={authDrawerMode}
        quotaBlocked={quotaBlockedNotice}
        hasPendingAction={pendingAction !== null}
        onClose={() => setAuthDrawerOpen(false)}
        onSuccess={handleAuthSuccess}
        onOpenGoogleModal={() => setGoogleModalOpen(true)}
      />

      {/* Google Account Chooser Modal */}
      <GoogleAccountModal
        isOpen={googleModalOpen}
        onClose={() => setGoogleModalOpen(false)}
        onSuccess={handleAuthSuccess}
        onOpenLegal={(type) => setLegalModalType(type)}
      />

      {/* Legal Info Modal */}
      <LegalModal
        type={legalModalType}
        onClose={() => setLegalModalType(null)}
      />

      {/* Destructive Action Confirmation Dialog */}
      <ConfirmDialog
        action={pendingConfirm}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={handleConfirmDestructiveAction}
      />

      {/* Bottom-Left Auto-Dismissing Toast Notification */}
      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
