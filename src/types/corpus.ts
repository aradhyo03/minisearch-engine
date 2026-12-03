import type { SearchSessionRecord } from './analytics';
import type { IngestionSummary } from './search';

export interface CorpusRecord {
  id: string;
  name: string;
  summary: IngestionSummary;
  lastIndexedAt: number;
  analytics: SearchSessionRecord[];
  createdAt: number;
}

export type UploadModalMode = 'create' | 'update';

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error';
}
