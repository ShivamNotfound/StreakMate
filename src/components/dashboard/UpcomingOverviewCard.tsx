import { ArrowRight, CalendarClock, CheckSquare, GraduationCap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { diffDaysBetweenDateStrings, formatReadableDate } from '../../lib/time';
import type { ExamSummary, RevisionSummary, TaskSummary } from '../../types/database';
import { ProgressBar } from '../ui/ProgressBar';

interface UpcomingOverviewCardProps {
  todayStr: string;
  todayTasks: TaskSummary[];
  tasksCompletedToday: number;
  tasksTotalToday: number;
  revisionsDueTodayCount: number;
  revisionsOverdueCount: number;
  nextUpcomingRevision: RevisionSummary | null;
  dueRevisionsPreview: RevisionSummary[];
  upcomingExams: ExamSummary[];
}

export function UpcomingOverviewCard({
  todayStr,
  todayTasks,
  tasksCompletedToday,
  tasksTotalToday,
  revisionsDueTodayCount,
  revisionsOverdueCount,
  nextUpcomingRevision,
  dueRevisionsPreview,
  upcomingExams,
}: UpcomingOverviewCardProps) {
  const taskRate =
    tasksTotalToday > 0 ? Math.round((tasksCompletedToday / tasksTotalToday) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Daily Tasks Overview */}
      <section className="ui-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-success-ink" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Today&apos;s Tasks</h2>
            {tasksTotalToday > 0 ? (
              <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums ring-1 ring-border-subtle">
                {tasksCompletedToday}/{tasksTotalToday}
              </span>
            ) : null}
          </div>
          <Link
            to="/tasks"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent-ink transition hover:bg-hover"
          >
            All tasks
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {tasksTotalToday > 0 ? (
          <div className="mt-2.5">
            <ProgressBar
              percent={taskRate}
              label="Today's daily task completion"
              color="var(--success-accent)"
              heightClass="h-1.5"
            />
          </div>
        ) : null}

        {todayTasks.length === 0 ? (
          <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
            Nothing planned for today yet.{' '}
            <Link to="/tasks" className="font-medium text-accent-ink hover:underline">
              Add your first study target
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {todayTasks.map((task) => (
              <li key={task.id} className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`min-w-0 truncate ${
                    task.status === 'completed' ? 'text-ink-muted line-through' : 'text-ink'
                  }`}
                >
                  {task.title}
                </span>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                    task.status === 'completed'
                      ? 'bg-success-soft text-success-ink'
                      : 'bg-surface-subtle text-ink-secondary border border-border-subtle'
                  }`}
                >
                  {task.status === 'completed' ? 'Done' : task.priority}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Revision Overview */}
      <section className="ui-card p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-accent-ink" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Revisions Due</h2>
          </div>
          <Link
            to="/revisions"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent-ink transition hover:bg-hover"
          >
            Planner
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="ui-card-subtle min-w-0 px-3 py-2">
            <p className="text-[11px] font-medium text-ink-muted">Due Today</p>
            <p className="mt-0.5 text-base font-semibold text-ink tabular-nums">
              {revisionsDueTodayCount}
            </p>
          </div>
          <div className="ui-card-subtle min-w-0 px-3 py-2">
            <p className="text-[11px] font-medium text-ink-muted">Earlier / Overdue</p>
            <p
              className={`mt-0.5 text-base font-semibold tabular-nums ${
                revisionsOverdueCount > 0 ? 'text-warning-ink' : 'text-ink'
              }`}
            >
              {revisionsOverdueCount}
            </p>
          </div>
        </div>

        {dueRevisionsPreview.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {dueRevisionsPreview.map((rev) => {
              const name =
                rev.syllabus_chapters?.name ?? rev.user_custom_chapters?.name ?? 'Chapter review';
              const isOverdue = rev.due_date < todayStr;
              return (
                <li key={rev.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-ink">
                    {name}{' '}
                    <span className="text-ink-muted">(R{rev.revision_number})</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                      isOverdue
                        ? 'bg-warning-soft text-warning-ink'
                        : 'bg-accent-soft text-accent-ink'
                    }`}
                  >
                    {isOverdue ? formatReadableDate(rev.due_date) : 'Today'}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : nextUpcomingRevision ? (
          <div className="ui-card-subtle mt-3 px-3 py-2 text-xs text-ink-secondary">
            <span className="text-ink-muted">Next review: </span>
            <span className="font-medium text-ink">
              {nextUpcomingRevision.syllabus_chapters?.name ??
                nextUpcomingRevision.user_custom_chapters?.name ??
                'Chapter review'}
            </span>{' '}
            <span className="text-ink-muted">
              ({formatReadableDate(nextUpcomingRevision.due_date)})
            </span>
          </div>
        ) : (
          <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
            You&apos;re all caught up. Complete any chapter in Syllabus to auto-schedule Day 1, 3,
            7, and 21 reviews.
          </p>
        )}
      </section>

      {/* Upcoming Exams (shown only when exams exist) */}
      {upcomingExams.length > 0 ? (
        <section className="ui-card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-warning-ink" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Upcoming Exams</h2>
          </div>

          <ul className="mt-3 space-y-2">
            {upcomingExams.map((exam) => {
              const daysLeft = diffDaysBetweenDateStrings(todayStr, exam.exam_date);
              return (
                <li key={exam.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-ink">{exam.title}</span>
                  <span className="shrink-0 rounded-md bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning-ink tabular-nums">
                    {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
