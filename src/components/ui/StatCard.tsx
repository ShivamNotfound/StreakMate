import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  icon: ReactNode;
  accent?: 'indigo' | 'emerald' | 'amber' | 'neutral';
}

const ACCENT_STYLES = {
  indigo: 'bg-accent-soft text-accent-ink border-transparent',
  emerald: 'bg-success-soft text-success-ink border-success-border/60',
  amber: 'bg-warning-soft text-warning-ink border-warning-border/60',
  neutral: 'bg-surface-subtle text-ink-secondary border-border-subtle',
} as const;

export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = 'neutral',
}: StatCardProps) {
  return (
    <div className="ui-card min-w-0 p-3.5 transition-colors hover:border-border-strong sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            {label}
          </p>
          <p className="mt-1.5 whitespace-nowrap text-lg font-semibold tracking-tight text-ink tabular-nums sm:text-2xl">
            {value}
          </p>
          {hint ? (
            <p className="mt-1 text-[11px] leading-snug text-ink-secondary sm:text-xs">{hint}</p>
          ) : null}
        </div>
        <div
          aria-hidden="true"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border sm:h-9 sm:w-9 sm:rounded-xl ${ACCENT_STYLES[accent]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
