import { Suspense, lazy } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Clock,
  Flame,
  Hourglass,
  Play,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { RecentSessionsCard } from '../components/dashboard/RecentSessionsCard';
import { SyllabusOverviewCard } from '../components/dashboard/SyllabusOverviewCard';
import { UpcomingOverviewCard } from '../components/dashboard/UpcomingOverviewCard';
import { PageHeader } from '../components/layout/PageHeader';
import { ActivityHeatmapCard } from '../components/streaks/ActivityHeatmapCard';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatCard } from '../components/ui/StatCard';
import { useAuth } from '../context/auth-context';
import { useDashboardData } from '../hooks/useDashboardData';
import { formatDurationCompact, formatHoursDecimal } from '../lib/time';

const WeeklyActivityChart = lazy(() =>
  import('../components/dashboard/WeeklyActivityChart').then((m) => ({
    default: m.WeeklyActivityChart,
  })),
);

export function DashboardPage() {
  const { profile } = useAuth();
  const { data, loading, error, refresh } = useDashboardData();

  const dailyGoalMinutes = profile?.daily_goal_minutes ?? 120;
  const dailyGoalSeconds = dailyGoalMinutes * 60;
  const minSessionMinutes = profile?.minimum_study_session_minutes ?? 15;
  const todayPercent = data
    ? Math.min(100, Math.round((data.todaySeconds / Math.max(1, dailyGoalSeconds)) * 100))
    : 0;

  const group1 = data?.syllabusGroups.find((g) => g.groupNumber === 1);
  const group2 = data?.syllabusGroups.find((g) => g.groupNumber === 2);

  const studyNextSubject = data
    ? (data.recentlyUpdatedSubjects.find((s) => s.percent < 100) ??
      data.syllabusGroups.flatMap((g) => g.subjects).find((s) => s.percent < 100) ??
      null)
    : null;

  const pendingTodayTasks = data ? data.tasksTotalToday - data.tasksCompletedToday : 0;
  const totalDueRevisions = data ? data.revisionsDueTodayCount + data.revisionsOverdueCount : 0;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title={`Welcome back, ${profile?.username ?? 'Scholar'}`}
        description="Today's study output, due revisions, pending targets, and CA Intermediate progress."
        actions={
          <Link to="/focus" className="ui-btn-primary w-full text-sm sm:w-auto">
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            {data && data.todaySeconds > 0 ? 'Continue Focusing' : 'Start Focus'}
          </Link>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={refresh} /> : null}

      {loading && !data ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
          <div className="h-32 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface" />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface"
              />
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="h-64 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface lg:col-span-5" />
            <div className="h-64 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface lg:col-span-7" />
          </div>
        </div>
      ) : data ? (
        <>
          {/* Today's Focus Hero & "What to study next" */}
          <section
            aria-label="Today's study overview"
            className="ui-card p-4 sm:p-5"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      Today&apos;s Focus Target
                    </span>
                    <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-ink tabular-nums">
                      {todayPercent}%
                    </span>
                  </div>
                  <span className="text-xs font-medium text-ink-secondary tabular-nums">
                    {formatDurationCompact(data.todaySeconds)} /{' '}
                    {formatDurationCompact(dailyGoalSeconds)}
                  </span>
                </div>

                <ProgressBar
                  percent={todayPercent}
                  label="Today's daily focus goal"
                  color="var(--accent-primary)"
                  heightClass="h-2"
                />

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-xs text-ink-secondary">
                  <Link
                    to="/revisions"
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 -ml-1.5 transition hover:bg-hover hover:text-ink"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-accent-ink" aria-hidden="true" />
                    <span>
                      <strong className="text-ink tabular-nums">{totalDueRevisions}</strong>{' '}
                      {totalDueRevisions === 1 ? 'revision' : 'revisions'} due
                    </span>
                  </Link>
                  <Link
                    to="/tasks"
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 transition hover:bg-hover hover:text-ink"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-success-ink" aria-hidden="true" />
                    <span>
                      <strong className="text-ink tabular-nums">{pendingTodayTasks}</strong> pending{' '}
                      {pendingTodayTasks === 1 ? 'task' : 'tasks'} today
                    </span>
                  </Link>
                  {studyNextSubject ? (
                    <Link
                      to={`/syllabus/${studyNextSubject.id}`}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 font-medium text-accent-ink transition hover:bg-hover hover:underline"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Study next: {studyNextSubject.code} ({studyNextSubject.percent}%)
                      <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </section>

          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="Today's Focus"
              value={formatDurationCompact(data.todaySeconds)}
              hint={`${todayPercent}% of ${dailyGoalMinutes}m goal`}
              accent="indigo"
              icon={<Clock className="h-4 w-4" />}
            />
            <StatCard
              label="Study Streak"
              value={`${data.currentStreak} ${data.currentStreak === 1 ? 'day' : 'days'}`}
              hint={
                data.studiedToday
                  ? `Active today • Best ${data.longestStreak}d`
                  : `Need ${minSessionMinutes}m+ • Best ${data.longestStreak}d`
              }
              accent="amber"
              icon={<Flame className="h-4 w-4" />}
            />
            <StatCard
              label="Total Hours"
              value={`${formatHoursDecimal(data.totalSeconds)}h`}
              hint={`${data.totalProductiveDays} ${
                data.totalProductiveDays === 1 ? 'day' : 'days'
              } • ${data.totalSessionsCount} sessions`}
              accent="emerald"
              icon={<Hourglass className="h-4 w-4" />}
            />
            <StatCard
              label="Syllabus"
              value={`${data.syllabusPercent}%`}
              hint={
                data.totalChapters > 0
                  ? `G1 ${group1?.percent ?? 0}% • G2 ${group2?.percent ?? 0}%`
                  : 'Run 003 migration'
              }
              icon={<BookOpen className="h-4 w-4" />}
            />
          </div>

          {/* Mobile-First Priority Grid: Tasks & Revisions surface first on mobile */}
          <div className="grid gap-5 lg:grid-cols-12">
            <div className="order-1 min-w-0 space-y-5 lg:order-2 lg:col-span-5">
              <UpcomingOverviewCard
                todayStr={data.todayStr}
                todayTasks={data.todayTasks}
                tasksCompletedToday={data.tasksCompletedToday}
                tasksTotalToday={data.tasksTotalToday}
                revisionsDueTodayCount={data.revisionsDueTodayCount}
                revisionsOverdueCount={data.revisionsOverdueCount}
                nextUpcomingRevision={data.nextUpcomingRevision}
                dueRevisionsPreview={data.dueRevisionsPreview}
                upcomingExams={data.upcomingExams}
              />
              <SyllabusOverviewCard
                overallPercent={data.syllabusPercent}
                overallCompleted={data.completedChapters}
                overallTotal={data.totalChapters}
                groups={data.syllabusGroups}
                recentlyUpdatedSubjects={data.recentlyUpdatedSubjects}
                recentlyCompletedChapters={data.recentlyCompletedChapters}
              />
            </div>

            <div className="order-2 min-w-0 space-y-5 lg:order-1 lg:col-span-7">
              <Suspense
                fallback={
                  <div className="ui-card h-[310px] animate-pulse p-5" />
                }
              >
                <WeeklyActivityChart data={data.weeklySeries} />
              </Suspense>
              <RecentSessionsCard sessions={data.recentSessions} />
            </div>
          </div>

          {/* 12-Month Consistency Heatmap */}
          <ActivityHeatmapCard
            activities={data.activities}
            todayStr={data.todayStr}
            currentStreak={data.currentStreak}
            longestStreak={data.longestStreak}
            totalProductiveDays={data.totalProductiveDays}
            studiedToday={data.studiedToday}
            todaySeconds={data.todaySeconds}
            totalSeconds={data.totalSeconds}
            minSessionMinutes={minSessionMinutes}
          />
        </>
      ) : null}
    </div>
  );
}
