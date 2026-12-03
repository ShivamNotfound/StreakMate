import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  HydratedGroup,
  HydratedSubject,
  RecentCompletedChapterItem,
} from '../../lib/syllabusProgress';
import { ProgressBar } from '../ui/ProgressBar';

interface SyllabusOverviewCardProps {
  overallPercent: number;
  overallCompleted: number;
  overallTotal: number;
  groups: HydratedGroup[];
  recentlyUpdatedSubjects: HydratedSubject[];
  recentlyCompletedChapters: RecentCompletedChapterItem[];
}

export function SyllabusOverviewCard({
  overallPercent,
  overallCompleted,
  overallTotal,
  groups,
  recentlyUpdatedSubjects,
  recentlyCompletedChapters,
}: SyllabusOverviewCardProps) {
  return (
    <section className="ui-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-accent-ink" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink">CA Intermediate Syllabus</h2>
        </div>
        <Link
          to="/syllabus"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-accent-ink transition hover:bg-hover"
        >
          Open
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {overallTotal === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-ink-secondary">
          Run <code className="text-ink">003_ca_inter_syllabus.sql</code> in Supabase to load the CA
          Intermediate papers.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink-secondary">Overall Completion</span>
              <span className="font-semibold text-ink tabular-nums">
                {overallPercent}% ({overallCompleted}/{overallTotal})
              </span>
            </div>
            <ProgressBar
              percent={overallPercent}
              label="Overall CA Intermediate completion"
              color="var(--accent-primary)"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {groups.map((grp) => (
              <div key={grp.id} className="ui-card-subtle min-w-0 space-y-1.5 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{grp.name}</span>
                  <span className="font-semibold text-ink tabular-nums">{grp.percent}%</span>
                </div>
                <ProgressBar
                  percent={grp.percent}
                  label={`${grp.name} completion`}
                  color={grp.groupNumber === 1 ? 'var(--accent-primary)' : 'var(--success-accent)'}
                  heightClass="h-1.5"
                />
                <p className="text-[11px] text-ink-muted tabular-nums">
                  {grp.completedCount}/{grp.totalCount} chapters
                </p>
              </div>
            ))}
          </div>

          {recentlyUpdatedSubjects.length > 0 ? (
            <div className="border-t border-border-subtle pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Recently Active Papers
              </h3>
              <ul className="mt-2 space-y-1">
                {recentlyUpdatedSubjects.map((subj) => (
                  <li key={subj.id}>
                    <Link
                      to={`/syllabus/${subj.id}`}
                      className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: subj.color }}
                        />
                        <span className="truncate text-ink">
                          {subj.code}: {subj.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold text-ink-secondary tabular-nums">
                        {subj.percent}%
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="border-t border-border-subtle pt-3 text-xs text-ink-muted">
              Start with a chapter in Syllabus and track your progress.
            </p>
          )}

          {recentlyCompletedChapters.length > 0 ? (
            <div className="border-t border-border-subtle pt-3">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                Recently Completed Chapters
              </h3>
              <ul className="mt-2 space-y-1">
                {recentlyCompletedChapters.map((item) => (
                  <li key={item.chapterId}>
                    <Link
                      to={`/syllabus/${item.subjectId}`}
                      className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition hover:bg-hover"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-success-ink"
                          aria-hidden="true"
                        />
                        <span className="truncate text-ink">{item.chapterName}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-ink-muted">{item.subjectCode}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
