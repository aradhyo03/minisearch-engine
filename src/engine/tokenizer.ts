import type { MatchSpan, ParsedQuery, TokenOccurrence } from '../types/search';

const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const QUOTED_PHRASE_PATTERN = /"([^"]*)"/g;

/**
 * Deterministically normalizes input text using Unicode NFC and lowercase folding.
 */
export function normalizeText(text: string): string {
  return text.normalize('NFC').toLowerCase();
}

/**
 * Extracts normalized alphanumeric tokens along with their 0-based token position
 * and exact character [startOffset, endOffset) coordinates in the original text.
 */
export function tokenizeWithOffsets(text: string): TokenOccurrence[] {
  const tokens: TokenOccurrence[] = [];
  if (!text) return tokens;

  TOKEN_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  let position = 0;

  while ((match = TOKEN_PATTERN.exec(text)) !== null) {
    const rawToken = match[0];
    const normalized = normalizeText(rawToken);
    if (normalized.length > 0) {
      tokens.push({
        term: normalized,
        position,
        startOffset: match.index,
        endOffset: match.index + rawToken.length,
      });
      position += 1;
    }
  }

  return tokens;
}

/**
 * Returns an array of normalized tokens without offset metadata.
 */
export function tokenizeTerms(text: string): string[] {
  return tokenizeWithOffsets(text).map((entry) => entry.term);
}

/**
 * Parses a raw user query into deduplicated unquoted terms and quoted "exact phrases".
 * Example: `"inverted index" relevance scoring`
 *   -> phrases: [["inverted", "index"]], terms: ["relevance", "scoring"]
 */
export function parseSearchQuery(rawQuery: string): ParsedQuery {
  const phrases: string[][] = [];
  const rawPhrases: string[] = [];
  const seenPhraseKeys = new Set<string>();

  const remainder = rawQuery.replace(QUOTED_PHRASE_PATTERN, (_full, inner: string) => {
    const phraseTokens = tokenizeTerms(inner);
    if (phraseTokens.length > 0) {
      const key = phraseTokens.join('\u0000');
      if (!seenPhraseKeys.has(key)) {
        seenPhraseKeys.add(key);
        phrases.push(phraseTokens);
        rawPhrases.push(inner.trim());
      }
    }
    return ' ';
  });

  const termSet = new Set<string>();
  const terms: string[] = [];
  for (const term of tokenizeTerms(remainder)) {
    if (!termSet.has(term)) {
      termSet.add(term);
      terms.push(term);
    }
  }

  return {
    raw: rawQuery,
    terms,
    phrases,
    rawPhrases,
  };
}

/**
 * Finds exact consecutive phrase matches in a pre-tokenized document array.
 * Useful both for standalone testing and verification.
 */
export function findPhraseMatches(
  docTokens: TokenOccurrence[],
  phraseTokens: string[],
): MatchSpan[] {
  const spans: MatchSpan[] = [];
  if (phraseTokens.length === 0 || docTokens.length < phraseTokens.length) {
    return spans;
  }

  const phraseLen = phraseTokens.length;
  const limit = docTokens.length - phraseLen;

  for (let i = 0; i <= limit; i += 1) {
    let allMatch = true;
    for (let j = 0; j < phraseLen; j += 1) {
      if (docTokens[i + j].term !== phraseTokens[j]) {
        allMatch = false;
        break;
      }
    }

    if (allMatch) {
      spans.push({
        start: docTokens[i].startOffset,
        end: docTokens[i + phraseLen - 1].endOffset,
        kind: 'phrase',
      });
    }
  }

  return spans;
}
