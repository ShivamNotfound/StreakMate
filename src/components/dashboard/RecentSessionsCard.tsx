import { ArrowRight, Clock, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { useTodayDate } from '../../hooks/useTodayDate';
import {
  formatDurationCompact,
  formatReadableDate,
  formatTimeOfDay,
} from '../../lib/time';
import type { StudySession } from '../../types/database';
import { EmptyState } from '../ui/EmptyState';

interface RecentSessionsCardProps {
  sessions: StudySession[];
}

export function RecentSessionsCard({ sessions }: RecentSessionsCardProps) {
  const { profile } = useAuth();
  const tz = profile?.timezone ?? 'UTC';
  const todayStr = useTodayDate(tz);

  return (
    <section className="ui-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Recent Study Sessions</h2>
        <Link
          to="/focus"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent-ink transition hover:bg-hover"
        >
          Open timer
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {sessions.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title="Your study journey starts here"
            description="Start your first focus session to log study time and build your daily streak."
            action={
              <Link to="/focus" className="ui-btn-primary text-xs">
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                Start Focus Session
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border-subtle">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor:
                        s.syllabus_subjects?.color ?? s.subjects?.color ?? '#6366f1',
                    }}
                  />
                  <span className="truncate text-sm font-medium text-ink">
                    {s.syllabus_subjects
                      ? `${s.syllabus_subjects.code}: ${s.syllabus_subjects.name}`
                      : (s.subjects?.name ?? 'General Study')}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {s.local_date === todayStr ? 'Today' : formatReadableDate(s.local_date)} •{' '}
                  {formatTimeOfDay(s.started_at, tz)}
                </p>
              </div>
              <span className="ui-card-subtle shrink-0 px-2.5 py-1 text-xs font-semibold text-ink tabular-nums">
                {formatDurationCompact(s.duration_seconds)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
