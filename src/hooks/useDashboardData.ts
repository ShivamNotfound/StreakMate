import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/auth-context';
import { useTimerState } from '../context/timer-context';
import { supabase } from '../lib/supabase';
import {
  hydrateSyllabus,
  type HydratedGroup,
  type HydratedSubject,
  type LightChapterProgress,
  type LightCustomChapter,
  type RecentCompletedChapterItem,
} from '../lib/syllabusProgress';
import { loadStaticSyllabusTemplate } from '../lib/syllabusCache';
import {
  addDaysToDateString,
  computeStreaks,
  getShortWeekdayLabel,
  isQualifyingActivityDay,
  type ActivitySummaryRow,
} from '../lib/time';
import type {
  ExamSummary,
  RevisionSummary,
  StudySession,
  TaskSummary,
  UserCustomTopic,
  UserTopicProgress,
} from '../types/database';
import { useTodayDate } from './useTodayDate';

export interface WeeklyBarPoint {
  date: string;
  label: string;
  minutes: number;
  hours: number;
  isToday: boolean;
}

export interface DashboardMetrics {
  todayStr: string;
  todaySeconds: number;
  totalSeconds: number;
  totalSessionsCount: number;
  currentStreak: number;
  longestStreak: number;
  totalProductiveDays: number;
  studiedToday: boolean;
  activities: ActivitySummaryRow[];
  syllabusPercent: number;
  completedChapters: number;
  totalChapters: number;
  syllabusGroups: HydratedGroup[];
  recentlyUpdatedSubjects: HydratedSubject[];
  recentlyCompletedChapters: RecentCompletedChapterItem[];
  revisionsDueTodayCount: number;
  revisionsOverdueCount: number;
  nextUpcomingRevision: RevisionSummary | null;
  dueRevisionsPreview: RevisionSummary[];
  tasksCompletedToday: number;
  tasksTotalToday: number;
  todayTasks: TaskSummary[];
  weeklySeries: WeeklyBarPoint[];
  recentSessions: StudySession[];
  upcomingExams: ExamSummary[];
}

interface ActivitySummaryRpcRow {
  today_seconds: number;
  total_seconds: number;
  total_sessions_count: number;
  current_streak: number;
  longest_streak: number;
  total_productive_days: number;
  studied_today: boolean;
}

export function useDashboardData() {
  const { user, profile } = useAuth();
  const { sessionVersion } = useTimerState();
  const [data, setData] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const tz = profile?.timezone ?? 'UTC';
  const todayStr = useTodayDate(tz);
  const userId = user?.id ?? null;
  const isApproved = profile?.access_status === 'approved';
  const includeCustomInProgress = profile?.include_custom_in_progress ?? false;
  const minSessionMinutes = profile?.minimum_study_session_minutes ?? 15;

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !isApproved) return;

    let cancelled = false;
    const weekAgoStr = addDaysToDateString(todayStr, -6);
    const heatmapSinceStr = addDaysToDateString(todayStr, -372);

    void (async () => {
      const [
        summaryRpcRes,
        activityRes,
        recentSessionsRes,
        tasksRes,
        revisionsRes,
        examsRes,
        templateRes,
        chProgRes,
        topProgRes,
        customChRes,
        customTopRes,
      ] = await Promise.all([
        client.rpc('get_user_activity_summary', { p_today_date: todayStr }),
        client
          .from('daily_activity')
          .select(
            'activity_date, focused_seconds, sessions_count, max_session_seconds, meaningful_sessions_count',
          )
          .eq('user_id', userId)
          .gte('activity_date', heatmapSinceStr)
          .order('activity_date', { ascending: true }),
        client
          .from('study_sessions')
          .select(
            'id, user_id, subject_id, syllabus_subject_id, started_at, ended_at, duration_seconds, planned_seconds, mode, local_date, notes, created_at, subjects(id, name, color), syllabus_subjects(id, paper_number, code, name, color)',
          )
          .eq('user_id', userId)
          .order('started_at', { ascending: false })
          .limit(6),
        client
          .from('daily_tasks')
          .select('id, title, status, priority, due_date')
          .eq('user_id', userId)
          .eq('due_date', todayStr)
          .order('created_at', { ascending: false }),
        client
          .from('revision_tasks')
          .select(
            'id, revision_number, due_date, status, syllabus_chapters(name), user_custom_chapters(name), syllabus_subjects(code, name, color)',
          )
          .eq('user_id', userId)
          .eq('status', 'pending')
          .order('due_date', { ascending: true })
          .limit(30),
        client
          .from('exams')
          .select('id, title, exam_date, subjects(name, color)')
          .eq('user_id', userId)
          .gte('exam_date', todayStr)
          .order('exam_date', { ascending: true })
          .limit(4),
        loadStaticSyllabusTemplate({ forceRefresh: reloadNonce > 0 }),
        client
          .from('user_chapter_progress')
          .select(
            'id, user_id, chapter_id, status, custom_name, custom_sort_order, is_hidden, completed_at, updated_at',
          )
          .eq('user_id', userId),
        client
          .from('user_topic_progress')
          .select('id, user_id, topic_id, is_completed, updated_at')
          .eq('user_id', userId),
        client
          .from('user_custom_chapters')
          .select(
            'id, user_id, subject_id, section_id, name, status, sort_order, completed_at, created_at, updated_at',
          )
          .eq('user_id', userId),
        client
          .from('user_custom_topics')
          .select('id, user_id, chapter_id, custom_chapter_id, name, is_completed, sort_order, created_at, updated_at')
          .eq('user_id', userId),
      ]);

      if (cancelled) return;

      const coreError = activityRes.error ?? recentSessionsRes.error ?? examsRes.error;
      if (coreError) {
        setError(coreError.message);
        setLoading(false);
        return;
      }

      const activities = (activityRes.data ?? []) as ActivitySummaryRow[];
      const activityMap = new Map<string, ActivitySummaryRow>();
      for (const row of activities) {
        activityMap.set(row.activity_date, row);
      }

      const summaryRow = !summaryRpcRes.error
        ? ((summaryRpcRes.data as ActivitySummaryRpcRow[] | null)?.[0] ?? null)
        : null;

      let todaySeconds = activityMap.get(todayStr)?.focused_seconds ?? 0;
      let totalSeconds = 0;
      let totalSessionsCount = 0;
      let currentStreak = 0;
      let longestStreak = 0;
      let totalProductiveDays = 0;
      let studiedToday = false;

      if (summaryRow) {
        todaySeconds = Number(summaryRow.today_seconds ?? 0);
        totalSeconds = Number(summaryRow.total_seconds ?? 0);
        totalSessionsCount = Number(summaryRow.total_sessions_count ?? 0);
        currentStreak = Number(summaryRow.current_streak ?? 0);
        longestStreak = Number(summaryRow.longest_streak ?? 0);
        totalProductiveDays = Number(summaryRow.total_productive_days ?? 0);
        studiedToday = Boolean(summaryRow.studied_today);
      } else {
        // Fallback when 005 migration hasn't been applied yet
        const fullRes = await client
          .from('daily_activity')
          .select(
            'activity_date, focused_seconds, sessions_count, max_session_seconds, meaningful_sessions_count',
          )
          .eq('user_id', userId)
          .order('activity_date', { ascending: true });
        if (cancelled) return;

        const fullRows = (fullRes.error ? activities : (fullRes.data ?? [])) as ActivitySummaryRow[];
        const productiveDates: string[] = [];
        for (const row of fullRows) {
          totalSeconds += row.focused_seconds;
          totalSessionsCount += row.sessions_count;
          if (isQualifyingActivityDay(row, minSessionMinutes)) {
            productiveDates.push(row.activity_date);
          }
        }
        const computedStreaks = computeStreaks(productiveDates, todayStr);
        currentStreak = computedStreaks.currentStreak;
        longestStreak = computedStreaks.longestStreak;
        totalProductiveDays = computedStreaks.totalProductiveDays;
        studiedToday = computedStreaks.studiedToday;
      }

      const weeklySeries: WeeklyBarPoint[] = [];
      for (let i = 0; i < 7; i++) {
        const dateStr = addDaysToDateString(weekAgoStr, i);
        const sec = activityMap.get(dateStr)?.focused_seconds ?? 0;
        weeklySeries.push({
          date: dateStr,
          label: getShortWeekdayLabel(dateStr),
          minutes: Math.round(sec / 60),
          hours: Number((sec / 3600).toFixed(2)),
          isToday: dateStr === todayStr,
        });
      }

      const syllabusErr =
        templateRes.error ??
        chProgRes.error ??
        topProgRes.error ??
        customChRes.error ??
        customTopRes.error;

      const template = templateRes.data;
      const syllabusSummary =
        syllabusErr || !template
          ? null
          : hydrateSyllabus({
              version: template.version,
              groups: template.groups,
              subjects: template.subjects,
              sections: template.sections,
              chapters: template.chapters,
              topics: template.topics,
              chapterProgress: (chProgRes.data ?? []) as LightChapterProgress[],
              topicProgress: (topProgRes.data ?? []) as UserTopicProgress[],
              customChapters: (customChRes.data ?? []) as LightCustomChapter[],
              customTopics: (customTopRes.data ?? []) as UserCustomTopic[],
              includeCustomInProgress,
            });

      const pendingRevs = (
        revisionsRes.error ? [] : (revisionsRes.data ?? [])
      ) as unknown as RevisionSummary[];
      const dueTodayRevs = pendingRevs.filter((r) => r.due_date === todayStr);
      const overdueRevs = pendingRevs.filter((r) => r.due_date < todayStr);
      const upcomingRevs = pendingRevs.filter((r) => r.due_date > todayStr);

      const todayTasks = (
        tasksRes.error ? [] : (tasksRes.data ?? [])
      ) as unknown as TaskSummary[];
      const tasksCompletedToday = todayTasks.filter((t) => t.status === 'completed').length;

      setError(null);
      setData({
        todayStr,
        todaySeconds,
        totalSeconds,
        totalSessionsCount,
        currentStreak,
        longestStreak,
        totalProductiveDays,
        studiedToday,
        activities,
        syllabusPercent: syllabusSummary?.overallPercent ?? 0,
        completedChapters: syllabusSummary?.overallCompleted ?? 0,
        totalChapters: syllabusSummary?.overallTotal ?? 0,
        syllabusGroups: syllabusSummary?.groups ?? [],
        recentlyUpdatedSubjects: syllabusSummary?.recentlyUpdatedSubjects ?? [],
        recentlyCompletedChapters: syllabusSummary?.recentlyCompletedChapters ?? [],
        revisionsDueTodayCount: dueTodayRevs.length,
        revisionsOverdueCount: overdueRevs.length,
        nextUpcomingRevision: upcomingRevs[0] ?? null,
        dueRevisionsPreview: [...overdueRevs, ...dueTodayRevs].slice(0, 4),
        tasksCompletedToday,
        tasksTotalToday: todayTasks.length,
        todayTasks: todayTasks.slice(0, 5),
        weeklySeries,
        recentSessions: (recentSessionsRes.data ?? []) as unknown as StudySession[],
        upcomingExams: (examsRes.data ?? []) as unknown as ExamSummary[],
      });
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [includeCustomInProgress, isApproved, minSessionMinutes, reloadNonce, sessionVersion, todayStr, userId]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  return {
    data,
    loading,
    error,
    refresh,
  };
}
