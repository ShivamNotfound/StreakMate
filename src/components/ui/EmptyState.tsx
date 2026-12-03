import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border-strong bg-surface-subtle/60 px-5 py-9 text-center">
      <div
        aria-hidden="true"
        className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink-secondary"
      >
        {icon}
      </div>
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-secondary">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
