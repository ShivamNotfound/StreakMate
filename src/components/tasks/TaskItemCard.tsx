import { useState } from 'react';
import { Calendar, Check, Pencil, Trash2 } from 'lucide-react';
import { getTaskOverdueDays } from '../../lib/tasks';
import { formatReadableDate } from '../../lib/time';
import type { DailyTask } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface TaskItemCardProps {
  task: DailyTask;
  todayStr: string;
  onToggleComplete: (task: DailyTask) => Promise<void>;
  onEdit: (task: DailyTask) => void;
  onDelete: (taskId: string) => Promise<void>;
}

const PRIORITY_STYLES: Record<
  DailyTask['priority'],
  { label: string; dot: string; cls: string }
> = {
  high: {
    label: 'High',
    dot: 'bg-red-400',
    cls: 'border-danger-border bg-danger-soft text-danger-ink',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-amber-400',
    cls: 'border-warning-border bg-warning-soft text-warning-ink',
  },
  low: {
    label: 'Low',
    dot: 'bg-zinc-400',
    cls: 'border-border-subtle bg-surface-subtle text-ink-secondary',
  },
};

export function TaskItemCard({
  task,
  todayStr,
  onToggleComplete,
  onEdit,
  onDelete,
}: TaskItemCardProps) {
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isCompleted = task.status === 'completed';
  const overdueDays = !isCompleted ? getTaskOverdueDays(task.due_date, todayStr) : 0;
  const prio = PRIORITY_STYLES[task.priority];

  const subjectLabel = task.syllabus_subjects
    ? `${task.syllabus_subjects.code}: ${task.syllabus_subjects.name}`
    : (task.subjects?.name ?? null);
  const subjectColor = task.syllabus_subjects?.color ?? task.subjects?.color ?? '#6366f1';

  const chapterLabel =
    task.syllabus_chapters?.name ?? task.user_custom_chapters?.name ?? null;

  const handleToggle = async () => {
    setBusy(true);
    try {
      await onToggleComplete(task);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`rounded-[var(--radius-card)] border p-3 transition sm:p-4 ${
        overdueDays > 0
          ? 'border-warning-border bg-warning-soft/15'
          : isCompleted
            ? 'border-border-subtle bg-surface/65'
            : 'border-border-subtle bg-surface'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-1.5">
          {/* 44px touch-safe toggle button */}
          <button
            type="button"
            role="checkbox"
            aria-checked={isCompleted}
            aria-label={isCompleted ? `Mark "${task.title}" pending` : `Mark "${task.title}" completed`}
            disabled={busy}
            onClick={() => void handleToggle()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition hover:bg-hover disabled:opacity-50"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                isCompleted
                  ? 'border-success-solid bg-success-solid text-white'
                  : 'border-border-strong bg-surface-subtle'
              }`}
            >
              {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-1.5 pt-2">
            <p
              className={`text-sm font-medium leading-snug ${
                isCompleted ? 'text-ink-muted line-through' : 'text-ink'
              }`}
            >
              {task.title}
            </p>

            {task.description ? (
              <p className="text-xs leading-relaxed text-ink-secondary">{task.description}</p>
            ) : null}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${prio.cls}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${prio.dot}`} aria-hidden="true" />
                {prio.label}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] tabular-nums ${
                  overdueDays > 0
                    ? 'bg-warning-soft font-medium text-warning-ink'
                    : task.due_date === todayStr
                      ? 'bg-accent-soft font-medium text-accent-ink'
                      : 'bg-surface-subtle text-ink-secondary'
                }`}
              >
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {task.due_date === todayStr
                  ? 'Today'
                  : overdueDays > 0
                    ? `${formatReadableDate(task.due_date)} (${overdueDays}d overdue)`
                    : formatReadableDate(task.due_date)}
              </span>

              {subjectLabel ? (
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-secondary">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: subjectColor }}
                  />
                  <span className="truncate">{subjectLabel}</span>
                </span>
              ) : null}

              {chapterLabel ? (
                <span className="max-w-[260px] truncate rounded-md bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-muted sm:max-w-xs">
                  {chapterLabel}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => onEdit(task)}
            aria-label={`Edit task ${task.title}`}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-ink"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            aria-label={`Delete task ${task.title}`}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-danger-ink"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete study task?"
        description={`This permanently deletes "${task.title}".`}
        confirmLabel="Delete Task"
        destructive
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            await onDelete(task.id);
            setConfirmOpen(false);
          } finally {
            setBusy(false);
          }
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
