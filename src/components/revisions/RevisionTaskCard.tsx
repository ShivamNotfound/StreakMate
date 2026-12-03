import { useRef, useState, type FormEvent } from 'react';
import { Calendar, Check, RotateCcw, SkipForward } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { useTodayDate } from '../../hooks/useTodayDate';
import type { RevisionViewItem } from '../../lib/revisions';
import {
  addDaysToDateString,
  formatFullDate,
  formatReadableDate,
  formatTimeOfDay,
} from '../../lib/time';
import type { RevisionTask } from '../../types/database';

interface RevisionTaskCardProps {
  item: RevisionViewItem;
  onComplete: (taskId: string) => Promise<void>;
  onSkip: (taskId: string) => Promise<void>;
  onReopen: (taskId: string) => Promise<void>;
  onReschedule: (task: RevisionTask, nextDate: string) => Promise<void>;
}

export function RevisionTaskCard({
  item,
  onComplete,
  onSkip,
  onReopen,
  onReschedule,
}: RevisionTaskCardProps) {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? 'UTC';
  const todayStr = useTodayDate(tz);
  const { task, chapterName, subjectCode, subjectName, subjectColor, cycleNumber, daysOverdue } =
    item;

  const [rescheduling, setRescheduling] = useState(false);
  const [dateDraft, setDateDraft] = useState(task.due_date);
  const [busy, setBusy] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);

  const handleAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const handleRescheduleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dateDraft) return;
    setBusy(true);
    try {
      await onReschedule(task, dateDraft);
      setRescheduling(false);
    } finally {
      setBusy(false);
    }
  };

  const quickShiftDate = (deltaDays: number) => {
    setDateDraft(addDaysToDateString(todayStr, deltaDays));
  };

  return (
    <div
      className={`rounded-[var(--radius-card)] border p-4 transition ${
        daysOverdue > 0
          ? 'border-warning-border bg-warning-soft/15'
          : task.status === 'completed'
            ? 'border-success-border/70 bg-surface'
            : 'border-border-subtle bg-surface'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: subjectColor }}
            />
            <Link
              to={`/syllabus/${task.subject_id}`}
              className="text-xs font-semibold text-ink-secondary hover:text-accent-ink"
            >
              {subjectCode}: {subjectName}
            </Link>
            <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-ink tabular-nums">
              Revision {task.revision_number} • Day +{task.interval_days}
            </span>
            {cycleNumber > 1 ? (
              <span className="ui-card-subtle px-1.5 py-0.5 text-[11px] text-ink-muted">
                Cycle #{cycleNumber}
              </span>
            ) : null}
            {daysOverdue > 0 ? (
              <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-ink tabular-nums">
                {daysOverdue} {daysOverdue === 1 ? 'day' : 'days'} overdue
              </span>
            ) : null}
          </div>

          <h3 className="text-sm font-medium leading-snug text-ink">{chapterName}</h3>

          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
            <span>Due: {formatFullDate(task.due_date)}</span>
            {task.due_date !== task.original_due_date ? (
              <span className="text-ink-muted">
                (Originally {formatReadableDate(task.original_due_date)})
              </span>
            ) : null}
            {task.status === 'completed' && task.completed_at ? (
              <span className="text-success-ink">
                Completed {formatTimeOfDay(task.completed_at, tz)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {task.status === 'pending' ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(() => onComplete(task.id))}
                className="ui-btn-success min-h-10 flex-1 px-3.5 text-xs sm:flex-initial"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Complete
              </button>
              <button
                type="button"
                disabled={busy}
                aria-expanded={rescheduling}
                onClick={() => {
                  setDateDraft(task.due_date >= todayStr ? task.due_date : addDaysToDateString(todayStr, 1));
                  const next = !rescheduling;
                  setRescheduling(next);
                  if (next) {
                    window.setTimeout(() => dateInputRef.current?.focus(), 0);
                  }
                }}
                className="ui-btn-secondary min-h-10 px-3 text-xs"
              >
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                Reschedule
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(() => onSkip(task.id))}
                aria-label={`Skip ${chapterName} revision ${task.revision_number}`}
                className="ui-btn-secondary min-h-10 px-3 text-xs text-ink-secondary"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                Skip
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAction(() => onReopen(task.id))}
              className="ui-btn-secondary min-h-10 px-3 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Mark Pending
            </button>
          )}
        </div>
      </div>

      {rescheduling ? (
        <form
          onSubmit={handleRescheduleSubmit}
          className="mt-3 space-y-3 border-t border-border-subtle pt-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-ink-muted">Quick pick:</span>
            <button
              type="button"
              onClick={() => quickShiftDate(0)}
              className="min-h-8 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs text-ink-secondary hover:text-ink"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => quickShiftDate(1)}
              className="min-h-8 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs text-ink-secondary hover:text-ink"
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => quickShiftDate(3)}
              className="min-h-8 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs text-ink-secondary hover:text-ink"
            >
              +3 days
            </button>
            <button
              type="button"
              onClick={() => quickShiftDate(7)}
              className="min-h-8 rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs text-ink-secondary hover:text-ink"
            >
              +1 week
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="sm:w-52">
              <label htmlFor={`reschedule-${task.id}`} className="block text-xs text-ink-secondary">
                New revision date
              </label>
              <input
                ref={dateInputRef}
                id={`reschedule-${task.id}`}
                type="date"
                required
                value={dateDraft}
                onChange={(e) => setDateDraft(e.target.value)}
                className="ui-input mt-1"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="ui-btn-primary flex-1 text-xs sm:flex-initial">
                Save Date
              </button>
              <button
                type="button"
                onClick={() => setRescheduling(false)}
                className="ui-btn-secondary text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}
