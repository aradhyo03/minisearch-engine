import { FileCheck2, Layers, Search } from 'lucide-react';
import type { IngestionSummary, InvertedIndex } from '../types/search';
import { MetricsBar } from './MetricsBar';

interface IndexInspectorProps {
  index: InvertedIndex;
  ingestion: IngestionSummary;
  lastUpdatedAt: number | null;
}

const INDEX_PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Check & Read Files',
    description:
      'Reads text files locally in your browser and safely skips empty or broken files.',
    Icon: FileCheck2,
  },
  {
    step: '02',
    title: 'Build Word Index',
    description:
      'Cleans words, splits text into tokens, and maps each word to where it appears.',
    Icon: Layers,
  },
  {
    step: '03',
    title: 'Search & Highlight',
    description:
      'Looks up matching words directly from the index and highlights snippets fast.',
    Icon: Search,
  },
] as const;

export function IndexInspector({
  index,
  ingestion,
  lastUpdatedAt,
}: IndexInspectorProps) {
  return (
    <div className="flex flex-col gap-5">
      {/* Symmetrical 3×2 Core Index Metrics */}
      <MetricsBar
        stats={index.stats}
        ingestion={ingestion}
        lastUpdatedAt={lastUpdatedAt}
      />

      {/* Visual 3-Step Local Index Flow */}
      <section
        aria-label="How your local search index works"
        className="kestrel-glass kestrel-reveal rounded-[8px] p-5 sm:p-6"
        style={{ animationDelay: '360ms' }}
      >
        <div>
          <h2
            className="text-base font-medium tracking-[-0.015em]"
            style={{ color: 'var(--kestrel-text)' }}
          >
            How your local search index works
          </h2>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--kestrel-text-muted)' }}
          >
            Everything stays in your browser—files are processed locally in
            three straightforward stages so searches stay fast.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {INDEX_PIPELINE_STEPS.map(({ step, title, description, Icon }) => (
            <div
              key={step}
              className="kestrel-surface flex flex-col gap-2.5 rounded-[6px] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold tabular-nums text-[#2563EB]">
                  {step}
                </span>
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-[5px] border"
                  style={{
                    backgroundColor: 'var(--kestrel-surface-elevated)',
                    borderColor: 'var(--kestrel-border-subtle)',
                    color: '#2563EB',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>

              <div>
                <h3
                  className="text-sm font-medium tracking-[-0.01em]"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  {title}
                </h3>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: 'var(--kestrel-text-muted)' }}
                >
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
