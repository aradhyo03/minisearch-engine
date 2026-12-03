import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { IndexedDocument } from '../types/search';

export type PendingConfirmAction =
  | { type: 'remove-file'; document: IndexedDocument; corpusName: string }
  | {
      type: 'delete-corpus';
      corpusId: string;
      corpusName: string;
      indexedCount: number;
      totalScanned: number;
    };

interface ConfirmDialogProps {
  action: PendingConfirmAction | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  action,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!action) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const timer = window.setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 30);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.clearTimeout(timer);
    };
  }, [action, onCancel]);

  if (!action) {
    return null;
  }

  const isSingleRemoval = action.type === 'remove-file';
  const title = isSingleRemoval
    ? 'Remove file from corpus?'
    : 'Delete corpus?';
  const confirmLabel = isSingleRemoval ? 'Remove File' : 'Delete Corpus';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Blurred Backdrop Overlay */}
      <div
        onClick={onCancel}
        className="fixed inset-0 bg-black/45 dark:bg-black/60 transition-opacity"
        style={{
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }}
      />

      {/* Centered Kestrel Confirmation Card */}
      <div
        className="kestrel-reveal relative z-10 w-full max-w-md overflow-hidden rounded-[8px] border shadow-2xl"
        style={{
          backgroundColor: 'var(--kestrel-bg)',
          borderColor: 'var(--kestrel-border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{
            backgroundColor: 'var(--kestrel-surface)',
            borderColor: 'var(--kestrel-border)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border"
              style={{
                borderColor: 'rgba(220, 38, 38, 0.35)',
                backgroundColor: 'rgba(220, 38, 38, 0.1)',
              }}
            >
              <AlertTriangle
                className="h-3.5 w-3.5 text-[#DC2626] dark:text-[#EF4444]"
                aria-hidden="true"
              />
            </div>
            <h2
              id={titleId}
              className="text-sm font-semibold tracking-[-0.015em]"
              style={{ color: 'var(--kestrel-text)' }}
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel and close dialog"
            className="kestrel-btn-glass rounded-[5px] p-1 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div id={descriptionId} className="px-5 py-4">
          {isSingleRemoval ? (
            <div className="space-y-2.5">
              <div
                className="rounded-[6px] border px-3 py-2 font-mono text-xs font-medium"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
                title={action.document.path}
              >
                <span className="block truncate">{action.document.name}</span>
              </div>
              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Removing this file from{' '}
                <strong style={{ color: 'var(--kestrel-text)' }}>
                  {action.corpusName}
                </strong>{' '}
                will exclude it from search results and rebuild that corpus
                index.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div
                className="rounded-[6px] border px-3 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--kestrel-surface)',
                  borderColor: 'var(--kestrel-border)',
                  color: 'var(--kestrel-text)',
                }}
                title={action.corpusName}
              >
                <span className="block truncate">{action.corpusName}</span>
              </div>
              <p
                className="text-xs leading-relaxed"
                style={{ color: 'var(--kestrel-text-muted)' }}
              >
                Deleting this corpus will permanently remove its{' '}
                <span
                  className="font-mono font-medium tabular-nums"
                  style={{ color: 'var(--kestrel-text)' }}
                >
                  {action.indexedCount} indexed{' '}
                  {action.indexedCount === 1 ? 'file' : 'files'}
                </span>
                , inverted index, and isolated search analytics history.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{
            backgroundColor: 'var(--kestrel-surface)',
            borderColor: 'var(--kestrel-border)',
          }}
        >
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onCancel}
            className="kestrel-btn-glass rounded-[6px] px-3.5 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            className="kestrel-tactile rounded-[6px] border px-3.5 py-1.5 text-xs font-medium text-white transition-colors bg-[#DC2626] hover:bg-[#B91C1C] dark:bg-[#DC2626] dark:hover:bg-[#EF4444] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.18)',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
