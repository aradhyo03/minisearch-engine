import type {
  DocumentSnippet,
  IndexedDocument,
  InvertedIndex,
  MatchSpan,
  QueryLogicMode,
  SearchResponse,
  SearchResult,
  SnippetSegment,
  TermPosting,
} from '../types/search';
import { normalizeText, parseSearchQuery } from './tokenizer';

export interface SearchOptions {
  disableTypoCorrection?: boolean;
  logicMode?: QueryLogicMode;
}

const UNQUOTED_TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;

function damerauLevenshteinDistance(a: string, b: string): number {
  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0),
  );

  for (let i = 0; i <= lenA; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lenB; j += 1) dp[0][j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    for (let j = 1; j <= lenB; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }

  return dp[lenA][lenB];
}

function findClosestIndexedTerm(
  index: InvertedIndex,
  missingTerm: string,
): string | null {
  if (missingTerm.length < 3 || index.postings.size === 0) {
    return null;
  }

  const maxDist = missingTerm.length >= 6 ? 2 : 1;
  let bestTerm: string | null = null;
  let bestDist = Infinity;
  let bestFreq = -1;
  let bestDocFreq = -1;

  for (const [candidate, docMap] of index.postings.entries()) {
    if (Math.abs(candidate.length - missingTerm.length) > maxDist) {
      continue;
    }

    const dist = damerauLevenshteinDistance(missingTerm, candidate);
    if (dist > maxDist) {
      continue;
    }

    let totalFreq = 0;
    for (const posting of docMap.values()) {
      totalFreq += posting.termFrequency;
    }
    const docFreq = docMap.size;

    const isBetter =
      dist < bestDist ||
      (dist === bestDist && totalFreq > bestFreq) ||
      (dist === bestDist && totalFreq === bestFreq && docFreq > bestDocFreq) ||
      (dist === bestDist &&
        totalFreq === bestFreq &&
        docFreq === bestDocFreq &&
        bestTerm !== null &&
        candidate.localeCompare(bestTerm) < 0);

    if (isBetter) {
      bestTerm = candidate;
      bestDist = dist;
      bestFreq = totalFreq;
      bestDocFreq = docFreq;
    }
  }

  return bestTerm;
}

function replaceUnquotedSegmentTerms(
  segment: string,
  replacements: Map<string, string>,
): string {
  UNQUOTED_TOKEN_PATTERN.lastIndex = 0;
  return segment.replace(UNQUOTED_TOKEN_PATTERN, (rawToken) => {
    const normalized = normalizeText(rawToken);
    return replacements.get(normalized) ?? rawToken;
  });
}

function resolveTypoCorrectedQuery(
  index: InvertedIndex,
  rawQuery: string,
): string | null {
  const parsed = parseSearchQuery(rawQuery);
  if (parsed.terms.length === 0 || index.postings.size === 0) {
    return null;
  }

  const replacements = new Map<string, string>();
  for (const term of parsed.terms) {
    if (index.postings.has(term)) continue;
    const suggestion = findClosestIndexedTerm(index, term);
    if (suggestion && suggestion !== term) {
      replacements.set(term, suggestion);
    }
  }

  if (replacements.size === 0) {
    return null;
  }

  // Reconstruct query replacing only unquoted terms; quoted phrases remain untouched
  const parts: string[] = [];
  let cursor = 0;
  const quoteRegex = /"[^"]*"/g;
  let match: RegExpExecArray | null;

  while ((match = quoteRegex.exec(rawQuery)) !== null) {
    if (match.index > cursor) {
      parts.push(
        replaceUnquotedSegmentTerms(
          rawQuery.slice(cursor, match.index),
          replacements,
        ),
      );
    }
    parts.push(match[0]);
    cursor = match.index + match[0].length;
  }

  if (cursor < rawQuery.length) {
    parts.push(
      replaceUnquotedSegmentTerms(rawQuery.slice(cursor), replacements),
    );
  }

  const corrected = parts.join('').trim();
  return corrected && corrected !== rawQuery.trim() ? corrected : null;
}

/**
 * Evaluates consecutive phrase occurrences directly against positional postings
 * in the inverted index without re-scanning the entire document string.
 */
function findPhraseSpansFromPostings(
  index: InvertedIndex,
  docId: string,
  phraseTokens: string[],
): MatchSpan[] {
  if (phraseTokens.length === 0) return [];

  const termPostings: TermPosting[] = [];
  for (const token of phraseTokens) {
    const posting = index.postings.get(token)?.get(docId);
    if (!posting) {
      return [];
    }
    termPostings.push(posting);
  }

  const firstPosting = termPostings[0];
  if (phraseTokens.length === 1) {
    return firstPosting.offsets.map((offset) => ({
      start: offset.start,
      end: offset.end,
      kind: 'phrase' as const,
    }));
  }

  // Build lookup maps (position -> offset) for subsequent phrase tokens
  const positionMaps = termPostings.slice(1).map((posting) => {
    const map = new Map<number, { start: number; end: number }>();
    for (let i = 0; i < posting.positions.length; i += 1) {
      map.set(posting.positions[i], posting.offsets[i]);
    }
    return map;
  });

  const spans: MatchSpan[] = [];
  for (let i = 0; i < firstPosting.positions.length; i += 1) {
    const startPos = firstPosting.positions[i];
    const startOffset = firstPosting.offsets[i].start;
    let endOffset = firstPosting.offsets[i].end;
    let matched = true;

    for (let step = 0; step < positionMaps.length; step += 1) {
      const nextOffset = positionMaps[step].get(startPos + step + 1);
      if (!nextOffset) {
        matched = false;
        break;
      }
      endOffset = nextOffset.end;
    }

    if (matched) {
      spans.push({
        start: startOffset,
        end: endOffset,
        kind: 'phrase',
      });
    }
  }

  return spans;
}

/**
 * Merges overlapping spans, giving priority to 'phrase' spans when overlapping 'term' spans.
 */
export function mergeMatchSpans(spans: MatchSpan[]): MatchSpan[] {
  if (spans.length === 0) return [];

  const sorted = [...spans].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    if (a.kind !== b.kind) return a.kind === 'phrase' ? -1 : 1;
    return b.end - a.end;
  });

  const merged: MatchSpan[] = [];
  for (const span of sorted) {
    const prev = merged[merged.length - 1];
    if (!prev || span.start >= prev.end) {
      merged.push({ ...span });
    } else {
      prev.end = Math.max(prev.end, span.end);
      if (span.kind === 'phrase') {
        prev.kind = 'phrase';
      }
    }
  }

  return merged;
}

/**
 * Computes the 1-based line number for a character offset in a document.
 */
function computeLineNumber(content: string, offset: number): number {
  let line = 1;
  const bounded = Math.min(offset, content.length);
  for (let i = 0; i < bounded; i += 1) {
    if (content.charCodeAt(i) === 10) {
      line += 1;
    }
  }
  return line;
}

/**
 * Extracts a short, boundary-aligned contextual snippet around the strongest match anchor.
 */
function buildContextualSnippet(
  content: string,
  mergedSpans: MatchSpan[],
): DocumentSnippet {
  if (mergedSpans.length === 0) {
    const previewSlice = content.slice(0, 180).trim();
    return {
      segments: [{ text: previewSlice, highlight: false }],
      leadingEllipsis: false,
      trailingEllipsis: content.length > 180,
      matchLine: 1,
    };
  }

  // Prefer the first exact phrase span if present; otherwise pick the span in the densest local window.
  let anchor = mergedSpans.find((span) => span.kind === 'phrase') ?? mergedSpans[0];
  if (anchor.kind !== 'phrase' && mergedSpans.length > 1) {
    let bestDensity = 1;
    for (let i = 0; i < mergedSpans.length; i += 1) {
      const candidate = mergedSpans[i];
      let localCount = 0;
      for (let j = i; j < mergedSpans.length; j += 1) {
        if (mergedSpans[j].start - candidate.start <= 180) {
          localCount += 1;
        } else {
          break;
        }
      }
      if (localCount > bestDensity) {
        bestDensity = localCount;
        anchor = candidate;
      }
    }
  }

  const beforeChars = 84;
  const afterChars = 136;

  let windowStart = Math.max(0, anchor.start - beforeChars);
  let windowEnd = Math.min(content.length, anchor.end + afterChars);

  // Snap window start forward to a clean word boundary if we didn't start at index 0.
  if (windowStart > 0) {
    const spaceIdx = content.indexOf(' ', windowStart);
    if (spaceIdx !== -1 && spaceIdx < anchor.start) {
      windowStart = spaceIdx + 1;
    }
  }

  // Snap window end backward to a clean word boundary if we didn't reach EOF.
  if (windowEnd < content.length) {
    const spaceIdx = content.lastIndexOf(' ', windowEnd);
    if (spaceIdx !== -1 && spaceIdx > anchor.end) {
      windowEnd = spaceIdx;
    }
  }

  const leadingEllipsis = windowStart > 0;
  const trailingEllipsis = windowEnd < content.length;
  const matchLine = computeLineNumber(content, anchor.start);

  const segments: SnippetSegment[] = [];
  let cursor = windowStart;

  for (const span of mergedSpans) {
    if (span.end <= windowStart) continue;
    if (span.start >= windowEnd) break;

    const clampedStart = Math.max(span.start, windowStart);
    const clampedEnd = Math.min(span.end, windowEnd);

    if (clampedStart > cursor) {
      segments.push({
        text: content.slice(cursor, clampedStart),
        highlight: false,
      });
    }

    if (clampedEnd > clampedStart) {
      segments.push({
        text: content.slice(clampedStart, clampedEnd),
        highlight: true,
        kind: span.kind,
      });
    }

    cursor = clampedEnd;
  }

  if (cursor < windowEnd) {
    segments.push({
      text: content.slice(cursor, windowEnd),
      highlight: false,
    });
  }

  // Collapse internal newlines in snippets into crisp single spaces for readable list layout
  const normalizedSegments = segments.map((seg) => ({
    ...seg,
    text: seg.text.replace(/\s+/g, ' '),
  }));

  return {
    segments: normalizedSegments,
    leadingEllipsis,
    trailingEllipsis,
    matchLine,
  };
}

/**
 * Evaluates a literal query (without typo auto-correction) against the inverted index.
 */
function evaluateLiteralSearch(
  index: InvertedIndex,
  rawQuery: string,
  logicMode: QueryLogicMode = 'OR',
): SearchResponse {
  const startTime = performance.now();
  const query = parseSearchQuery(rawQuery);
  const totalQueryUnits = query.terms.length + query.phrases.length;

  if (totalQueryUnits === 0 || index.stats.indexedDocuments === 0) {
    return {
      query,
      results: [],
      queryTimeMs: Number((performance.now() - startTime).toFixed(3)),
      totalCandidates: 0,
    };
  }

  // Gather candidate document IDs that match at least one term or exact phrase.
  const candidateDocIds = new Set<string>();

  for (const term of query.terms) {
    const docPostings = index.postings.get(term);
    if (docPostings) {
      for (const docId of docPostings.keys()) {
        candidateDocIds.add(docId);
      }
    }
  }

  for (const phraseTokens of query.phrases) {
    if (phraseTokens.length === 0) continue;
    const anchorPostings = index.postings.get(phraseTokens[0]);
    if (anchorPostings) {
      for (const docId of anchorPostings.keys()) {
        candidateDocIds.add(docId);
      }
    }
  }

  const totalDocs = index.stats.indexedDocuments;
  const scoredResults: Array<{
    document: IndexedDocument;
    score: number;
    breakdown: SearchResult['breakdown'];
    matchedTerms: string[];
    matchedPhrases: string[];
    matchSpans: MatchSpan[];
    snippet: DocumentSnippet;
  }> = [];

  for (const docId of candidateDocIds) {
    const doc = index.documentsById.get(docId);
    if (!doc) continue;

    let termFrequencyScore = 0;
    let phraseBonus = 0;
    let totalOccurrences = 0;

    const matchedTerms: string[] = [];
    const matchedPhrases: string[] = [];
    const rawSpans: MatchSpan[] = [];

    // 1. Evaluate unquoted query terms
    for (const term of query.terms) {
      const docMap = index.postings.get(term);
      const posting = docMap?.get(docId);
      if (!posting || !docMap) continue;

      const tf = posting.termFrequency;
      const df = docMap.size;
      const idf = Math.log(1 + totalDocs / df);
      const tfSat = (tf * 2.2) / (tf + 1.2);

      termFrequencyScore += tfSat * idf;
      totalOccurrences += tf;
      matchedTerms.push(term);

      for (const offset of posting.offsets) {
        rawSpans.push({
          start: offset.start,
          end: offset.end,
          kind: 'term',
        });
      }
    }

    // 2. Evaluate quoted exact phrases
    for (let idx = 0; idx < query.phrases.length; idx += 1) {
      const phraseTokens = query.phrases[idx];
      const phraseSpans = findPhraseSpansFromPostings(index, docId, phraseTokens);
      if (phraseSpans.length === 0) continue;

      const phraseOccurrences = phraseSpans.length;
      const phraseWeight = 2.5 + phraseTokens.length * 0.75;
      phraseBonus += phraseWeight * (1 + Math.log1p(phraseOccurrences));
      totalOccurrences += phraseOccurrences;
      matchedPhrases.push(query.rawPhrases[idx]);

      for (const span of phraseSpans) {
        rawSpans.push(span);
      }
    }

    const matchedUnitCount = matchedTerms.length + matchedPhrases.length;
    if (matchedUnitCount === 0) {
      continue;
    }
    if (logicMode === 'AND' && matchedUnitCount < totalQueryUnits) {
      continue;
    }

    // 3. Query coverage bonus rewards matching more distinct terms/phrases
    const coverageRatio = matchedUnitCount / totalQueryUnits;
    const coverageScore = coverageRatio * 3.0;

    const roundedTf = Number(termFrequencyScore.toFixed(4));
    const roundedCoverage = Number(coverageScore.toFixed(4));
    const roundedPhrase = Number(phraseBonus.toFixed(4));
    const totalScore = Number((roundedTf + roundedCoverage + roundedPhrase).toFixed(4));

    const matchSpans = mergeMatchSpans(rawSpans);
    const snippet = buildContextualSnippet(doc.content, matchSpans);

    scoredResults.push({
      document: doc,
      score: totalScore,
      breakdown: {
        termFrequencyScore: roundedTf,
        coverageScore: roundedCoverage,
        phraseBonus: roundedPhrase,
        totalScore,
        matchedUnitCount,
        totalQueryUnits,
        totalOccurrences,
      },
      matchedTerms,
      matchedPhrases,
      matchSpans,
      snippet,
    });
  }

  // Deterministic ranking with strict tie-breakers
  scoredResults.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (b.breakdown.matchedUnitCount !== a.breakdown.matchedUnitCount) {
      return b.breakdown.matchedUnitCount - a.breakdown.matchedUnitCount;
    }
    if (b.breakdown.totalOccurrences !== a.breakdown.totalOccurrences) {
      return b.breakdown.totalOccurrences - a.breakdown.totalOccurrences;
    }
    const nameCompare = a.document.name.localeCompare(b.document.name);
    if (nameCompare !== 0) {
      return nameCompare;
    }
    return a.document.id.localeCompare(b.document.id);
  });

  const topScore = scoredResults.length > 0 ? scoredResults[0].score : 0;

  const results: SearchResult[] = scoredResults.map((entry, idx) => ({
    rank: idx + 1,
    document: entry.document,
    score: entry.score,
    normalizedScore:
      topScore > 0 ? Math.max(8, Math.round((entry.score / topScore) * 100)) : 0,
    breakdown: entry.breakdown,
    matchedTerms: entry.matchedTerms,
    matchedPhrases: entry.matchedPhrases,
    matchSpans: entry.matchSpans,
    snippet: entry.snippet,
  }));

  const queryTimeMs = Number((performance.now() - startTime).toFixed(3));

  return {
    query,
    results,
    queryTimeMs,
    totalCandidates: candidateDocIds.size,
  };
}

/**
 * Evaluates a query against the inverted index using deterministic TF-IDF saturation,
 * query unit coverage, exact phrase bonus, deterministic tie-breaking, and automatic
 * edit-distance typo correction for unquoted terms when helpful.
 */
export function searchIndex(
  index: InvertedIndex,
  rawQuery: string,
  options?: SearchOptions,
): SearchResponse {
  const overallStart = performance.now();
  const trimmed = rawQuery.trim();
  const disableTypoCorrection = options?.disableTypoCorrection === true;
  const logicMode: QueryLogicMode = options?.logicMode ?? 'OR';

  if (!trimmed) {
    return evaluateLiteralSearch(index, rawQuery, logicMode);
  }

  if (!disableTypoCorrection) {
    const correctedQuery = resolveTypoCorrectedQuery(index, trimmed);
    if (correctedQuery) {
      const correctedResponse = evaluateLiteralSearch(
        index,
        correctedQuery,
        logicMode,
      );
      if (correctedResponse.results.length > 0) {
        return {
          ...correctedResponse,
          queryTimeMs: Number((performance.now() - overallStart).toFixed(3)),
          originalQuery: trimmed,
          correctedQuery,
          usedLiteralFallback: false,
        };
      }
    }
  } else {
    const literalResponse = evaluateLiteralSearch(index, trimmed, logicMode);
    const possibleCorrection = resolveTypoCorrectedQuery(index, trimmed);
    return {
      ...literalResponse,
      queryTimeMs: Number((performance.now() - overallStart).toFixed(3)),
      originalQuery: trimmed,
      correctedQuery: possibleCorrection ?? undefined,
      usedLiteralFallback: true,
    };
  }

  return evaluateLiteralSearch(index, rawQuery, logicMode);
}
