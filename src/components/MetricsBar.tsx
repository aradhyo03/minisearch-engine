import { useEffect, useState } from 'react';
import type { IndexStats, IngestionSummary } from '../types/search';

interface MetricsBarProps {
  stats: IndexStats;
  ingestion: IngestionSummary;
  lastUpdatedAt: number | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRelativeFreshness(
  updatedAtMs: number | null,
  nowMs: number,
): string {
  if (updatedAtMs === null) {
    return 'Not built yet';
  }
  const diffSeconds = Math.max(0, Math.floor((nowMs - updatedAtMs) / 1000));
  if (diffSeconds < 10) return 'Just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function formatClockTime(timestampMs: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestampMs);
}

export function MetricsBar({
  stats,
  ingestion,
  lastUpdatedAt,
}: MetricsBarProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [lastUpdatedAt]);

  const skippedTotal =
    ingestion.skippedEmptyCount + ingestion.skippedUnreadableCount;
  const hasBuild =
    lastUpdatedAt !== null && Number.isFinite(stats.buildTimeMs);
  const isHealthy = stats.indexedDocuments > 0;
  const averageWords =
    stats.indexedDocuments > 0
      ? Math.round(stats.totalTokens / stats.indexedDocuments)
      : 0;
  const relativeFreshness = formatRelativeFreshness(lastUpdatedAt, nowMs);

  return (
    <section
      aria-label="Corpus index metrics"
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      {/* 1. Indexed Documents */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '0ms' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Indexed Documents
          </span>
          <span
            className={
              isHealthy
                ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#059669] dark:text-[#10B981]'
                : 'inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626] dark:text-[#EF4444]'
            }
          >
            <span
              aria-hidden="true"
              className={
                isHealthy
                  ? 'kestrel-telemetry-dot inline-block h-1.5 w-1.5 rounded-full bg-[#10B981]'
                  : 'inline-block h-1.5 w-1.5 rounded-full bg-[#EF4444]'
              }
            />
            <span>{isHealthy ? 'Active' : 'Empty'}</span>
          </span>
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {stats.indexedDocuments.toLocaleString()}
          </span>
        </div>
        <p
          className="mt-1.5 font-mono text-xs tabular-nums"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          {formatBytes(stats.totalBytes)} readable
          {skippedTotal > 0 ? ` · ${skippedTotal} skipped` : ''}
        </p>
      </div>

      {/* 2. Unique Terms */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '60ms' }}
      >
        <span
          className="block text-xs font-medium"
          style={{ color: 'var(--kestrel-text-muted)' }}
        >
          Unique Terms
        </span>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {stats.uniqueTerms.toLocaleString()}
          </span>
        </div>
        <p
          className="mt-1.5 text-xs"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          Distinct normalized words stored in the index
        </p>
      </div>

      {/* 3. Total Tokens */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '120ms' }}
      >
        <span
          className="block text-xs font-medium"
          style={{ color: 'var(--kestrel-text-muted)' }}
        >
          Total Tokens
        </span>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {stats.totalTokens.toLocaleString()}
          </span>
        </div>
        <p
          className="mt-1.5 text-xs"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          Searchable word occurrences across all indexed files
        </p>
      </div>

      {/* 4. Average Words (Bottom-Left) */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '180ms' }}
      >
        <span
          className="block text-xs font-medium"
          style={{ color: 'var(--kestrel-text-muted)' }}
        >
          Average Words
        </span>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {averageWords.toLocaleString()}
          </span>
        </div>
        <p
          className="mt-1.5 text-xs"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          Average words per indexed file
        </p>
      </div>

      {/* 5. Build Duration of Index (Bottom-Center) */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '240ms' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Build Duration of Index
          </span>
          <span
            className="font-mono text-[11px] font-medium tabular-nums"
            style={{ color: '#2563EB' }}
          >
            Latest run
          </span>
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {hasBuild ? `${stats.buildTimeMs.toFixed(2)} ms` : '—'}
          </span>
        </div>
        <p
          className="mt-1.5 text-xs"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          {hasBuild
            ? 'Time taken to tokenize and index the current files'
            : 'No index build has completed yet'}
        </p>
      </div>

      {/* 6. Index Freshness (Bottom-Right) */}
      <div
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '300ms' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Index Freshness
          </span>
          <span
            className={
              hasBuild && isHealthy
                ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#059669] dark:text-[#10B981]'
                : hasBuild
                  ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#DC2626] dark:text-[#EF4444]'
                  : 'text-xs font-medium'
            }
            style={
              !hasBuild ? { color: 'var(--kestrel-text-subtle)' } : undefined
            }
          >
            {hasBuild && (
              <span
                aria-hidden="true"
                className={
                  isHealthy
                    ? 'kestrel-telemetry-dot inline-block h-1.5 w-1.5 rounded-full bg-[#10B981]'
                    : 'inline-block h-1.5 w-1.5 rounded-full bg-[#EF4444]'
                }
              />
            )}
            <span>
              {hasBuild
                ? isHealthy
                  ? 'Up to date'
                  : 'No readable files'
                : 'Waiting'}
            </span>
          </span>
        </div>
        <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
          <span style={{ color: 'var(--kestrel-text)' }}>
            {relativeFreshness}
          </span>
        </div>
        <p
          className="mt-1.5 font-mono text-xs tabular-nums"
          style={{ color: 'var(--kestrel-text-subtle)' }}
        >
          {lastUpdatedAt !== null
            ? `Last updated at ${formatClockTime(lastUpdatedAt)}`
            : 'Updates when sample notes, files, or folders are loaded'}
        </p>
      </div>
    </section>
  );
}
