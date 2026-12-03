import type {
  IndexedDocument,
  InvertedIndex,
  TermPosting,
} from '../types/search';
import { tokenizeWithOffsets } from './tokenizer';

/**
 * Builds an in-memory inverted index (`term -> docId -> TermPosting`)
 * with per-document term frequencies, token positions, and character offsets.
 */
export function buildInvertedIndex(documents: IndexedDocument[]): InvertedIndex {
  const startTime = performance.now();
  const postings = new Map<string, Map<string, TermPosting>>();
  const documentsById = new Map<string, IndexedDocument>();

  let totalTokens = 0;
  let totalBytes = 0;

  for (const doc of documents) {
    const tokens = tokenizeWithOffsets(doc.content);
    const enrichedDoc: IndexedDocument = {
      ...doc,
      tokenCount: tokens.length,
    };

    documentsById.set(enrichedDoc.id, enrichedDoc);
    totalTokens += tokens.length;
    totalBytes += enrichedDoc.sizeBytes;

    for (const token of tokens) {
      let docPostings = postings.get(token.term);
      if (!docPostings) {
        docPostings = new Map<string, TermPosting>();
        postings.set(token.term, docPostings);
      }

      let posting = docPostings.get(enrichedDoc.id);
      if (!posting) {
        posting = {
          docId: enrichedDoc.id,
          termFrequency: 0,
          positions: [],
          offsets: [],
        };
        docPostings.set(enrichedDoc.id, posting);
      }

      posting.termFrequency += 1;
      posting.positions.push(token.position);
      posting.offsets.push({
        start: token.startOffset,
        end: token.endOffset,
      });
    }
  }

  const buildTimeMs = Number((performance.now() - startTime).toFixed(3));

  return {
    postings,
    documentsById,
    stats: {
      indexedDocuments: documentsById.size,
      uniqueTerms: postings.size,
      totalTokens,
      totalBytes,
      buildTimeMs,
    },
  };
}

export interface TermFrequencySummary {
  term: string;
  documentFrequency: number;
  totalOccurrences: number;
}

/**
 * Returns the highest-frequency terms in the inverted index for transparent inspection.
 */
export function getTopIndexedTerms(
  index: InvertedIndex,
  limit = 16,
): TermFrequencySummary[] {
  const entries: TermFrequencySummary[] = [];

  for (const [term, docMap] of index.postings.entries()) {
    let totalOccurrences = 0;
    for (const posting of docMap.values()) {
      totalOccurrences += posting.termFrequency;
    }
    entries.push({
      term,
      documentFrequency: docMap.size,
      totalOccurrences,
    });
  }

  entries.sort((a, b) => {
    if (b.totalOccurrences !== a.totalOccurrences) {
      return b.totalOccurrences - a.totalOccurrences;
    }
    if (b.documentFrequency !== a.documentFrequency) {
      return b.documentFrequency - a.documentFrequency;
    }
    return a.term.localeCompare(b.term);
  });

  return entries.slice(0, limit);
}
