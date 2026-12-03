import { useEffect, useId, useRef, useState } from 'react';
import {
  FilePlus2,
  FolderOpen,
  Layers,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { CorpusRecord, UploadModalMode } from '../types/corpus';

interface UploadModalProps {
  isOpen: boolean;
  initialMode: UploadModalMode;
  targetCorpus: CorpusRecord | null;
  existingCorpusNames: string[];
  isIngesting: boolean;
  onClose: () => void;
  onUploadFiles: (params: {
    mode: UploadModalMode;
    corpusName: string;
    files: File[];
    source: 'file' | 'folder';
    targetCorpusId?: string;
  }) => Promise<void>;
  onLoadSample: (params: {
    mode: UploadModalMode;
    corpusName: string;
    targetCorpusId?: string;
  }) => void;
}

function getNextDefaultCorpusName(existingNames: string[]): string {
  const normalized = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  let counter = 1;
  while (normalized.has(`corpus ${counter}`)) {
    counter += 1;
  }
  return `Corpus ${counter}`;
}

function getNextSampleCorpusName(existingNames: string[]): string {
  const normalized = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  if (!normalized.has('sample notes')) return 'Sample Notes';
  let counter = 2;
  while (normalized.has(`sample notes ${counter}`)) {
    counter += 1;
  }
  return `Sample Notes ${counter}`;
}

function suggestNameFromFiles(
  files: File[],
  source: 'file' | 'folder',
  fallback: string,
): string {
  if (files.length === 0) return fallback;
  if (source === 'folder') {
    const rel =
      'webkitRelativePath' in files[0] ? files[0].webkitRelativePath : '';
    const rootFolder = rel.split('/')[0]?.trim();
    if (rootFolder) return rootFolder;
  }
  if (files.length === 1) {
    const rawName = files[0].name.trim();
    const dotIndex = rawName.lastIndexOf('.');
    const stripped = dotIndex > 0 ? rawName.slice(0, dotIndex) : rawName;
    if (stripped) return stripped;
  }
  return fallback;
}

async function readDroppedEntries(
  items: DataTransferItemList,
): Promise<{ files: File[]; hasDirectory: boolean }> {
  const collected: File[] = [];
  let hasDirectory = false;

  async function traverseEntry(
    entry: FileSystemEntry,
    prefix: string,
  ): Promise<void> {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (file) => {
            if (prefix && !file.webkitRelativePath) {
              Object.defineProperty(file, 'webkitRelativePath', {
                value: `${prefix}${file.name}`,
                configurable: true,
              });
            }
            collected.push(file);
            resolve();
          },
          () => resolve(),
        );
      });
    } else if (entry.isDirectory) {
      hasDirectory = true;
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      const readBatch = (): Promise<FileSystemEntry[]> =>
        new Promise((resolve) => {
          reader.readEntries(
            (entries) => resolve(entries),
            () => resolve([]),
          );
        });

      let batch = await readBatch();
      while (batch.length > 0) {
        for (const child of batch) {
          await traverseEntry(child, `${prefix}${entry.name}/`);
        }
        batch = await readBatch();
      }
    }
  }

  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (typeof item.webkitGetAsEntry === 'function') {
      const entry = item.webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
  }

  if (entries.length > 0) {
    for (const entry of entries) {
      await traverseEntry(entry, '');
    }
  }

  return { files: collected, hasDirectory };
}

interface QueuedFileItem {
  id: string;
  file: File;
  path: string;
  source: 'file' | 'folder';
}

export function UploadModal({
  isOpen,
  initialMode,
  targetCorpus,
  existingCorpusNames,
  isIngesting,
  onClose,
  onUploadFiles,
}: UploadModalProps) {
  const titleId = useId();
  const nameInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const canUpdateTarget = targetCorpus !== null;
  const resolvedInitialMode: UploadModalMode =
    initialMode === 'update' && canUpdateTarget ? 'update' : 'create';

  const [mode, setMode] = useState<UploadModalMode>(resolvedInitialMode);
  const [corpusName, setCorpusName] = useState(() =>
    getNextDefaultCorpusName(existingCorpusNames),
  );
  const [hasEditedName, setHasEditedName] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [queuedItems, setQueuedItems] = useState<QueuedFileItem[]>([]);

  const wasOpenRef = useRef(false);

  // Reset modal fields only when transitioning from closed to open
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setMode(initialMode === 'update' && targetCorpus ? 'update' : 'create');
      setCorpusName(getNextDefaultCorpusName(existingCorpusNames));
      setHasEditedName(false);
      setIsDragging(false);
      setQueuedItems([]);

      const timer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, initialMode, targetCorpus, existingCorpusNames]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isIngesting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isIngesting, isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const effectiveMode: UploadModalMode =
    mode === 'update' && canUpdateTarget ? 'update' : 'create';

  const addFilesToQueue = (files: File[], source: 'file' | 'folder') => {
    if (files.length === 0) return;
    const nextQueueItems: QueuedFileItem[] = files.map((file, idx) => {
      const relPath =
        'webkitRelativePath' in file && file.webkitRelativePath
          ? file.webkitRelativePath
          : file.name;
      return {
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        path: relPath,
        source,
      };
    });

    setQueuedItems((prev) => {
      const combined = [...prev, ...nextQueueItems];
      if (!hasEditedName && combined.length > 0) {
        const primarySource = combined[0].source;
        const rawFiles = combined.map((i) => i.file);
        const suggested = suggestNameFromFiles(
          rawFiles,
          primarySource,
          corpusName,
        );
        if (suggested) {
          setCorpusName(suggested);
        }
      }
      return combined;
    });
  };

  const handleFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    source: 'file' | 'folder',
  ) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = '';
    addFilesToQueue(files, source);
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isIngesting) return;

    if (event.dataTransfer.items && event.dataTransfer.items.length > 0) {
      const { files, hasDirectory } = await readDroppedEntries(
        event.dataTransfer.items,
      );
      if (files.length > 0) {
        const source = hasDirectory ? 'folder' : 'file';
        addFilesToQueue(files, source);
        return;
      }
    }

    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      const files = Array.from(event.dataTransfer.files);
      addFilesToQueue(files, 'file');
    }
  };

  const handleRemoveQueuedItem = (itemId: string) => {
    setQueuedItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleClearQueue = () => {
    setQueuedItems([]);
  };

  const handleExecuteUpload = async () => {
    if (queuedItems.length === 0 || isIngesting) return;
    const files = queuedItems.map((item) => item.file);
    const primarySource = queuedItems[0].source;
    const trimmed = corpusName.trim();
    const defaultName = getNextDefaultCorpusName(existingCorpusNames);
    const resolvedCorpusName = hasEditedName && trimmed.length > 0
      ? trimmed
      : suggestNameFromFiles(files, primarySource, trimmed || defaultName);

    await onUploadFiles({
      mode: effectiveMode,
      corpusName: resolvedCorpusName,
      files,
      source: primarySource,
      targetCorpusId: targetCorpus?.id,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Blurred Backdrop Overlay */}
      <div
        onClick={() => {
          if (!isIngesting) onClose();
        }}
        className="fixed inset-0 bg-black/45 dark:bg-black/60 transition-opacity"
        style={{
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      />

      {/* Centered Kestrel Upload Modal */}
      <div
        className="kestrel-reveal relative z-10 w-full max-w-lg overflow-hidden rounded-[8px] border shadow-2xl"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
        }}
      >
        {/* Modal Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{
            backgroundColor: 'var(--kestrel-surface)',
            borderColor: 'var(--kestrel-border)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border text-[#2563EB]"
              style={{
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                borderColor: 'rgba(37, 99, 235, 0.3)',
              }}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="text-sm font-semibold tracking-[-0.015em]"
                style={{ color: 'var(--kestrel-text)' }}
              >
                Upload Documents
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Stage files and ingest them into an isolated corpus.
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            disabled={isIngesting}
            onClick={onClose}
            aria-label="Close upload modal"
            className="kestrel-btn-glass rounded-[6px] p-1.5 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-4 px-5 py-4">
          {/* 1. Mode Selector: Create New Corpus vs Update Present Corpus */}
          <div>
            <span
              className="mb-1.5 block text-xs font-medium"
              style={{ color: 'var(--kestrel-text-muted)' }}
            >
              Destination
            </span>
            <div
              role="radiogroup"
              aria-label="Upload corpus mode"
              className="grid grid-cols-2 gap-1.5 rounded-[6px] border p-1"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <button
                type="button"
                role="radio"
                aria-checked={effectiveMode === 'create'}
                onClick={() => setMode('create')}
                className={`kestrel-tactile flex h-8 items-center justify-center whitespace-nowrap rounded-[5px] px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  effectiveMode === 'create'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                Create New Corpus
              </button>

              <button
                type="button"
                role="radio"
                disabled={!canUpdateTarget}
                aria-checked={effectiveMode === 'update'}
                onClick={() => {
                  if (canUpdateTarget) setMode('update');
                }}
                className={`kestrel-tactile flex h-8 items-center justify-center whitespace-nowrap rounded-[5px] px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  effectiveMode === 'update'
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[var(--kestrel-text-muted)] hover:text-[var(--kestrel-text)] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                Update Present Corpus
              </button>
            </div>
          </div>

          {/* 2. Editable Corpus Name (Create) OR Target Corpus Readout (Update) */}
          {effectiveMode === 'create' ? (
            <div>
              <label
                htmlFor={nameInputId}
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Corpus Name
              </label>
              <input
                id={nameInputId}
                type="text"
                value={corpusName}
                onChange={(e) => {
                  setCorpusName(e.target.value);
                  setHasEditedName(true);
                }}
                placeholder={getNextDefaultCorpusName(existingCorpusNames)}
                className="w-full rounded-[6px] border px-3 py-2 text-xs font-medium transition-colors focus:border-[#2563EB] focus:outline-none"
                style={{
                  backgroundColor: 'var(--kestrel-surface-elevated)',
                  borderColor: 'var(--kestrel-border-strong)',
                  color: 'var(--kestrel-text)',
                }}
              />
            </div>
          ) : (
            <div
              className="flex items-center justify-between gap-3 rounded-[6px] border px-3 py-2.5"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Layers
                  className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span
                    className="block text-[11px]"
                    style={{ color: 'var(--kestrel-text-subtle)' }}
                  >
                    Updating corpus
                  </span>
                  <span
                    className="block truncate text-xs font-semibold"
                    style={{ color: 'var(--kestrel-text)' }}
                    title={targetCorpus?.name}
                  >
                    {targetCorpus?.name}
                  </span>
                </div>
              </div>
              <span
                className="shrink-0 font-mono text-xs tabular-nums"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                {targetCorpus?.summary.indexedCount ?? 0} indexed
              </span>
            </div>
          )}

          {/* 3. File / Folder Pickers */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={isIngesting}
              onClick={() => fileInputRef.current?.click()}
              className="kestrel-btn-glass flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-[6px] px-3 text-xs font-medium disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Select Files</span>
            </button>

            <button
              type="button"
              disabled={isIngesting}
              onClick={() => folderInputRef.current?.click()}
              className="kestrel-btn-glass flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-[6px] px-3 text-xs font-medium disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Select Folder</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFileChange(e, 'file')}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            onChange={(e) => handleFileChange(e, 'folder')}
          />

          {/* 4. Drag & Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => void handleDrop(e)}
            className="flex flex-col items-center justify-center gap-1.5 rounded-[6px] border border-dashed px-4 py-5 text-center transition-colors"
            style={{
              borderColor: isDragging
                ? '#2563EB'
                : 'var(--kestrel-border-strong)',
              backgroundColor: isDragging
                ? 'rgba(37, 99, 235, 0.08)'
                : 'var(--kestrel-surface)',
            }}
          >
            <Upload
              className="h-4 w-4"
              style={{
                color: isDragging ? '#2563EB' : 'var(--kestrel-text-subtle)',
              }}
              aria-hidden="true"
            />
            <p
              className="text-xs font-medium"
              style={{ color: 'var(--kestrel-text)' }}
            >
              Drag & Drop files or folder here
            </p>
            <p
              className="text-[11px]"
              style={{ color: 'var(--kestrel-text-subtle)' }}
            >
              UTF-8 text files are staged for review before upload.
            </p>
          </div>

          {/* 5. Staged File Queue Section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--kestrel-text)' }}>
                Queued Files ({queuedItems.length})
              </span>
              {queuedItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearQueue}
                  className="font-mono text-[11px] text-[#DC2626] dark:text-[#EF4444] hover:underline"
                >
                  Clear queue
                </button>
              )}
            </div>

            <div
              className="max-h-36 overflow-y-auto rounded-[6px] border p-1"
              style={{
                backgroundColor: 'var(--kestrel-surface)',
                borderColor: 'var(--kestrel-border)',
              }}
            >
              {queuedItems.length === 0 ? (
                <p className="py-4 text-center text-xs" style={{ color: 'var(--kestrel-text-subtle)' }}>
                  No files staged in upload queue yet.
                </p>
              ) : (
                <ul className="kestrel-divide-y space-y-1">
                  {queuedItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-[4px] px-2 py-1 text-xs"
                      style={{ backgroundColor: 'var(--kestrel-surface-elevated)' }}
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={item.path} style={{ color: 'var(--kestrel-text)' }}>
                        {item.path}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums" style={{ color: 'var(--kestrel-text-muted)' }}>
                        {Math.round(item.file.size / 1024)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveQueuedItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="shrink-0 rounded p-0.5 text-[var(--kestrel-text-subtle)] hover:text-[#DC2626]"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* 6. Explicit Upload Button Footer */}
          <div
            className="flex items-center justify-end gap-2 border-t pt-3"
            style={{ borderColor: 'var(--kestrel-border-subtle)' }}
          >
            <button
              type="button"
              disabled={isIngesting}
              onClick={onClose}
              className="kestrel-btn-glass rounded-[6px] px-3.5 py-2 text-xs font-medium"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={queuedItems.length === 0 || isIngesting}
              onClick={() => void handleExecuteUpload()}
              className="kestrel-btn-primary inline-flex items-center gap-1.5 rounded-[6px] px-4 py-2 text-xs font-medium disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isIngesting ? 'Ingesting...' : `Upload (${queuedItems.length})`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
