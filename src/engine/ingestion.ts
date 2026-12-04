import type {
  DocumentSource,
  IndexedDocument,
  IngestionSummary,
  SkippedFile,
} from '../types/search';
import { tokenizeTerms } from './tokenizer';

export interface SampleCorpusEntry {
  id: string;
  name: string;
  path: string;
  content?: string;
  rawBytes?: Uint8Array;
}

const KNOWN_BINARY_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'ico',
  'pdf',
  'zip',
  'gz',
  'tar',
  '7z',
  'rar',
  'exe',
  'dll',
  'so',
  'dylib',
  'bin',
  'wasm',
  'mp3',
  'mp4',
  'mov',
  'avi',
  'woff',
  'woff2',
  'ttf',
  'otf',
  'sqlite',
  'db',
]);

function extractExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === filename.length - 1) return '';
  return filename.slice(dotIdx + 1).toLowerCase();
}

function countLines(text: string): number {
  if (text.length === 0) return 0;
  let lines = 1;
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) {
      lines += 1;
    }
  }
  return lines;
}

function normalizePathKey(path: string): string {
  return path.trim().replace(/\\/g, '/').toLowerCase();
}

function normalizeFilenameKey(name: string): string {
  return name.trim().toLowerCase();
}

function normalizeContentKey(content: string): string {
  return content.replace(/\r\n/g, '\n');
}

export function createEmptyIngestionSummary(): IngestionSummary {
  return {
    totalScanned: 0,
    indexedCount: 0,
    skippedEmptyCount: 0,
    skippedUnreadableCount: 0,
    indexedDocuments: [],
    skippedEmpty: [],
    skippedUnreadable: [],
    ingestedAtMs: 0,
  };
}

export function removeDocumentFromSummary(
  summary: IngestionSummary,
  docId: string,
): IngestionSummary {
  const nextIndexed = summary.indexedDocuments.filter(
    (doc) => doc.id !== docId,
  );
  if (nextIndexed.length === summary.indexedDocuments.length) {
    return summary;
  }
  return {
    ...summary,
    indexedDocuments: nextIndexed,
    indexedCount: nextIndexed.length,
    totalScanned:
      nextIndexed.length +
      summary.skippedEmpty.length +
      summary.skippedUnreadable.length,
  };
}

/**
 * Inspects raw bytes for binary headers, null bytes, or suspicious control sequences,
 * then strictly decodes UTF-8 without throwing unhandled errors.
 */
function inspectAndDecodeBytes(
  bytes: Uint8Array,
  extension: string,
): { ok: true; text: string } | { ok: false; reason: 'empty' | 'unreadable'; detail: string } {
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      reason: 'empty',
      detail: '0 bytes (empty file)',
    };
  }

  if (KNOWN_BINARY_EXTENSIONS.has(extension)) {
    return {
      ok: false,
      reason: 'unreadable',
      detail: `Binary format (.${extension}) is not searchable plain text`,
    };
  }

  // Inspect up to the first 16 KB for null bytes or non-text control characters
  const sampleLimit = Math.min(bytes.byteLength, 16384);
  let controlByteCount = 0;

  for (let i = 0; i < sampleLimit; i += 1) {
    const byte = bytes[i];
    if (byte === 0) {
      return {
        ok: false,
        reason: 'unreadable',
        detail: 'Detected null byte (0x00) in binary or corrupted payload',
      };
    }

    // Allow tab (9), LF (10), CR (13); flag other ASCII control bytes < 32
    if (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13) {
      controlByteCount += 1;
    }
  }

  if (sampleLimit > 0 && controlByteCount / sampleLimit > 0.02) {
    return {
      ok: false,
      reason: 'unreadable',
      detail: 'High density of non-printable control bytes (binary data)',
    };
  }

  let decoded: string;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoded = decoder.decode(bytes);
  } catch {
    return {
      ok: false,
      reason: 'unreadable',
      detail: 'Invalid UTF-8 byte sequence or corrupted character encoding',
    };
  }

  if (decoded.trim().length === 0) {
    return {
      ok: false,
      reason: 'empty',
      detail: 'Contains only whitespace or blank lines',
    };
  }

  return { ok: true, text: decoded };
}

function buildSummary(
  indexedDocuments: IndexedDocument[],
  skippedEmpty: SkippedFile[],
  skippedUnreadable: SkippedFile[],
  totalScanned: number,
  startMs: number,
): IngestionSummary {
  return {
    totalScanned,
    indexedCount: indexedDocuments.length,
    skippedEmptyCount: skippedEmpty.length,
    skippedUnreadableCount: skippedUnreadable.length,
    indexedDocuments,
    skippedEmpty,
    skippedUnreadable,
    ingestedAtMs: Number((performance.now() - startMs).toFixed(2)),
  };
}

/**
 * Safely ingests browser File objects (from file picker, folder picker, or drag-and-drop).
 * Never throws on empty, binary, or corrupted files, and skips duplicates by
 * normalized path/filename or identical text content.
 */
export async function ingestFiles(
  fileList: FileList | File[],
  sourceHint?: DocumentSource,
  existingSummary?: IngestionSummary,
): Promise<IngestionSummary> {
  const startMs = performance.now();
  const files = Array.from(fileList);

  const indexedDocuments: IndexedDocument[] = existingSummary
    ? [...existingSummary.indexedDocuments]
    : [];
  const skippedEmpty: SkippedFile[] = existingSummary
    ? [...existingSummary.skippedEmpty]
    : [];
  const skippedUnreadable: SkippedFile[] = existingSummary
    ? [...existingSummary.skippedUnreadable]
    : [];

  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();
  const seenNames = new Set<string>();
  const seenContents = new Set<string>();

  for (const doc of indexedDocuments) {
    seenIds.add(doc.id);
    seenPaths.add(normalizePathKey(doc.path));
    seenNames.add(normalizeFilenameKey(doc.name));
    seenContents.add(normalizeContentKey(doc.content));
  }
  for (const item of skippedEmpty) {
    seenIds.add(item.id);
  }
  for (const item of skippedUnreadable) {
    seenIds.add(item.id);
  }

  for (const file of files) {
    const relativePath =
      'webkitRelativePath' in file && file.webkitRelativePath
        ? file.webkitRelativePath
        : file.name;

    const source: DocumentSource =
      sourceHint ??
      ('webkitRelativePath' in file && file.webkitRelativePath ? 'folder' : 'file');

    let uniqueId = relativePath;
    let suffix = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${relativePath}#${suffix}`;
      suffix += 1;
    }
    seenIds.add(uniqueId);

    const normalizedPath = normalizePathKey(relativePath);
    const normalizedName = normalizeFilenameKey(file.name);

    if (seenPaths.has(normalizedPath) || seenNames.has(normalizedName)) {
      skippedUnreadable.push({
        id: uniqueId,
        name: file.name,
        path: relativePath,
        sizeBytes: file.size,
        reason: 'duplicate',
        detail: 'Duplicate file skipped (matching path or filename)',
      });
      continue;
    }

    const extension = extractExtension(file.name);

    try {
      if (file.size === 0) {
        skippedEmpty.push({
          id: uniqueId,
          name: file.name,
          path: relativePath,
          sizeBytes: 0,
          reason: 'empty',
          detail: '0 bytes (empty file)',
        });
        continue;
      }

      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const outcome = inspectAndDecodeBytes(bytes, extension);

      if ('reason' in outcome) {
        const skippedEntry: SkippedFile = {
          id: uniqueId,
          name: file.name,
          path: relativePath,
          sizeBytes: file.size,
          reason: outcome.reason,
          detail: outcome.detail,
        };
        if (outcome.reason === 'empty') {
          skippedEmpty.push(skippedEntry);
        } else {
          skippedUnreadable.push(skippedEntry);
        }
        continue;
      }

      const normalizedContent = normalizeContentKey(outcome.text);
      if (seenContents.has(normalizedContent)) {
        skippedUnreadable.push({
          id: uniqueId,
          name: file.name,
          path: relativePath,
          sizeBytes: file.size,
          reason: 'duplicate',
          detail: 'Duplicate file skipped (identical text content)',
        });
        continue;
      }

      const tokens = tokenizeTerms(outcome.text);
      if (tokens.length === 0) {
        skippedEmpty.push({
          id: uniqueId,
          name: file.name,
          path: relativePath,
          sizeBytes: file.size,
          reason: 'empty',
          detail: 'No searchable alphanumeric tokens found',
        });
        continue;
      }

      seenPaths.add(normalizedPath);
      seenNames.add(normalizedName);
      seenContents.add(normalizedContent);

      indexedDocuments.push({
        id: uniqueId,
        name: file.name,
        path: relativePath,
        extension,
        sizeBytes: file.size,
        content: outcome.text,
        tokenCount: tokens.length,
        lineCount: countLines(outcome.text),
        source,
      });
    } catch (err) {
      skippedUnreadable.push({
        id: uniqueId,
        name: file.name,
        path: relativePath,
        sizeBytes: file.size,
        reason: 'unreadable',
        detail:
          err instanceof Error && err.message
            ? `Read error: ${err.message}`
            : 'Unable to read file stream',
      });
    }
  }

  return buildSummary(
    indexedDocuments,
    skippedEmpty,
    skippedUnreadable,
    (existingSummary?.totalScanned ?? 0) + files.length,
    startMs,
  );
}

/**
 * Ingests the built-in sample notes corpus through the exact same fault-tolerant
 * byte validation pipeline used for user-uploaded files and folders.
 */
export function ingestSampleCorpus(entries: SampleCorpusEntry[]): IngestionSummary {
  const startMs = performance.now();
  const encoder = new TextEncoder();

  const indexedDocuments: IndexedDocument[] = [];
  const skippedEmpty: SkippedFile[] = [];
  const skippedUnreadable: SkippedFile[] = [];

  for (const entry of entries) {
    const extension = extractExtension(entry.name);

    try {
      const bytes = entry.rawBytes ?? encoder.encode(entry.content ?? '');
      const outcome = inspectAndDecodeBytes(bytes, extension);

      if ('reason' in outcome) {
        const skippedEntry: SkippedFile = {
          id: entry.id,
          name: entry.name,
          path: entry.path,
          sizeBytes: bytes.byteLength,
          reason: outcome.reason,
          detail: outcome.detail,
        };
        if (outcome.reason === 'empty') {
          skippedEmpty.push(skippedEntry);
        } else {
          skippedUnreadable.push(skippedEntry);
        }
        continue;
      }

      const tokens = tokenizeTerms(outcome.text);
      if (tokens.length === 0) {
        skippedEmpty.push({
          id: entry.id,
          name: entry.name,
          path: entry.path,
          sizeBytes: bytes.byteLength,
          reason: 'empty',
          detail: 'No searchable alphanumeric tokens found',
        });
        continue;
      }

      indexedDocuments.push({
        id: entry.id,
        name: entry.name,
        path: entry.path,
        extension,
        sizeBytes: bytes.byteLength,
        content: outcome.text,
        tokenCount: tokens.length,
        lineCount: countLines(outcome.text),
        source: 'sample',
      });
    } catch {
      skippedUnreadable.push({
        id: entry.id,
        name: entry.name,
        path: entry.path,
        sizeBytes: entry.rawBytes?.byteLength ?? 0,
        reason: 'unreadable',
        detail: 'Unexpected decode error while reading sample document',
      });
    }
  }

  return buildSummary(
    indexedDocuments,
    skippedEmpty,
    skippedUnreadable,
    entries.length,
    startMs,
  );
}
