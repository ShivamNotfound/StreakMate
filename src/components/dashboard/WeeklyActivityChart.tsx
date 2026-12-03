import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeeklyBarPoint } from '../../hooks/useDashboardData';
import { formatDurationCompact, formatReadableDate } from '../../lib/time';

interface WeeklyActivityChartProps {
  data: WeeklyBarPoint[];
}

export function WeeklyActivityChart({ data }: WeeklyActivityChartProps) {
  const totalWeekMinutes = data.reduce((sum, item) => sum + item.minutes, 0);
  const summaryText = data
    .map((point) => `${point.label}: ${formatDurationCompact(point.minutes * 60)}`)
    .join(', ');

  return (
    <section className="ui-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Weekly Study Activity</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Focused minutes over the last 7 days
          </p>
        </div>
        <div className="ui-card-subtle px-2.5 py-1 text-xs font-medium text-ink-secondary tabular-nums">
          7d total: {formatDurationCompact(totalWeekMinutes * 60)}
        </div>
      </div>

      <figure className="mt-5">
        <div className="h-56 w-full min-w-0 sm:h-60" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <CartesianGrid
                stroke="var(--grid-stroke)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--chart-tick)', fontSize: 12 }}
              />
              <YAxis
                width={44}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
                tick={{ fill: 'var(--chart-tick)', fontSize: 11 }}
                tickFormatter={(val: number) => `${val}m`}
              />
              <Tooltip
                cursor={{ fill: 'var(--bg-hover)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0]?.payload as WeeklyBarPoint | undefined;
                  if (!point) return null;
                  return (
                    <div className="rounded-xl border border-border-strong bg-surface-elevated px-3 py-2 text-xs shadow-[var(--shadow-elevated)]">
                      <p className="font-medium text-ink">
                        {point.label}, {formatReadableDate(point.date)}
                        {point.isToday ? ' (Today)' : ''}
                      </p>
                      <p className="mt-1 font-semibold text-accent-ink tabular-nums">
                        {formatDurationCompact(point.minutes * 60)} focused
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="minutes" radius={[7, 7, 2, 2]} maxBarSize={40}>
                {data.map((entry) => (
                  <Cell
                    key={entry.date}
                    fill={entry.isToday ? 'var(--accent-primary)' : 'var(--chart-muted-bar)'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <figcaption className="visually-hidden">
          Last 7 days total: {formatDurationCompact(totalWeekMinutes * 60)}. Daily breakdown:{' '}
          {summaryText}.
        </figcaption>
      </figure>
    </section>
  );
}
