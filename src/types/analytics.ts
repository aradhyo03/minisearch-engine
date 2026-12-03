import type { QueryLogicMode } from './search';

export type QueryMode = QueryLogicMode;

export type QueryStatus = 'Matched' | 'Zero results';

export interface SearchSessionRecord {
  id: string;
  query: string;
  mode: QueryMode;
  resultCount: number;
  latencyMs: number;
  status: QueryStatus;
  timestamp: number;
}
