import { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Search,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader';
import { RevisionTaskCard } from '../components/revisions/RevisionTaskCard';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatCard } from '../components/ui/StatCard';
import { useToast } from '../context/toast-context';
import { useRevisions } from '../hooks/useRevisions';
import type { RevisionViewItem } from '../lib/revisions';
import { formatFullDate } from '../lib/time';
import type { RevisionTask } from '../types/database';

type RevisionFilter = 'all' | 'today' | 'overdue' | 'upcoming' | 'completed';

export function RevisionsPage() {
  const toast = useToast();
  const {
    buckets,
    loading,
    error,
    refresh,
    completeRevision,
    skipRevision,
    reopenRevision,
    rescheduleRevision,
  } = useRevisions();

  const [filter, setFilter] = useState<RevisionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesSearch = (item: RevisionViewItem): boolean => {
    if (!normalizedQuery) return true;
    return (
      item.chapterName.toLowerCase().includes(normalizedQuery) ||
      item.subjectName.toLowerCase().includes(normalizedQuery) ||
      item.subjectCode.toLowerCase().includes(normalizedQuery)
    );
  };

  const todayItems = buckets.today.filter(matchesSearch);
  const overdueItems = buckets.overdue.filter(matchesSearch);
  const upcomingGroups = buckets.upcoming
    .map((g) => ({ ...g, items: g.items.filter(matchesSearch) }))
    .filter((g) => g.items.length > 0);
  const completedItems = buckets.completed.filter(matchesSearch);

  const handleComplete = async (id: string) => {
    const err = await completeRevision(id);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.success('Revision completed.');
    }
  };

  const handleSkip = async (id: string) => {
    const err = await skipRevision(id);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.info('Revision skipped.');
    }
  };

  const handleReopen = async (id: string) => {
    const err = await reopenRevision(id);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.info('Revision moved back to pending.');
    }
  };

  const handleReschedule = async (task: RevisionTask, nextDate: string) => {
    const err = await rescheduleRevision(task, nextDate);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.success(`Rescheduled to ${formatFullDate(nextDate)}.`);
    }
  };

  const showToday = filter === 'all' || filter === 'today';
  const showOverdue = filter === 'all' || filter === 'overdue';
  const showUpcoming = filter === 'all' || filter === 'upcoming';
  const showCompleted = filter === 'all' || filter === 'completed';

  const visibleMatchCount =
    (showOverdue ? overdueItems.length : 0) +
    (showToday ? todayItems.length : 0) +
    (showUpcoming ? upcomingGroups.reduce((sum, g) => sum + g.items.length, 0) : 0) +
    (showCompleted ? completedItems.length : 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Smart Revision Planner"
        description="Spaced-repetition reviews scheduled automatically at Day 1, 3, 7, and 21 when chapters are completed."
        actions={
          <Link to="/syllabus" className="ui-btn-secondary w-full text-xs sm:w-auto">
            Go to Syllabus
          </Link>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={refresh} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Completed"
          value={String(buckets.stats.completedCount)}
          hint={`${buckets.stats.completionPercent}% of reviews`}
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Due Today"
          value={String(buckets.stats.todayCount)}
          hint="Scheduled today"
          accent="indigo"
          icon={<CalendarCheck2 className="h-4 w-4" />}
        />
        <StatCard
          label="Earlier / Overdue"
          value={String(buckets.stats.overdueCount)}
          hint={buckets.stats.overdueCount > 0 ? 'Complete or reschedule' : 'All caught up'}
          accent="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          label="Pending"
          value={String(buckets.stats.pendingCount)}
          hint={`${buckets.stats.totalCount} total tracked`}
          icon={<Clock className="h-4 w-4" />}
        />
      </div>

      {buckets.stats.totalCount > 0 ? (
        <div className="ui-card space-y-1.5 px-4 py-3.5 sm:px-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-secondary">Revision Completion Rate</span>
            <span className="font-semibold text-ink tabular-nums">
              {buckets.stats.completionPercent}%
            </span>
          </div>
          <ProgressBar
            percent={buckets.stats.completionPercent}
            label="Revision completion rate"
            color="var(--success-accent)"
          />
        </div>
      ) : null}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter revisions by status"
          className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-border-subtle bg-surface-subtle p-1 lg:w-auto"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'today', label: `Today (${buckets.stats.todayCount})` },
              { id: 'overdue', label: `Overdue (${buckets.stats.overdueCount})` },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: `Done (${buckets.stats.completedCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-9 flex-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition sm:flex-initial sm:px-3 ${
                filter === tab.id
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <search className="relative flex-1 lg:max-w-xs">
          <label htmlFor="revision-search" className="visually-hidden">
            Search revisions by subject or chapter
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="revision-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by chapter or paper..."
            className={`ui-input search-input-custom pl-9 ${searchQuery ? 'pr-10' : 'pr-3'}`}
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear revision search"
              onClick={() => setSearchQuery('')}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </search>
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading revisions">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface"
            />
          ))}
        </div>
      ) : buckets.stats.totalCount === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-5 w-5" />}
          title="No spaced revisions scheduled yet"
          description="Complete any chapter in your Syllabus to automatically schedule Day 1, 3, 7, and 21 reviews."
          action={
            <Link to="/syllabus" className="ui-btn-primary text-xs">
              Open CA Intermediate Syllabus
            </Link>
          }
        />
      ) : normalizedQuery && visibleMatchCount === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title={`No revisions match "${searchQuery.trim()}"`}
          description="Try a different chapter name, paper code, or reset your filter selection."
          action={
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilter('all');
              }}
              className="ui-btn-secondary text-xs"
            >
              Clear search &amp; filters
            </button>
          }
        />
      ) : (
        <div className="space-y-7">
          {showOverdue && (overdueItems.length > 0 || filter === 'overdue') ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-warning-ink">
                Needs Review ({overdueItems.length})
              </h2>
              {overdueItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No overdue revisions. Enjoy the breathing room!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {overdueItems.map((item) => (
                    <RevisionTaskCard
                      key={item.task.id}
                      item={item}
                      onComplete={handleComplete}
                      onSkip={handleSkip}
                      onReopen={handleReopen}
                      onReschedule={handleReschedule}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showToday ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Today&apos;s Revisions ({todayItems.length})
              </h2>
              {todayItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  Nothing scheduled for today.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {todayItems.map((item) => (
                    <RevisionTaskCard
                      key={item.task.id}
                      item={item}
                      onComplete={handleComplete}
                      onSkip={handleSkip}
                      onReopen={handleReopen}
                      onReschedule={handleReschedule}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showUpcoming ? (
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-ink">Upcoming Revisions</h2>
              {upcomingGroups.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No upcoming revisions scheduled.
                </p>
              ) : (
                <div className="space-y-5">
                  {upcomingGroups.map((group) => (
                    <div key={group.date} className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                        {formatFullDate(group.date)} ({group.items.length})
                      </h3>
                      <div className="space-y-2.5">
                        {group.items.map((item) => (
                          <RevisionTaskCard
                            key={item.task.id}
                            item={item}
                            onComplete={handleComplete}
                            onSkip={handleSkip}
                            onReopen={handleReopen}
                            onReschedule={handleReschedule}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showCompleted && (completedItems.length > 0 || filter === 'completed') ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-success-ink">
                Completed Revision History ({completedItems.length})
              </h2>
              {completedItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No completed revisions yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {completedItems.map((item) => (
                    <RevisionTaskCard
                      key={item.task.id}
                      item={item}
                      onComplete={handleComplete}
                      onSkip={handleSkip}
                      onReopen={handleReopen}
                      onReschedule={handleReschedule}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
