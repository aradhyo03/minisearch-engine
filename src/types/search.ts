export type DocumentSource = 'sample' | 'file' | 'folder';

export interface IndexedDocument {
  id: string;
  name: string;
  path: string;
  extension: string;
  sizeBytes: number;
  content: string;
  tokenCount: number;
  lineCount: number;
  source: DocumentSource;
}

export type SkipReason = 'empty' | 'unreadable' | 'duplicate';

export interface SkippedFile {
  id: string;
  name: string;
  path: string;
  sizeBytes: number;
  reason: SkipReason;
  detail: string;
}

export interface IngestionSummary {
  totalScanned: number;
  indexedCount: number;
  skippedEmptyCount: number;
  skippedUnreadableCount: number;
  indexedDocuments: IndexedDocument[];
  skippedEmpty: SkippedFile[];
  skippedUnreadable: SkippedFile[];
  ingestedAtMs: number;
}

export interface TokenOccurrence {
  term: string;
  position: number;
  startOffset: number;
  endOffset: number;
}

export interface TextOffsetSpan {
  start: number;
  end: number;
}

export interface TermPosting {
  docId: string;
  termFrequency: number;
  positions: number[];
  offsets: TextOffsetSpan[];
}

export interface IndexStats {
  indexedDocuments: number;
  uniqueTerms: number;
  totalTokens: number;
  totalBytes: number;
  buildTimeMs: number;
}

export interface InvertedIndex {
  postings: Map<string, Map<string, TermPosting>>;
  documentsById: Map<string, IndexedDocument>;
  stats: IndexStats;
}

export interface ParsedQuery {
  raw: string;
  terms: string[];
  phrases: string[][];
  rawPhrases: string[];
}

export interface MatchSpan {
  start: number;
  end: number;
  kind: 'term' | 'phrase';
}

export interface ScoreBreakdown {
  termFrequencyScore: number;
  coverageScore: number;
  phraseBonus: number;
  totalScore: number;
  matchedUnitCount: number;
  totalQueryUnits: number;
  totalOccurrences: number;
}

export interface SnippetSegment {
  text: string;
  highlight: boolean;
  kind?: 'term' | 'phrase';
}

export interface DocumentSnippet {
  segments: SnippetSegment[];
  leadingEllipsis: boolean;
  trailingEllipsis: boolean;
  matchLine: number;
}

export interface SearchResult {
  rank: number;
  document: IndexedDocument;
  score: number;
  normalizedScore: number;
  breakdown: ScoreBreakdown;
  matchedTerms: string[];
  matchedPhrases: string[];
  matchSpans: MatchSpan[];
  snippet: DocumentSnippet;
}

export type ResultSortOption = 'relevance' | 'filename' | 'length';

export type QueryLogicMode = 'OR' | 'AND';

export type PageSizeOption = 10 | 20 | 30 | 50 | 100;

export interface SearchResponse {
  query: ParsedQuery;
  results: SearchResult[];
  queryTimeMs: number;
  totalCandidates: number;
  originalQuery?: string;
  correctedQuery?: string;
  usedLiteralFallback?: boolean;
}
