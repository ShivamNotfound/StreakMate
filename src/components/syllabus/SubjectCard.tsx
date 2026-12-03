import { ArrowRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HydratedSubject } from '../../lib/syllabusProgress';
import { ProgressBar } from '../ui/ProgressBar';

interface SubjectCardProps {
  subject: HydratedSubject;
}

export function SubjectCard({ subject }: SubjectCardProps) {
  return (
    <Link
      to={`/syllabus/${subject.id}`}
      className="ui-card group flex flex-col justify-between p-4 transition hover:border-border-strong sm:p-5"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: subject.color }}
            />
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {subject.code}
            </span>
          </div>
          <span className="ui-card-subtle px-2 py-0.5 text-xs font-semibold text-ink tabular-nums">
            {subject.percent}%
          </span>
        </div>

        <h3 className="mt-2.5 text-base font-semibold leading-snug text-ink transition-colors group-hover:text-accent-ink">
          {subject.name}
        </h3>

        {subject.sections.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {subject.sections.map((sec) => (
              <span
                key={sec.id}
                className="rounded-md border border-border-subtle bg-surface-subtle px-2 py-0.5 text-[11px] text-ink-secondary"
              >
                {sec.code}: {sec.name} ({sec.percent}%)
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-5 space-y-2.5">
        <ProgressBar
          percent={subject.percent}
          label={`${subject.name} completion`}
          color={subject.color}
        />

        <div className="flex items-center justify-between text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <BookOpen className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            {subject.completedCount} / {subject.totalCount} chapters
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-accent-ink transition-transform group-hover:translate-x-0.5">
            Open
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}
