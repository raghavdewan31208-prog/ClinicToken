import { AlertCircle, CheckCircle2, RotateCcw, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  message: string;
  variant: 'success' | 'error' | 'info';
  undoLabel?: string;
  onUndo?: () => void;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="no-print fixed bottom-20 right-4 left-4 z-50 flex flex-col items-end gap-2 sm:bottom-5 sm:left-auto sm:w-96"
    >
      {toasts.map((toast) => {
        const bgClass =
          toast.variant === 'error'
            ? 'border-red-300 bg-red-50 text-red-900'
            : toast.variant === 'success'
              ? 'border-teal-300 bg-white text-slate-900'
              : 'border-slate-300 bg-white text-slate-900';

        return (
          <div
            key={toast.id}
            role="status"
            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 shadow-lg ${bgClass}`}
          >
            {toast.variant === 'error' ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            )}

            <p className="flex-1 text-sm font-medium">{toast.message}</p>

            {toast.onUndo && (
              <button
                type="button"
                onClick={() => toast.onUndo?.()}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-teal-700 bg-teal-700 px-3 py-1 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{toast.undoLabel ?? 'Undo'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
