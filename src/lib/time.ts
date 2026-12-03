import type { DailyActivity } from '../types/database';

/**
 * Timezone-safe date, duration, activity heatmap, and streak utilities.
 * All calendar-date arithmetic operates on YYYY-MM-DD strings via UTC calendar math
 * so Daylight Saving Time or browser local timezone shifts never corrupt dates or streaks.
 */

export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns YYYY-MM-DD for a given Date/timestamp in the specified IANA timezone.
 */
export function getLocalDateString(date: Date | number | string, timeZone = 'UTC'): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const d = typeof date === 'string' || typeof date === 'number' ? new Date(date) : date;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Shifts a YYYY-MM-DD calendar string by `deltaDays` without local timezone interference.
 */
export function addDaysToDateString(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + deltaDays);
  const dt = new Date(utc);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function diffDaysBetweenDateStrings(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getShortWeekdayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function getDayOfWeekIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun ... 6 = Sat
}

export function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatMonthShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatTimeOfDay(isoTimestamp: string, timeZone = 'UTC'): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: safeTz,
  }).format(new Date(isoTimestamp));
}

export function formatClockMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return `${seconds}s`;
}

export function formatHoursDecimal(totalSeconds: number): string {
  const hours = Math.max(0, totalSeconds) / 3600;
  return hours >= 10 ? hours.toFixed(1) : hours.toFixed(2).replace(/\.00$/, '');
}

export function isQualifyingActivityDay(
  activity: Pick<DailyActivity, 'max_session_seconds' | 'meaningful_sessions_count'>,
  minimumSessionMinutes = 15,
): boolean {
  const thresholdSeconds = Math.max(1, minimumSessionMinutes) * 60;
  if (typeof activity.max_session_seconds === 'number' && activity.max_session_seconds > 0) {
    return activity.max_session_seconds >= thresholdSeconds;
  }
  return activity.meaningful_sessions_count > 0;
}

/**
 * Computes current streak, longest streak, and total productive days
 * from a set of qualifying YYYY-MM-DD dates.
 */
export function computeStreaks(
  productiveDates: Iterable<string>,
  todayLocalDate: string,
): {
  currentStreak: number;
  longestStreak: number;
  totalProductiveDays: number;
  studiedToday: boolean;
} {
  const uniqueDates = Array.from(new Set(productiveDates)).sort();
  if (uniqueDates.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      totalProductiveDays: 0,
      studiedToday: false,
    };
  }

  const dateSet = new Set(uniqueDates);
  const studiedToday = dateSet.has(todayLocalDate);
  const yesterdayLocalDate = addDaysToDateString(todayLocalDate, -1);

  let currentStreak = 0;
  let cursor = studiedToday
    ? todayLocalDate
    : dateSet.has(yesterdayLocalDate)
      ? yesterdayLocalDate
      : null;

  while (cursor && dateSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToDateString(cursor, -1);
  }

  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;

  for (const dateStr of uniqueDates) {
    if (prev && diffDaysBetweenDateStrings(prev, dateStr) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) {
      longestStreak = run;
    }
    prev = dateStr;
  }

  return {
    currentStreak,
    longestStreak,
    totalProductiveDays: uniqueDates.length,
    studiedToday,
  };
}

export type HeatmapIntensity = 0 | 1 | 2 | 3 | 4;

export interface HeatmapDayCell {
  date: string;
  focusedSeconds: number;
  sessionsCount: number;
  isQualifying: boolean;
  intensity: HeatmapIntensity;
  isFuture: boolean;
  isToday: boolean;
}

export function getHeatmapIntensity(focusedSeconds: number): HeatmapIntensity {
  if (focusedSeconds <= 0) return 0;
  if (focusedSeconds < 3600) return 1; // < 1 hour
  if (focusedSeconds < 7200) return 2; // 1–2 hours
  if (focusedSeconds < 14400) return 3; // 2–4 hours
  return 4; // > 4 hours
}

/**
 * Builds a 53-week (Sunday–Saturday) GitHub-style calendar grid covering the last 12 months
 * ending in the week containing `todayLocalDate`.
 */
export type ActivitySummaryRow = Pick<
  DailyActivity,
  | 'activity_date'
  | 'focused_seconds'
  | 'sessions_count'
  | 'max_session_seconds'
  | 'meaningful_sessions_count'
>;

export function buildActivityHeatmapWeeks(
  todayLocalDate: string,
  activityMap: Map<string, ActivitySummaryRow>,
  minimumSessionMinutes = 15,
): HeatmapDayCell[][] {
  const approxStart = addDaysToDateString(todayLocalDate, -364);
  const startDow = getDayOfWeekIndex(approxStart);
  const gridStart = addDaysToDateString(approxStart, -startDow);

  const endDow = getDayOfWeekIndex(todayLocalDate);
  const gridEnd = addDaysToDateString(todayLocalDate, 6 - endDow);

  const totalDays = diffDaysBetweenDateStrings(gridStart, gridEnd) + 1;
  const weeks: HeatmapDayCell[][] = [];
  let currentWeek: HeatmapDayCell[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dateStr = addDaysToDateString(gridStart, i);
    const activity = activityMap.get(dateStr);
    const focusedSeconds = activity?.focused_seconds ?? 0;
    const sessionsCount = activity?.sessions_count ?? 0;
    const isQualifying = activity
      ? isQualifyingActivityDay(activity, minimumSessionMinutes)
      : false;

    currentWeek.push({
      date: dateStr,
      focusedSeconds,
      sessionsCount,
      isQualifying,
      intensity: getHeatmapIntensity(focusedSeconds),
      isFuture: dateStr > todayLocalDate,
      isToday: dateStr === todayLocalDate,
    });

    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  if (currentWeek.length > 0) {
    weeks.push(currentWeek);
  }

  return weeks;
}

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
];
