import { addDaysToDateString, diffDaysBetweenDateStrings } from './time.ts';
import type { RevisionTask } from '../types/database';

export const REVISION_INTERVALS: readonly { revisionNumber: 1 | 2 | 3 | 4; intervalDays: 1 | 3 | 7 | 21 }[] = [
  { revisionNumber: 1, intervalDays: 1 },
  { revisionNumber: 2, intervalDays: 3 },
  { revisionNumber: 3, intervalDays: 7 },
  { revisionNumber: 4, intervalDays: 21 },
];

export interface RevisionViewItem {
  task: RevisionTask;
  chapterName: string;
  subjectCode: string;
  subjectName: string;
  subjectColor: string;
  cycleNumber: number;
  daysOverdue: number;
}

export interface UpcomingRevisionGroup {
  date: string;
  items: RevisionViewItem[];
}

export interface RevisionDashboardBuckets {
  today: RevisionViewItem[];
  overdue: RevisionViewItem[];
  upcoming: UpcomingRevisionGroup[];
  completed: RevisionViewItem[];
  skipped: RevisionViewItem[];
  stats: {
    totalCount: number;
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
    todayCount: number;
    completionPercent: number;
  };
}

/**
 * Generates the 4 spaced-repetition due dates (+1, +3, +7, +21 days) from a local calendar date.
 */
export function buildRevisionDueDates(completedLocalDate: string): Array<{
  revisionNumber: 1 | 2 | 3 | 4;
  intervalDays: 1 | 3 | 7 | 21;
  dueDate: string;
}> {
  return REVISION_INTERVALS.map(({ revisionNumber, intervalDays }) => ({
    revisionNumber,
    intervalDays,
    dueDate: addDaysToDateString(completedLocalDate, intervalDays),
  }));
}

export function categorizeRevisionTasks(
  tasks: RevisionTask[],
  todayLocalDate: string,
  customNamesByChapterId: Map<string, string> = new Map(),
): RevisionDashboardBuckets {
  const today: RevisionViewItem[] = [];
  const overdue: RevisionViewItem[] = [];
  const upcomingMap = new Map<string, RevisionViewItem[]>();
  const completed: RevisionViewItem[] = [];
  const skipped: RevisionViewItem[] = [];

  for (const task of tasks) {
    const customOverride = task.chapter_id ? customNamesByChapterId.get(task.chapter_id) : undefined;
    const chapterName =
      customOverride ??
      task.syllabus_chapters?.name ??
      task.user_custom_chapters?.name ??
      'Chapter Review';

    const subjectCode = task.syllabus_subjects?.code ?? 'Paper';
    const subjectName = task.syllabus_subjects?.name ?? 'CA Intermediate';
    const subjectColor = task.syllabus_subjects?.color ?? '#6366f1';
    const cycleNumber = task.revision_cycles?.cycle_number ?? 1;

    const daysOverdue =
      task.status === 'pending' && task.due_date < todayLocalDate
        ? Math.max(1, diffDaysBetweenDateStrings(task.due_date, todayLocalDate))
        : 0;

    const item: RevisionViewItem = {
      task,
      chapterName,
      subjectCode,
      subjectName,
      subjectColor,
      cycleNumber,
      daysOverdue,
    };

    if (task.status === 'completed') {
      completed.push(item);
    } else if (task.status === 'skipped') {
      skipped.push(item);
    } else if (task.due_date < todayLocalDate) {
      overdue.push(item);
    } else if (task.due_date === todayLocalDate) {
      today.push(item);
    } else {
      const arr = upcomingMap.get(task.due_date);
      if (arr) arr.push(item);
      else upcomingMap.set(task.due_date, [item]);
    }
  }

  overdue.sort((a, b) => a.task.due_date.localeCompare(b.task.due_date));
  completed.sort((a, b) =>
    (b.task.completed_at ?? b.task.updated_at).localeCompare(
      a.task.completed_at ?? a.task.updated_at,
    ),
  );
  skipped.sort((a, b) => b.task.updated_at.localeCompare(a.task.updated_at));

  const upcoming: UpcomingRevisionGroup[] = Array.from(upcomingMap.entries())
    .sort(([dA], [dB]) => dA.localeCompare(dB))
    .map(([date, items]) => ({ date, items }));

  const activeTotal = tasks.filter((t) => t.status !== 'skipped').length;
  const completedCount = completed.length;
  const pendingCount = today.length + overdue.length + upcoming.reduce((s, g) => s + g.items.length, 0);
  const completionPercent =
    activeTotal > 0 ? Math.round((completedCount / activeTotal) * 100) : 0;

  return {
    today,
    overdue,
    upcoming,
    completed,
    skipped,
    stats: {
      totalCount: tasks.length,
      completedCount,
      pendingCount,
      overdueCount: overdue.length,
      todayCount: today.length,
      completionPercent,
    },
  };
}
