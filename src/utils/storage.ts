import type { QueryMode, SearchSessionRecord } from '../types/analytics';
import type { AuthUser } from '../types/auth';
import type { CorpusRecord } from '../types/corpus';
import type { IndexedDocument, IngestionSummary, SkippedFile } from '../types/search';

export const GUEST_WORKSPACE_SCOPE = 'minisearch_ws_guest';
const USER_WORKSPACE_PREFIX = 'minisearch_ws_user_';

// Legacy keys (migrated into GUEST_WORKSPACE_SCOPE only if guest workspace is uninitialized)
const LEGACY_CORPORA_V4_KEY = 'minisearch-corpora-v4';
const LEGACY_CORPUS_V2_KEY = 'minisearch-corpus-v2';
const LEGACY_INDEX_STATE_V2_KEY = 'minisearch-index-state-v2';
const LEGACY_ANALYTICS_V2_KEY = 'minisearch-analytics-v2';

export interface PersistedCorporaState {
  corpora: CorpusRecord[];
  activeCorpusId: string | null;
}

interface LegacyIndexState {
  cleared: boolean;
  lastIndexedAt: number;
}

export function getWorkspaceScopeKey(user: AuthUser | null): string {
  if (!user) {
    return GUEST_WORKSPACE_SCOPE;
  }
  const normalizedIdentifier =
    user.email.trim().toLowerCase() || user.id.trim().toLowerCase();
  return `${USER_WORKSPACE_PREFIX}${normalizedIdentifier}`;
}

function isValidIndexedDocument(value: unknown): value is IndexedDocument {
  if (!value || typeof value !== 'object') return false;
  const doc = value as IndexedDocument;
  return (
    typeof doc.id === 'string' &&
    typeof doc.name === 'string' &&
    typeof doc.path === 'string' &&
    typeof doc.content === 'string' &&
    typeof doc.sizeBytes === 'number' &&
    typeof doc.tokenCount === 'number' &&
    typeof doc.lineCount === 'number'
  );
}

function isValidSkippedFile(value: unknown): value is SkippedFile {
  if (!value || typeof value !== 'object') return false;
  const item = value as SkippedFile;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.path === 'string' &&
    typeof item.detail === 'string'
  );
}

function normalizePersistedMode(mode: unknown): QueryMode {
  return mode === 'AND' ? 'AND' : 'OR';
}

function isValidSearchRecord(value: unknown): value is SearchSessionRecord {
  if (!value || typeof value !== 'object') return false;
  const rec = value as SearchSessionRecord;
  return (
    typeof rec.id === 'string' &&
    typeof rec.query === 'string' &&
    typeof rec.mode === 'string' &&
    typeof rec.resultCount === 'number' &&
    typeof rec.latencyMs === 'number' &&
    typeof rec.status === 'string' &&
    typeof rec.timestamp === 'number'
  );
}

function sanitizeSummary(rawSummary: unknown): IngestionSummary | null {
  if (!rawSummary || typeof rawSummary !== 'object') return null;
  const candidate = rawSummary as Partial<IngestionSummary>;
  if (
    !Array.isArray(candidate.indexedDocuments) ||
    !Array.isArray(candidate.skippedEmpty) ||
    !Array.isArray(candidate.skippedUnreadable)
  ) {
    return null;
  }

  const indexedDocuments =
    candidate.indexedDocuments.filter(isValidIndexedDocument);
  const skippedEmpty = candidate.skippedEmpty.filter(isValidSkippedFile);
  const skippedUnreadable =
    candidate.skippedUnreadable.filter(isValidSkippedFile);

  return {
    totalScanned:
      typeof candidate.totalScanned === 'number'
        ? candidate.totalScanned
        : indexedDocuments.length +
          skippedEmpty.length +
          skippedUnreadable.length,
    indexedCount: indexedDocuments.length,
    skippedEmptyCount: skippedEmpty.length,
    skippedUnreadableCount: skippedUnreadable.length,
    indexedDocuments,
    skippedEmpty,
    skippedUnreadable,
    ingestedAtMs:
      typeof candidate.ingestedAtMs === 'number' ? candidate.ingestedAtMs : 0,
  };
}

function sanitizeAnalytics(rawAnalytics: unknown): SearchSessionRecord[] {
  if (!Array.isArray(rawAnalytics)) return [];
  return rawAnalytics.filter(isValidSearchRecord).map((rec) => ({
    ...rec,
    mode: normalizePersistedMode(rec.mode),
  }));
}

function parseCorporaPayload(raw: string): PersistedCorporaState | null {
  const parsed = JSON.parse(raw) as {
    corpora?: unknown;
    activeCorpusId?: unknown;
  };
  if (!parsed || !Array.isArray(parsed.corpora)) {
    return null;
  }

  const corpora: CorpusRecord[] = [];
  for (const entry of parsed.corpora) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Partial<CorpusRecord>;
    const summary = sanitizeSummary(rec.summary);
    if (
      typeof rec.id !== 'string' ||
      !rec.id ||
      typeof rec.name !== 'string' ||
      !rec.name.trim() ||
      !summary
    ) {
      continue;
    }
    corpora.push({
      id: rec.id,
      name: rec.name.trim(),
      summary,
      lastIndexedAt:
        typeof rec.lastIndexedAt === 'number'
          ? rec.lastIndexedAt
          : Date.now(),
      analytics: sanitizeAnalytics(rec.analytics),
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
    });
  }

  const requestedActiveId =
    typeof parsed.activeCorpusId === 'string' ? parsed.activeCorpusId : null;
  const hasRequested =
    requestedActiveId !== null &&
    corpora.some((c) => c.id === requestedActiveId);
  const activeCorpusId = hasRequested
    ? requestedActiveId
    : corpora.length > 0
      ? corpora[0].id
      : null;

  return { corpora, activeCorpusId };
}

function loadLegacyAnalytics(): SearchSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_ANALYTICS_V2_KEY);
    if (!raw) return [];
    return sanitizeAnalytics(JSON.parse(raw));
  } catch {
    return [];
  }
}

function loadLegacyGuestState(): PersistedCorporaState | null {
  try {
    const rawV4 = window.localStorage.getItem(LEGACY_CORPORA_V4_KEY);
    if (rawV4) {
      const parsedV4 = parseCorporaPayload(rawV4);
      if (parsedV4) return parsedV4;
    }

    const rawLegacyState = window.localStorage.getItem(
      LEGACY_INDEX_STATE_V2_KEY,
    );
    let legacyState: LegacyIndexState | null = null;
    if (rawLegacyState) {
      const candidate = JSON.parse(rawLegacyState) as LegacyIndexState;
      if (
        candidate &&
        typeof candidate.cleared === 'boolean' &&
        typeof candidate.lastIndexedAt === 'number'
      ) {
        legacyState = candidate;
      }
    }

    const rawLegacyCorpus = window.localStorage.getItem(LEGACY_CORPUS_V2_KEY);
    if (!rawLegacyCorpus) {
      if (legacyState?.cleared) {
        return { corpora: [], activeCorpusId: null };
      }
      return null;
    }

    const parsedLegacy = JSON.parse(rawLegacyCorpus) as {
      summary?: unknown;
      lastIndexedAt?: number;
    };
    const summary = sanitizeSummary(parsedLegacy?.summary);
    if (!summary) return null;

    const lastIndexedAt =
      typeof parsedLegacy.lastIndexedAt === 'number'
        ? parsedLegacy.lastIndexedAt
        : legacyState?.lastIndexedAt ?? Date.now();
    const migratedAnalytics = loadLegacyAnalytics();

    const migratedCorpus: CorpusRecord = {
      id: 'sample-notes',
      name: 'Sample Notes',
      summary,
      lastIndexedAt,
      analytics: migratedAnalytics,
      createdAt: lastIndexedAt,
    };

    return {
      corpora: [migratedCorpus],
      activeCorpusId: migratedCorpus.id,
    };
  } catch {
    return null;
  }
}

export function loadPersistedCorporaState(
  scopeKey: string,
): PersistedCorporaState | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawScoped = window.localStorage.getItem(scopeKey);
    if (rawScoped) {
      const parsed = parseCorporaPayload(rawScoped);
      if (parsed) return parsed;
    }

    // Only migrate pre-isolation legacy data into the Guest workspace
    if (scopeKey === GUEST_WORKSPACE_SCOPE) {
      return loadLegacyGuestState();
    }

    return null;
  } catch {
    return null;
  }
}

export function savePersistedCorporaState(
  scopeKey: string,
  corpora: CorpusRecord[],
  activeCorpusId: string | null,
): void {
  if (typeof window === 'undefined' || !scopeKey) return;

  try {
    window.localStorage.setItem(
      scopeKey,
      JSON.stringify({ corpora, activeCorpusId }),
    );
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}
