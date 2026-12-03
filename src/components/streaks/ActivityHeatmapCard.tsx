import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CalendarDays, CheckCircle2, Flame, Sparkles } from 'lucide-react';
import {
  buildActivityHeatmapWeeks,
  formatDurationCompact,
  formatFullDate,
  formatHoursDecimal,
  formatMonthShort,
  type ActivitySummaryRow,
  type HeatmapDayCell,
  type HeatmapIntensity,
} from '../../lib/time';

interface ActivityHeatmapCardProps {
  activities: ActivitySummaryRow[];
  todayStr: string;
  currentStreak: number;
  longestStreak: number;
  totalProductiveDays: number;
  studiedToday: boolean;
  todaySeconds: number;
  totalSeconds: number;
  minSessionMinutes: number;
}

const CELL_STYLES: Record<HeatmapIntensity, CSSProperties> = {
  0: { backgroundColor: 'var(--heat-0)', borderColor: 'var(--heat-0-border)' },
  1: { backgroundColor: 'var(--heat-1)', borderColor: 'var(--heat-1-border)' },
  2: { backgroundColor: 'var(--heat-2)', borderColor: 'var(--heat-2-border)' },
  3: { backgroundColor: 'var(--heat-3)', borderColor: 'var(--heat-3-border)' },
  4: { backgroundColor: 'var(--heat-4)', borderColor: 'var(--heat-4-border)' },
};

const WEEKDAY_ROWS = [
  { idx: 0, label: '' },
  { idx: 1, label: 'Mon' },
  { idx: 2, label: '' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: '' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: '' },
] as const;

export function ActivityHeatmapCard({
  activities,
  todayStr,
  currentStreak,
  longestStreak,
  totalProductiveDays,
  studiedToday,
  todaySeconds,
  totalSeconds,
  minSessionMinutes,
}: ActivityHeatmapCardProps) {
  const [selectedCell, setSelectedCell] = useState<HeatmapDayCell | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const activityMap = useMemo(() => {
    const map = new Map<string, ActivitySummaryRow>();
    for (const row of activities) {
      map.set(row.activity_date, row);
    }
    return map;
  }, [activities]);

  const weeks = useMemo(
    () => buildActivityHeatmapWeeks(todayStr, activityMap, minSessionMinutes),
    [activityMap, minSessionMinutes, todayStr],
  );

  // Start scrolled to the latest weeks on compact mobile screens
  useEffect(() => {
    const el = scrollRef.current;
    if (el && el.scrollWidth > el.clientWidth) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [weeks.length]);

  const monthMarkers = useMemo(() => {
    const labels: Array<{ weekIndex: number; label: string }> = [];
    let lastMonthKey = '';
    weeks.forEach((week, weekIndex) => {
      const firstNonFuture = week.find((d) => !d.isFuture) ?? week[0];
      if (!firstNonFuture) return;
      const monthKey = firstNonFuture.date.slice(0, 7);
      if (monthKey !== lastMonthKey) {
        labels.push({ weekIndex, label: formatMonthShort(firstNonFuture.date) });
        lastMonthKey = monthKey;
      }
    });
    return labels;
  }, [weeks]);

  const activeDayDetail =
    selectedCell ?? weeks.flat().find((cell) => cell.isToday) ?? null;

  const encouragement = studiedToday
    ? currentStreak >= 7
      ? `${currentStreak}-day streak locked in today. Outstanding consistency!`
      : `Today qualifies. Your ${currentStreak}-day streak is active.`
    : currentStreak > 0
      ? `Complete a ${minSessionMinutes}m+ session today to extend your ${currentStreak}-day streak.`
      : `Finish one ${minSessionMinutes}m+ focus session today to start a new streak.`;

  return (
    <section className="ui-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-success-ink" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">12-Month Study Activity</h2>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-secondary">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-warning-ink" aria-hidden="true" />
            <span>{encouragement}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="ui-card-subtle inline-flex items-center gap-1.5 px-2.5 py-1 text-ink tabular-nums">
            <Flame className="h-3.5 w-3.5 text-warning-ink" aria-hidden="true" />
            Current: <strong>{currentStreak}d</strong>
          </span>
          <span className="ui-card-subtle px-2.5 py-1 text-ink-secondary tabular-nums">
            Longest: <strong className="text-ink">{longestStreak}d</strong>
          </span>
          <span className="ui-card-subtle px-2.5 py-1 text-ink-secondary tabular-nums">
            Active days: <strong className="text-ink">{totalProductiveDays}</strong>
          </span>
          <span className="ui-card-subtle px-2.5 py-1 text-ink-secondary tabular-nums">
            Total: <strong className="text-ink">{formatHoursDecimal(totalSeconds)}h</strong>
            <span className="hidden sm:inline"> • Today: {formatDurationCompact(todaySeconds)}</span>
          </span>
        </div>
      </div>

      {/* Heatmap Grid (horizontally scrollable on small screens, anchored at latest week) */}
      <div ref={scrollRef} className="mt-5 overflow-x-auto pb-2">
        <div className="inline-block min-w-full">
          <div className="mb-1.5 flex pl-8 text-[10px] text-ink-muted">
            {weeks.map((_week, weekIndex) => {
              const marker = monthMarkers.find((m) => m.weekIndex === weekIndex);
              return (
                <div key={weekIndex} className="mr-[3px] w-[14px] shrink-0">
                  {marker ? <span>{marker.label}</span> : null}
                </div>
              );
            })}
          </div>

          <div className="flex">
            <div className="mr-2 flex flex-col gap-[3px] text-[10px] text-ink-muted">
              {WEEKDAY_ROWS.map((row) => (
                <div key={row.idx} className="flex h-[13px] w-6 items-center justify-end pr-1">
                  {row.label}
                </div>
              ))}
            </div>

            <div className="flex gap-[3px]" role="group" aria-label="12-month study activity heatmap">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[3px]">
                  {week.map((cell) => {
                    if (cell.isFuture) {
                      return (
                        <div
                          key={cell.date}
                          className="h-[13px] w-[13px] rounded-[3px] opacity-0"
                          aria-hidden="true"
                        />
                      );
                    }
                    const isSelected = activeDayDetail?.date === cell.date;
                    return (
                      <button
                        key={cell.date}
                        type="button"
                        aria-pressed={isSelected}
                        onMouseEnter={() => setSelectedCell(cell)}
                        onFocus={() => setSelectedCell(cell)}
                        onClick={() => setSelectedCell(cell)}
                        style={CELL_STYLES[cell.intensity]}
                        aria-label={`${formatFullDate(cell.date)}: ${formatDurationCompact(
                          cell.focusedSeconds,
                        )}, ${cell.sessionsCount} sessions${
                          cell.isQualifying ? ', qualifying streak day' : ''
                        }`}
                        className={`h-[13px] w-[13px] rounded-[3px] border transition ${
                          isSelected ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Day Inspector + Intensity Legend */}
      <div className="mt-3 flex flex-col gap-2 border-t border-border-subtle pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        {activeDayDetail ? (
          <div className="flex flex-wrap items-center gap-2 text-ink-secondary">
            <span className="font-medium text-ink">
              {formatFullDate(activeDayDetail.date)}
              {activeDayDetail.isToday ? ' (Today)' : ''}
            </span>
            <span className="text-ink-muted">•</span>
            <span className="tabular-nums">
              {activeDayDetail.focusedSeconds > 0
                ? `${formatHoursDecimal(activeDayDetail.focusedSeconds)}h (${formatDurationCompact(
                    activeDayDetail.focusedSeconds,
                  )})`
                : '0m focused'}
            </span>
            <span className="text-ink-muted">•</span>
            <span className="tabular-nums">
              {activeDayDetail.sessionsCount}{' '}
              {activeDayDetail.sessionsCount === 1 ? 'session' : 'sessions'}
            </span>
            {activeDayDetail.isQualifying ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success-ink">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Qualifying streak day
              </span>
            ) : (
              <span className="text-[11px] text-ink-muted">
                Needs ≥ {minSessionMinutes}m session to qualify
              </span>
            )}
          </div>
        ) : (
          <span className="text-ink-muted">Tap or select any day to inspect details.</span>
        )}

        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <span
              key={level}
              aria-hidden="true"
              style={CELL_STYLES[level]}
              title={
                level === 0
                  ? 'No activity'
                  : level === 1
                    ? '< 1 hour'
                    : level === 2
                      ? '1–2 hours'
                      : level === 3
                        ? '2–4 hours'
                        : '> 4 hours'
              }
              className="h-3 w-3 rounded-[3px] border"
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
