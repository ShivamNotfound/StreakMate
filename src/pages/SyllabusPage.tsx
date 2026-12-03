import { useState } from 'react';
import { BookOpen, RotateCcw } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { SubjectCard } from '../components/syllabus/SubjectCard';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useToast } from '../context/toast-context';
import { useSyllabus } from '../hooks/useSyllabus';

type GroupFilter = 'all' | '1' | '2';

export function SyllabusPage() {
  const toast = useToast();
  const {
    summary,
    loading,
    error,
    includeCustomInProgress,
    refresh,
    restoreDefaultSyllabus,
    setIncludeCustomInProgress,
  } = useSyllabus();

  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [restoreMode, setRestoreMode] = useState<'structure' | 'all' | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const visibleGroups = summary.groups.filter(
    (g) => groupFilter === 'all' || String(g.groupNumber) === groupFilter,
  );

  const handleConfirmRestore = async () => {
    if (!restoreMode) return;
    setRestoring(true);
    setActionError(null);
    try {
      const err = await restoreDefaultSyllabus({ resetProgress: restoreMode === 'all' });
      if (err) {
        setActionError(err);
        toast.error(err);
      } else {
        toast.success(
          restoreMode === 'all'
            ? 'Default ICAI syllabus and progress reset.'
            : 'Default ICAI syllabus restored (progress preserved).',
        );
      }
      setRestoreMode(null);
    } finally {
      setRestoring(false);
    }
  };

  const handleToggleIncludeCustom = async (checked: boolean) => {
    setActionError(null);
    const err = await setIncludeCustomInProgress(checked);
    if (err) {
      setActionError(err);
      toast.error(err);
    } else {
      toast.info(
        checked
          ? 'Custom chapters included in completion percentages.'
          : 'Completion percentages track official ICAI chapters only.',
      );
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="CA Intermediate Syllabus"
        description={
          summary.version
            ? `${summary.version.course_name} • ${summary.version.version_name}`
            : 'ICAI New Scheme of Education and Training'
        }
        actions={
          <button
            type="button"
            onClick={() => setRestoreMode('structure')}
            className="ui-btn-secondary w-full text-xs sm:w-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore Default Structure
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onRetry={refresh} /> : null}
      {actionError ? (
        <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />
      ) : null}

      {loading && summary.subjects.length === 0 ? (
        <div className="space-y-5" aria-busy="true" aria-label="Loading syllabus">
          <div className="h-40 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface"
              />
            ))}
          </div>
        </div>
      ) : summary.subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="Start with a chapter and track your progress"
          description="Run supabase/migrations/003_ca_inter_syllabus.sql in Supabase SQL Editor to seed the official ICAI CA Intermediate syllabus."
        />
      ) : (
        <>
          {/* Overall Progress Summary Card */}
          <section className="ui-card p-4 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Overall CA Intermediate Completion
                </p>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-2xl font-semibold tracking-tight text-ink tabular-nums sm:text-3xl">
                    {summary.overallPercent}%
                  </span>
                  <span className="text-sm text-ink-secondary tabular-nums">
                    {summary.overallCompleted} of {summary.overallTotal} chapters completed
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:w-auto">
                {summary.groups.map((grp) => (
                  <div key={grp.id} className="ui-card-subtle min-w-0 px-3.5 py-2.5">
                    <p className="text-[11px] font-medium text-ink-muted">{grp.name}</p>
                    <p className="mt-0.5 text-base font-semibold text-ink tabular-nums">
                      {grp.percent}%{' '}
                      <span className="text-xs font-normal text-ink-secondary">
                        ({grp.completedCount}/{grp.totalCount})
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <ProgressBar
                percent={summary.overallPercent}
                label="Overall CA Intermediate completion"
                color="var(--accent-primary)"
                heightClass="h-2.5"
              />
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="group"
                aria-label="Filter syllabus by group"
                className="inline-flex max-w-full overflow-x-auto rounded-xl border border-border-subtle bg-surface-subtle p-1"
              >
                {(
                  [
                    { id: 'all', label: `All Papers (${summary.subjects.length})` },
                    { id: '1', label: 'Group I' },
                    { id: '2', label: 'Group II' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={groupFilter === tab.id}
                    onClick={() => setGroupFilter(tab.id)}
                    className={`min-h-10 shrink-0 rounded-lg px-3.5 text-xs font-medium transition ${
                      groupFilter === tab.id
                        ? 'bg-surface text-ink ring-1 ring-border-subtle'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <label
                htmlFor="include-custom-toggle"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-ink-secondary"
              >
                <input
                  id="include-custom-toggle"
                  type="checkbox"
                  checked={includeCustomInProgress}
                  onChange={(e) => void handleToggleIncludeCustom(e.target.checked)}
                  className="h-5 w-5 cursor-pointer rounded border-border-strong"
                />
                <span>Include custom chapters in completion %</span>
              </label>
            </div>
          </section>

          {/* Group Sections */}
          <div className="space-y-7">
            {visibleGroups.map((group) => (
              <section key={group.id} className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-ink sm:text-lg">{group.name}</h2>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      {group.completedCount} of {group.totalCount} chapters completed ({group.percent}%)
                    </p>
                  </div>
                  <div className="w-36 sm:w-44">
                    <ProgressBar
                      percent={group.percent}
                      label={`${group.name} completion`}
                      color={group.groupNumber === 1 ? 'var(--accent-primary)' : 'var(--success-accent)'}
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.subjects.map((subject) => (
                    <SubjectCard key={subject.id} subject={subject} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <ConfirmDialog
        open={restoreMode !== null}
        title="Restore default ICAI syllabus?"
        description="This removes your custom chapters, custom topics, chapter renames, custom order, and unhides hidden chapters. Your existing chapter completion statuses and notes will be preserved."
        confirmLabel="Restore Default Structure"
        busy={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setRestoreMode(null)}
      />
    </div>
  );
}
