import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastContext, type ToastApi, type ToastVariant } from './toast-context';

interface ToastItem {
  id: number;
  variant: ToastVariant;
  message: string;
}

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconColor: string }
> = {
  success: {
    container: 'border-success-border bg-surface-elevated text-ink',
    iconColor: 'text-success-ink',
  },
  error: {
    container: 'border-danger-border bg-surface-elevated text-ink',
    iconColor: 'text-danger-ink',
  },
  info: {
    container: 'border-border-strong bg-surface-elevated text-ink',
    iconColor: 'text-accent-ink',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (variant: ToastVariant, message: string) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, variant, message }]);
      window.setTimeout(() => {
        dismiss(id);
      }, variant === 'error' ? 5000 : 3400);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (msg) => push('success', msg),
      error: (msg) => push('error', msg),
      info: (msg) => push('info', msg),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {toasts.length > 0 ? (
        <div
          aria-live="polite"
          aria-relevant="additions"
          className="pointer-events-none fixed inset-x-3 bottom-[calc(4.9rem+env(safe-area-inset-bottom))] z-50 flex flex-col gap-2 sm:left-auto sm:right-5 sm:w-88 lg:bottom-5"
        >
          {toasts.map((item) => {
            const style = VARIANT_STYLES[item.variant];
            const Icon =
              item.variant === 'success'
                ? CheckCircle2
                : item.variant === 'error'
                  ? AlertCircle
                  : Info;

            return (
              <div
                key={item.id}
                role={item.variant === 'error' ? 'alert' : 'status'}
                className={`pointer-events-auto flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-[var(--shadow-elevated)] ${style.container}`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Icon className={`h-4 w-4 shrink-0 ${style.iconColor}`} aria-hidden="true" />
                  <span className="text-xs font-medium leading-snug text-ink">{item.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}
