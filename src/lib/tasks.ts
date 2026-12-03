import { diffDaysBetweenDateStrings } from './time.ts';
import type { DailyTask } from '../types/database';

export interface DailyTaskBuckets {
  today: DailyTask[];
  overdue: DailyTask[];
  upcoming: DailyTask[];
  completed: DailyTask[];
  stats: {
    totalCount: number;
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
    todayTotalCount: number;
    todayCompletedCount: number;
    todayCompletionPercent: number;
  };
}

const PRIORITY_RANK: Record<DailyTask['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function sortByDueAndPriority(a: DailyTask, b: DailyTask): number {
  const dateCmp = a.due_date.localeCompare(b.due_date);
  if (dateCmp !== 0) return dateCmp;
  const prioCmp = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  if (prioCmp !== 0) return prioCmp;
  return b.created_at.localeCompare(a.created_at);
}

export function categorizeDailyTasks(
  tasks: DailyTask[],
  todayLocalDate: string,
): DailyTaskBuckets {
  const today: DailyTask[] = [];
  const overdue: DailyTask[] = [];
  const upcoming: DailyTask[] = [];
  const completed: DailyTask[] = [];

  let todayTotalCount = 0;
  let todayCompletedCount = 0;

  for (const task of tasks) {
    if (task.due_date === todayLocalDate) {
      todayTotalCount += 1;
      if (task.status === 'completed') todayCompletedCount += 1;
    }

    if (task.status === 'completed') {
      completed.push(task);
    } else if (task.due_date < todayLocalDate) {
      overdue.push(task);
    } else if (task.due_date === todayLocalDate) {
      today.push(task);
    } else {
      upcoming.push(task);
    }
  }

  today.sort(sortByDueAndPriority);
  overdue.sort(sortByDueAndPriority);
  upcoming.sort(sortByDueAndPriority);
  completed.sort((a, b) =>
    (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at),
  );

  const todayCompletionPercent =
    todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  return {
    today,
    overdue,
    upcoming,
    completed,
    stats: {
      totalCount: tasks.length,
      completedCount: completed.length,
      pendingCount: today.length + overdue.length + upcoming.length,
      overdueCount: overdue.length,
      todayTotalCount,
      todayCompletedCount,
      todayCompletionPercent,
    },
  };
}

export function getTaskOverdueDays(dueDate: string, todayLocalDate: string): number {
  if (dueDate >= todayLocalDate) return 0;
  return Math.max(1, diffDaysBetweenDateStrings(dueDate, todayLocalDate));
}
