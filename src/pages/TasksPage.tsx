import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Clock,
  ListTodo,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { TaskForm } from '../components/tasks/TaskForm';
import { TaskItemCard } from '../components/tasks/TaskItemCard';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ProgressBar } from '../components/ui/ProgressBar';
import { StatCard } from '../components/ui/StatCard';
import { useToast } from '../context/toast-context';
import { useSubjects } from '../hooks/useSubjects';
import { useSyllabus } from '../hooks/useSyllabus';
import { useTasks, type SaveTaskInput } from '../hooks/useTasks';
import type { DailyTask } from '../types/database';

type TaskStatusFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';

export function TasksPage() {
  const toast = useToast();
  const {
    buckets,
    loading,
    error,
    todayStr,
    refresh,
    createTask,
    updateTask,
    toggleTaskStatus,
    deleteTask,
  } = useTasks();

  const { summary } = useSyllabus({ includeTopics: false });
  const { subjects: customSubjects } = useSubjects();

  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTask, setEditingTask] = useState<DailyTask | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesFilters = (task: DailyTask): boolean => {
    if (subjectFilter) {
      if (subjectFilter.startsWith('syllabus:')) {
        if (task.syllabus_subject_id !== subjectFilter.slice('syllabus:'.length)) return false;
      } else if (subjectFilter.startsWith('custom:')) {
        if (task.subject_id !== subjectFilter.slice('custom:'.length)) return false;
      }
    }
    if (normalizedQuery) {
      const titleHit = task.title.toLowerCase().includes(normalizedQuery);
      const descHit = task.description?.toLowerCase().includes(normalizedQuery) ?? false;
      if (!titleHit && !descHit) return false;
    }
    return true;
  };

  const todayList = buckets.today.filter(matchesFilters);
  const overdueList = buckets.overdue.filter(matchesFilters);
  const upcomingList = buckets.upcoming.filter(matchesFilters);
  const completedList = buckets.completed.filter(matchesFilters);

  const handleSaveNew = async (input: SaveTaskInput): Promise<string | null> => {
    const err = await createTask(input);
    if (!err) {
      setShowCreateForm(false);
      toast.success('Study task added.');
    }
    return err;
  };

  const handleSaveEdit = async (input: SaveTaskInput): Promise<string | null> => {
    if (!editingTask) return null;
    const err = await updateTask(editingTask.id, input);
    if (!err) {
      setEditingTask(null);
      toast.success('Task updated.');
    }
    return err;
  };

  const handleToggle = async (task: DailyTask) => {
    const err = await toggleTaskStatus(task);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.success(
        task.status === 'completed' ? 'Task moved back to pending.' : 'Task completed.',
      );
    }
  };

  const handleDelete = async (taskId: string) => {
    const err = await deleteTask(taskId);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.info('Task deleted.');
    }
  };

  const allTodayComplete =
    buckets.stats.todayTotalCount > 0 &&
    buckets.stats.todayCompletedCount === buckets.stats.todayTotalCount;

  const showOverdue = statusFilter === 'all' || statusFilter === 'overdue';
  const showToday = statusFilter === 'all' || statusFilter === 'today';
  const showUpcoming = statusFilter === 'all' || statusFilter === 'upcoming';
  const showCompleted = statusFilter === 'all' || statusFilter === 'completed';

  const hasActiveFilter = Boolean(subjectFilter || normalizedQuery);
  const visibleMatchCount =
    (showOverdue ? overdueList.length : 0) +
    (showToday ? todayList.length : 0) +
    (showUpcoming ? upcomingList.length : 0) +
    (showCompleted ? completedList.length : 0);

  const clearFilters = () => {
    setSubjectFilter('');
    setSearchQuery('');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Daily Study Tasks"
        description="Plan daily targets by subject and chapter without tying them to timer streaks."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="ui-btn-primary w-full text-xs sm:w-auto"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Task
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={refresh} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Today's Progress"
          value={`${buckets.stats.todayCompletionPercent}%`}
          hint={`${buckets.stats.todayCompletedCount} of ${buckets.stats.todayTotalCount} due today`}
          accent="indigo"
          icon={<CheckSquare className="h-4 w-4" />}
        />
        <StatCard
          label="Pending"
          value={String(buckets.stats.pendingCount)}
          hint={`${buckets.stats.totalCount} total tasks`}
          icon={<ListTodo className="h-4 w-4" />}
        />
        <StatCard
          label="Earlier / Overdue"
          value={String(buckets.stats.overdueCount)}
          hint={buckets.stats.overdueCount > 0 ? 'Needs attention' : 'On schedule'}
          accent="amber"
          icon={<AlertCircle className="h-4 w-4" />}
        />
        <StatCard
          label="Completed"
          value={String(buckets.stats.completedCount)}
          hint="All completed targets"
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {buckets.stats.todayTotalCount > 0 ? (
        <div
          className={`ui-card space-y-2 px-4 py-3.5 transition sm:px-5 ${
            allTodayComplete ? 'border-success-border bg-success-soft/35' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-ink">
              {allTodayComplete ? (
                <>
                  <Sparkles className="h-4 w-4 text-success-ink" aria-hidden="true" />
                  All daily targets for today completed!
                </>
              ) : (
                'Today’s Task Completion'
              )}
            </span>
            <span className="font-semibold text-ink tabular-nums">
              {buckets.stats.todayCompletedCount}/{buckets.stats.todayTotalCount} (
              {buckets.stats.todayCompletionPercent}%)
            </span>
          </div>
          <ProgressBar
            percent={buckets.stats.todayCompletionPercent}
            label="Daily task completion"
            color="var(--success-accent)"
          />
        </div>
      ) : null}

      {showCreateForm ? (
        <TaskForm
          defaultDueDate={todayStr}
          syllabusSubjects={summary.subjects}
          customSubjects={customSubjects}
          onSubmit={handleSaveNew}
          onCancel={() => setShowCreateForm(false)}
        />
      ) : null}

      {editingTask ? (
        <TaskForm
          key={editingTask.id}
          initialTask={editingTask}
          defaultDueDate={todayStr}
          syllabusSubjects={summary.subjects}
          customSubjects={customSubjects}
          onSubmit={handleSaveEdit}
          onCancel={() => setEditingTask(null)}
        />
      ) : null}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter tasks by status"
          className="inline-flex w-full flex-wrap gap-1 rounded-xl border border-border-subtle bg-surface-subtle p-1 lg:w-auto"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'today', label: `Today (${buckets.today.length})` },
              { id: 'overdue', label: `Overdue (${buckets.overdue.length})` },
              { id: 'upcoming', label: `Upcoming (${buckets.upcoming.length})` },
              { id: 'completed', label: `Done (${buckets.completed.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={statusFilter === tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-9 flex-1 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap transition sm:flex-initial sm:px-3 ${
                statusFilter === tab.id
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <label htmlFor="task-filter-subject" className="visually-hidden">
            Filter tasks by subject
          </label>
          <select
            id="task-filter-subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="ui-input sm:w-56"
          >
            <option value="">All subjects</option>
            {summary.subjects.map((paper) => (
              <option key={paper.id} value={`syllabus:${paper.id}`}>
                {paper.code}: {paper.name}
              </option>
            ))}
            {customSubjects.map((sub) => (
              <option key={sub.id} value={`custom:${sub.id}`}>
                {sub.name}
              </option>
            ))}
          </select>

          <search className="relative flex-1 sm:min-w-[200px]">
            <label htmlFor="task-search" className="visually-hidden">
              Search tasks
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="task-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className={`ui-input search-input-custom pl-9 ${searchQuery ? 'pr-10' : 'pr-3'}`}
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear task search"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-muted transition hover:bg-hover hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </search>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading tasks">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface"
            />
          ))}
        </div>
      ) : buckets.stats.totalCount === 0 && !showCreateForm ? (
        <EmptyState
          icon={<Clock className="h-5 w-5" />}
          title="Nothing planned yet"
          description="Add your first study target linked to a CA Intermediate paper or chapter."
          action={
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="ui-btn-primary text-xs"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add First Task
            </button>
          }
        />
      ) : hasActiveFilter && visibleMatchCount === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No tasks match your filters"
          description="Try clearing your search query, subject filter, or status filter."
          action={
            <button type="button" onClick={clearFilters} className="ui-btn-secondary text-xs">
              Clear filters
            </button>
          }
        />
      ) : (
        <div className="space-y-7">
          {showOverdue && (overdueList.length > 0 || statusFilter === 'overdue') ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-warning-ink">
                Needs Attention ({overdueList.length})
              </h2>
              {overdueList.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No overdue tasks.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {overdueList.map((task) => (
                    <TaskItemCard
                      key={task.id}
                      task={task}
                      todayStr={todayStr}
                      onToggleComplete={handleToggle}
                      onEdit={(t) => {
                        setShowCreateForm(false);
                        setEditingTask(t);
                      }}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showToday ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Today&apos;s Tasks ({todayList.length})
              </h2>
              {todayList.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No pending tasks due today.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {todayList.map((task) => (
                    <TaskItemCard
                      key={task.id}
                      task={task}
                      todayStr={todayStr}
                      onToggleComplete={handleToggle}
                      onEdit={(t) => {
                        setShowCreateForm(false);
                        setEditingTask(t);
                      }}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showUpcoming && (upcomingList.length > 0 || statusFilter === 'upcoming') ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-ink">
                Upcoming Tasks ({upcomingList.length})
              </h2>
              {upcomingList.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No upcoming tasks scheduled.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingList.map((task) => (
                    <TaskItemCard
                      key={task.id}
                      task={task}
                      todayStr={todayStr}
                      onToggleComplete={handleToggle}
                      onEdit={(t) => {
                        setShowCreateForm(false);
                        setEditingTask(t);
                      }}
                      onDelete={handleDelete}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {showCompleted && (completedList.length > 0 || statusFilter === 'completed') ? (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-success-ink">
                Completed Tasks ({completedList.length})
              </h2>
              {completedList.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border-strong px-4 py-6 text-center text-xs text-ink-muted">
                  No completed tasks yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {completedList.map((task) => (
                    <TaskItemCard
                      key={task.id}
                      task={task}
                      todayStr={todayStr}
                      onToggleComplete={handleToggle}
                      onEdit={(t) => {
                        setShowCreateForm(false);
                        setEditingTask(t);
                      }}
                      onDelete={handleDelete}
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
