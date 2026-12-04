import { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import type { SearchSessionRecord } from '../types/analytics';

interface AnalyticsViewProps {
  records: SearchSessionRecord[];
  onClearActivity: () => void;
}

interface PopularQueryItem {
  query: string;
  normalizedKey: string;
  count: number;
  latestResultCount: number;
  lastSearchedAt: number;
}

export function AnalyticsView({
  records,
  onClearActivity,
}: AnalyticsViewProps) {
  const totalSearches = records.length;
  const latestRecord = records.length > 0 ? records[0] : null;

  const averageLatencyMs = useMemo(() => {
    if (records.length === 0) return null;
    const sum = records.reduce((acc, rec) => acc + rec.latencyMs, 0);
    return sum / records.length;
  }, [records]);

  const zeroResultCount = useMemo(
    () => records.filter((rec) => rec.resultCount === 0).length,
    [records],
  );

  // Recent successful searches (chronological left-to-right for the bar graph, up to 10 most recent)
  const recentSuccessful = useMemo(() => {
    const matched = records.filter((rec) => rec.resultCount > 0).slice(0, 10);
    return matched.reverse();
  }, [records]);

  const maxSuccessfulLatency = useMemo(() => {
    if (recentSuccessful.length === 0) return 0;
    return Math.max(...recentSuccessful.map((rec) => rec.latencyMs), 0.01);
  }, [recentSuccessful]);

  // Popular search items aggregated by trimmed lowercase query
  const popularItems = useMemo(() => {
    const map = new Map<string, PopularQueryItem>();

    for (const rec of records) {
      const normalizedKey = rec.query.trim().toLowerCase();
      if (!normalizedKey) continue;

      const existing = map.get(normalizedKey);
      if (existing) {
        existing.count += 1;
        if (rec.timestamp > existing.lastSearchedAt) {
          existing.lastSearchedAt = rec.timestamp;
          existing.latestResultCount = rec.resultCount;
          existing.query = rec.query;
        }
      } else {
        map.set(normalizedKey, {
          query: rec.query,
          normalizedKey,
          count: 1,
          latestResultCount: rec.resultCount,
          lastSearchedAt: rec.timestamp,
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return b.lastSearchedAt - a.lastSearchedAt;
      })
      .slice(0, 6);
  }, [records]);

  const maxPopularCount =
    popularItems.length > 0 ? popularItems[0].count : 1;

  return (
    <div className="flex flex-col gap-5">
      {/* Row 1: 4 Metric Cards Side by Side */}
      <section
        aria-label="Session search metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* 1. Total Searches */}
        <div
          className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
          style={{ animationDelay: '0ms' }}
        >
          <span
            className="block text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Total Searches
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            <span style={{ color: 'var(--kestrel-text)' }}>
              {totalSearches.toLocaleString()}
            </span>
          </div>
          <p
            className="mt-1.5 text-xs"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            Queries executed in this session
          </p>
        </div>

        {/* 2. Latest Search Latency */}
        <div
          className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
          style={{ animationDelay: '60ms' }}
        >
          <span
            className="block text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Latest Search Latency
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            <span style={{ color: 'var(--kestrel-text)' }}>
              {latestRecord ? `${latestRecord.latencyMs.toFixed(2)} ms` : '—'}
            </span>
          </div>
          <p
            className="mt-1.5 text-xs"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            {latestRecord
              ? `Most recent: ${latestRecord.mode === 'AND' ? 'AND' : 'OR'} mode`
              : 'Waiting for first search run'}
          </p>
        </div>

        {/* 3. Average Latency */}
        <div
          className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
          style={{ animationDelay: '120ms' }}
        >
          <span
            className="block text-xs font-medium"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Average Latency
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            <span style={{ color: 'var(--kestrel-text)' }}>
              {averageLatencyMs !== null
                ? `${averageLatencyMs.toFixed(2)} ms`
                : '—'}
            </span>
          </div>
          <p
            className="mt-1.5 text-xs"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            Mean execution time across queries
          </p>
        </div>

        {/* 4. Zero-Result Queries */}
        <div
          className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
          style={{ animationDelay: '180ms' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-xs font-medium"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Zero-Result Queries
            </span>
            {zeroResultCount > 0 && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#DC2626] dark:text-[#EF4444]">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full bg-[#EF4444]"
                />
                <span>Misses</span>
              </span>
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums">
            <span style={{ color: 'var(--kestrel-text)' }}>
              {zeroResultCount.toLocaleString()}
            </span>
          </div>
          <p
            className="mt-1.5 text-xs"
            style={{ color: 'var(--kestrel-text-subtle)' }}
          >
            Searches returning 0 matching files
          </p>
        </div>
      </section>

      {/* Row 2: 2 Cards Side by Side (Latency Bar Graph + Popular Search Items) */}
      <section
        aria-label="Search latency and popular queries"
        className="grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        {/* Left Card: Latency Bar Graph (Recent Successful Searches) */}
        <div
          className="kestrel-glass kestrel-reveal flex flex-col rounded-[8px] p-5"
          style={{ animationDelay: '240ms' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                className="text-base font-medium tracking-[-0.015em]"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Latency Bar Graph
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Recent successful searches (execution time in ms)
              </p>
            </div>
            {recentSuccessful.length > 0 && (
              <span
                className="shrink-0 font-mono text-xs tabular-nums"
                style={{ color: '#2563EB' }}
              >
                Peak {maxSuccessfulLatency.toFixed(2)} ms
              </span>
            )}
          </div>

          {recentSuccessful.length === 0 ? (
            <div
              className="mt-4 flex min-h-[210px] flex-1 items-center justify-center rounded-[6px] border px-4 text-center"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <p
                className="text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Run a few searches to build your latency chart.
              </p>
            </div>
          ) : (
            <div
              className="mt-4 flex min-h-[210px] flex-1 flex-col justify-end rounded-[6px] border px-4 pt-5 pb-3"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <div className="flex h-[148px] items-end justify-center gap-2.5 sm:gap-3">
                {recentSuccessful.map((item) => {
                  const ratio = item.latencyMs / maxSuccessfulLatency;
                  const heightPercent = Math.max(12, Math.round(ratio * 100));
                  return (
                    <div
                      key={item.id}
                      className="group flex h-full min-w-0 flex-1 max-w-[46px] flex-col items-center justify-end gap-1.5"
                      title={`"${item.query}" · ${item.latencyMs.toFixed(2)} ms · ${item.resultCount} results`}
                    >
                      <span
                        className="font-mono text-[10px] tabular-nums"
                        style={{ color: 'var(--kestrel-text-subtle)' }}
                      >
                        {item.latencyMs.toFixed(2)}
                      </span>
                      <div className="flex w-full flex-1 items-end justify-center">
                        <div
                          className="kestrel-spring w-full rounded-t-[4px] bg-[#2563EB] group-hover:bg-[#1D4ED8]"
                          style={{ height: `${heightPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* X-axis query labels */}
              <div
                className="mt-2 flex items-center justify-center gap-2.5 border-t pt-2 sm:gap-3"
                style={{ borderColor: 'var(--kestrel-border-subtle)' }}
              >
                {recentSuccessful.map((item) => (
                  <span
                    key={`${item.id}-label`}
                    className="min-w-0 flex-1 max-w-[46px] truncate text-center font-mono text-[10px]"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                    title={item.query}
                  >
                    {item.query}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Card: Popular Search Items */}
        <div
          className="kestrel-glass kestrel-reveal flex flex-col rounded-[8px] p-5"
          style={{ animationDelay: '300ms' }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                className="text-base font-medium tracking-[-0.015em]"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Popular Search Items
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Most repeated queries in this session
              </p>
            </div>
            {popularItems.length > 0 && (
              <span
                className="shrink-0 font-mono text-xs tabular-nums"
                style={{ color: 'var(--kestrel-text-subtle)' }}
              >
                {popularItems.length}{' '}
                {popularItems.length === 1 ? 'query' : 'queries'}
              </span>
            )}
          </div>

          {popularItems.length === 0 ? (
            <div
              className="mt-4 flex min-h-[210px] flex-1 items-center justify-center rounded-[6px] border px-4 text-center"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <p
                className="text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Your popular search items will appear here.
              </p>
            </div>
          ) : (
            <div
              className="mt-4 flex-1 overflow-hidden rounded-[6px] border"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <ul className="kestrel-divide-y">
                {popularItems.map((item) => {
                  const barRatio = item.count / maxPopularCount;
                  return (
                    <li
                      key={item.normalizedKey}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="truncate font-mono text-xs font-medium"
                            style={{ color: 'var(--kestrel-text)' }}
                            title={item.query}
                          >
                            {item.query}
                          </span>
                          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                            {item.count} {item.count === 1 ? 'run' : 'runs'}
                          </span>
                        </div>
                        <div
                          className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                          style={{
                            backgroundColor: 'var(--kestrel-surface-elevated)',
                          }}
                        >
                          <div
                            className="kestrel-spring h-full origin-left rounded-full bg-[#2563EB]"
                            style={{
                              transform: `scaleX(${Math.max(0.08, barRatio)})`,
                            }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Row 3: Full-Width Recent Query Activity Box */}
      <section
        aria-label="Recent query activity"
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5"
        style={{ animationDelay: '360ms' }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="text-base font-medium tracking-[-0.015em]"
              style={{ color: 'var(--kestrel-text)' }}
            >
              Recent query activity
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Live log of queries, modes, result counts, and response times in
              this session.
            </p>
          </div>

          <button
            type="button"
            disabled={records.length === 0}
            onClick={onClearActivity}
            className="kestrel-tactile inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-[6px] border border-[var(--border-interactive)] bg-[var(--kestrel-surface)] px-3 py-1.5 text-xs font-medium text-[#DC2626] dark:text-[#EF4444] transition-colors duration-200 hover:border-red-500/45 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-45 sm:self-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Clear activity</span>
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                className="border-b font-mono text-[11px] uppercase tracking-wider"
                style={{
                  borderColor: 'var(--border-primary)',
                  color: 'var(--kestrel-text-subtle)',
                }}
              >
                <th className="py-2.5 pr-4 font-medium">QUERY</th>
                <th className="py-2.5 px-3 font-medium">MODE</th>
                <th className="py-2.5 px-3 text-right font-medium">RESULTS</th>
                <th className="py-2.5 px-3 text-right font-medium">LATENCY</th>
                <th className="py-2.5 pl-3 text-right font-medium">STATUS</th>
              </tr>
            </thead>
            <tbody className="kestrel-divide-y">
              {records.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-xs"
                    style={{ color: 'var(--kestrel-text-muted)' }}
                  >
                    No searches recorded yet.
                  </td>
                </tr>
              ) : (
                records.map((record) => {
                  const matched = record.resultCount > 0;
                  const normalizedMode = record.mode === 'AND' ? 'AND' : 'OR';
                  return (
                    <tr
                      key={record.id}
                      className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
                    >
                      <td className="max-w-[260px] py-2.5 pr-4">
                        <span
                          className="block truncate font-mono text-xs font-medium"
                          style={{ color: 'var(--kestrel-text)' }}
                          title={record.query}
                        >
                          {record.query}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2.5 px-3">
                        <span
                          className="inline-flex items-center rounded-[6px] border px-2 py-0.5 font-mono text-[11px] font-medium"
                          style={
                            normalizedMode === 'AND'
                              ? {
                                  borderColor: 'rgba(37, 99, 235, 0.45)',
                                  backgroundColor: 'rgba(37, 99, 235, 0.1)',
                                  color: '#2563EB',
                                }
                              : {
                                  borderColor: 'var(--kestrel-border)',
                                  backgroundColor:
                                    'var(--kestrel-surface-elevated)',
                                  color: 'var(--kestrel-text-muted)',
                                }
                          }
                        >
                          {normalizedMode}
                        </span>
                      </td>
                      <td
                        className="whitespace-nowrap py-2.5 px-3 text-right font-mono text-xs tabular-nums"
                        style={{ color: 'var(--kestrel-text)' }}
                      >
                        {record.resultCount}
                      </td>
                      <td
                        className="whitespace-nowrap py-2.5 px-3 text-right font-mono text-xs tabular-nums"
                        style={{ color: 'var(--kestrel-text-muted)' }}
                      >
                        {record.latencyMs.toFixed(2)} ms
                      </td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right font-mono text-xs">
                        <span
                          className={
                            matched
                              ? 'inline-flex items-center gap-1.5 font-medium text-[#059669] dark:text-[#10B981]'
                              : 'inline-flex items-center gap-1.5 font-medium text-[#DC2626] dark:text-[#EF4444]'
                          }
                        >
                          <span
                            aria-hidden="true"
                            className={
                              matched
                                ? 'inline-block h-1.5 w-1.5 rounded-full bg-[#10B981]'
                                : 'inline-block h-1.5 w-1.5 rounded-full bg-[#EF4444]'
                            }
                          />
                          <span>{record.status}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
