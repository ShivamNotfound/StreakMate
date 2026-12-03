import { formatClockMs } from '../../lib/time';
import { useTimerState, useTimerTick } from '../../context/timer-context';
import { ProgressRing } from '../ui/ProgressRing';

interface TimerDisplayProps {
  subjectName?: string | null;
  subjectColor?: string | null;
}

export function TimerDisplay({ subjectName, subjectColor }: TimerDisplayProps) {
  const { phase, status, setPhase } = useTimerState();
  const { remainingMs, progressPercent } = useTimerTick();

  const accentColor =
    phase === 'focus' ? subjectColor || 'var(--accent-primary)' : 'var(--success-accent)';
  const formatted = formatClockMs(remainingMs);
  const isActiveSession = status !== 'idle';

  const statusHeading =
    phase === 'focus'
      ? status === 'paused'
        ? 'Paused'
        : 'Deep Focus'
      : status === 'paused'
        ? 'Break Paused'
        : 'Break Time';

  return (
    <div className="flex w-full flex-col items-center">
      <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
        <div
          role="group"
          aria-label="Session phase"
          className="inline-flex rounded-xl border border-border-subtle bg-surface-subtle p-1"
        >
          <button
            type="button"
            disabled={isActiveSession}
            aria-pressed={phase === 'focus'}
            onClick={() => setPhase('focus')}
            className={`min-h-10 rounded-lg px-3.5 text-xs font-medium transition disabled:cursor-not-allowed sm:px-4 ${
              phase === 'focus'
                ? 'bg-accent-solid text-white'
                : 'text-ink-secondary hover:text-ink disabled:opacity-50'
            }`}
          >
            Focus Session
          </button>
          <button
            type="button"
            disabled={isActiveSession}
            aria-pressed={phase === 'break'}
            onClick={() => setPhase('break')}
            className={`min-h-10 rounded-lg px-3.5 text-xs font-medium transition disabled:cursor-not-allowed sm:px-4 ${
              phase === 'break'
                ? 'bg-success-solid text-white'
                : 'text-ink-secondary hover:text-ink disabled:opacity-50'
            }`}
          >
            Recovery Break
          </button>
        </div>

        {isActiveSession ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              status === 'running'
                ? 'border-accent/30 bg-accent-soft text-accent-ink'
                : 'border-warning-border bg-warning-soft text-warning-ink'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                status === 'running' ? 'animate-pulse bg-accent' : 'bg-amber-400'
              }`}
            />
            {status === 'running' ? 'Session active' : 'Paused'}
          </span>
        ) : null}
      </div>

      <ProgressRing
        percent={progressPercent}
        label={phase === 'focus' ? 'Focus session progress' : 'Break progress'}
        valueText={`${formatted} remaining`}
        accentColor={accentColor}
        sizePx={256}
        thicknessPx={10}
      >
        <span className="text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
          {statusHeading}
        </span>
        <span className="mt-1 text-4xl font-semibold tracking-tight text-ink tabular-nums sm:text-5xl">
          {formatted}
        </span>
        {subjectName && phase === 'focus' ? (
          <span className="mt-2.5 inline-flex max-w-[165px] items-center gap-1.5 rounded-full border border-border-subtle bg-surface-subtle px-2.5 py-0.5 text-xs text-ink-secondary sm:max-w-[190px]">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: subjectColor || 'var(--accent-primary)' }}
            />
            <span className="truncate">{subjectName}</span>
          </span>
        ) : (
          <span className="mt-2.5 text-xs text-ink-muted">
            {phase === 'focus' ? 'General Study' : 'Step back & recharge'}
          </span>
        )}
      </ProgressRing>
    </div>
  );
}
