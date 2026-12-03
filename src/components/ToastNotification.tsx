import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { ToastMessage } from '../types/corpus';

interface ToastNotificationProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastNotification({
  toast,
  onDismiss,
}: ToastNotificationProps) {
  if (!toast) {
    return null;
  }

  const isSuccess = toast.tone === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="kestrel-glass kestrel-reveal fixed bottom-5 left-5 z-50 flex max-w-sm items-center gap-2.5 rounded-[8px] px-3.5 py-2.5 shadow-xl"
      style={{
        borderColor: isSuccess
          ? 'rgba(16, 185, 129, 0.45)'
          : 'rgba(239, 68, 68, 0.45)',
      }}
    >
      {isSuccess ? (
        <CheckCircle2
          className="h-4 w-4 shrink-0 text-[#059669] dark:text-[#10B981]"
          aria-hidden="true"
        />
      ) : (
        <AlertCircle
          className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#EF4444]"
          aria-hidden="true"
        />
      )}

      <span
        className="text-xs font-medium"
        style={{ color: 'var(--kestrel-text)' }}
      >
        {toast.message}
      </span>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="kestrel-tactile ml-1 shrink-0 rounded-[4px] p-1 text-[var(--kestrel-text-subtle)] transition-colors hover:bg-black/[0.06] hover:text-[var(--kestrel-text)] dark:hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#2563EB]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
