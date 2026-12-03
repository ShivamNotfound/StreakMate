import { useState } from 'react';
import { Clock, History, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { useTodayDate } from '../../hooks/useTodayDate';
import {
  formatDurationCompact,
  formatReadableDate,
  formatTimeOfDay,
} from '../../lib/time';
import type { StudySession } from '../../types/database';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';

interface SessionHistoryListProps {
  sessions: StudySession[];
  loading: boolean;
  onDeleteSession: (sessionId: string) => Promise<void>;
}

const MODE_LABELS: Record<StudySession['mode'], string> = {
  pomodoro_25: '25/5',
  pomodoro_50: '50/10',
  custom: 'Custom',
  stopwatch: 'Stopwatch',
};

export function SessionHistoryList({
  sessions,
  loading,
  onDeleteSession,
}: SessionHistoryListProps) {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? 'UTC';
  const todayStr = useTodayDate(tz);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!confirmId) return;
    setDeleting(true);
    try {
      await onDeleteSession(confirmId);
      setConfirmId(null);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="ui-card space-y-3 p-5" aria-busy="true" aria-label="Loading session history">
        <div className="h-4 w-36 animate-pulse rounded bg-hover" />
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="h-14 animate-pulse rounded-xl bg-surface-subtle" />
        ))}
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<History className="h-5 w-5" />}
        title="Your study journey starts here"
        description="Start your first focus session above to build your timeline and daily streak."
      />
    );
  }

  return (
    <section className="ui-card">
      <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-ink">Session History</h2>
        <span className="text-xs text-ink-muted tabular-nums">{sessions.length} recent</span>
      </div>

      <ul className="divide-y divide-border-subtle">
        {sessions.map((session) => {
          const isToday = session.local_date === todayStr;
          const subjectLabel = session.syllabus_subjects
            ? `${session.syllabus_subjects.code}: ${session.syllabus_subjects.name}`
            : (session.subjects?.name ?? 'General Study');
          const durationLabel = formatDurationCompact(session.duration_seconds);

          return (
            <li
              key={session.id}
              className="flex flex-col gap-2 px-4 py-3.5 transition hover:bg-hover sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor:
                        session.syllabus_subjects?.color ??
                        session.subjects?.color ??
                        'var(--accent-primary)',
                    }}
                  />
                  <span className="truncate text-sm font-medium text-ink">{subjectLabel}</span>
                  <span className="rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-secondary">
                    {MODE_LABELS[session.mode]}
                  </span>
                </div>
                {session.notes ? (
                  <p className="mt-1 truncate text-xs text-ink-secondary">{session.notes}</p>
                ) : null}
                <p className="mt-1 text-xs text-ink-muted">
                  {isToday ? 'Today' : formatReadableDate(session.local_date)} •{' '}
                  {formatTimeOfDay(session.started_at, tz)} – {formatTimeOfDay(session.ended_at, tz)}
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                <span className="ui-card-subtle inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-ink tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                  {durationLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmId(session.id)}
                  aria-label={`Delete ${subjectLabel} session (${durationLabel})`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted transition hover:bg-hover hover:text-danger-ink"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={confirmId !== null}
        title="Delete study session?"
        description="This permanently removes the session and updates your daily focused time and streak totals."
        confirmLabel="Delete Session"
        destructive
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmId(null)}
      />
    </section>
  );
}
