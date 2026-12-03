import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/auth-context';
import { supabase } from '../lib/supabase';
import { categorizeDailyTasks, type DailyTaskBuckets } from '../lib/tasks';
import type { DailyTask, TaskPriority } from '../types/database';
import { useTodayDate } from './useTodayDate';

export interface SaveTaskInput {
  title: string;
  description: string | null;
  subject_id: string | null;
  syllabus_subject_id: string | null;
  chapter_id: string | null;
  custom_chapter_id: string | null;
  due_date: string;
  priority: TaskPriority;
}

const TASK_SELECT =
  'id, user_id, title, description, subject_id, syllabus_subject_id, chapter_id, custom_chapter_id, due_date, priority, status, completed_at, created_at, updated_at, subjects(id, name, color), syllabus_subjects(id, code, name, color), syllabus_chapters(id, chapter_number, name), user_custom_chapters(id, name)';

export function useTasks() {
  const { user, profile } = useAuth();
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const userId = user?.id ?? null;
  const isApproved = profile?.access_status === 'approved';
  const todayStr = useTodayDate(profile?.timezone ?? 'UTC');

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !isApproved) return;

    let cancelled = false;
    void (async () => {
      const { data, error: fetchErr } = await client
        .from('daily_tasks')
        .select(TASK_SELECT)
        .eq('user_id', userId)
        .order('due_date', { ascending: true })
        .order('created_at', { ascending: false });

      if (cancelled) return;
      if (fetchErr) {
        setError(fetchErr.message);
      } else {
        setError(null);
        setTasks((data ?? []) as unknown as DailyTask[]);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isApproved, reloadNonce, userId]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  const buckets: DailyTaskBuckets = useMemo(
    () => categorizeDailyTasks(tasks, todayStr),
    [tasks, todayStr],
  );

  const createTask = useCallback(
    async (input: SaveTaskInput): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || trimmedTitle.length > 180) {
        return 'Task title must be between 1 and 180 characters.';
      }

      const { data, error: insErr } = await supabase
        .from('daily_tasks')
        .insert({
          user_id: userId,
          title: trimmedTitle,
          description: input.description?.trim() || null,
          subject_id: input.subject_id,
          syllabus_subject_id: input.syllabus_subject_id,
          chapter_id: input.chapter_id,
          custom_chapter_id: input.custom_chapter_id,
          due_date: input.due_date,
          priority: input.priority,
          status: 'pending',
        })
        .select(TASK_SELECT)
        .single();

      if (insErr) return insErr.message;
      const saved = data as unknown as DailyTask;
      setTasks((prev) => [saved, ...prev]);
      return null;
    },
    [userId],
  );

  const updateTask = useCallback(
    async (taskId: string, input: SaveTaskInput): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || trimmedTitle.length > 180) {
        return 'Task title must be between 1 and 180 characters.';
      }

      const { data, error: updErr } = await supabase
        .from('daily_tasks')
        .update({
          title: trimmedTitle,
          description: input.description?.trim() || null,
          subject_id: input.subject_id,
          syllabus_subject_id: input.syllabus_subject_id,
          chapter_id: input.chapter_id,
          custom_chapter_id: input.custom_chapter_id,
          due_date: input.due_date,
          priority: input.priority,
        })
        .eq('id', taskId)
        .eq('user_id', userId)
        .select(TASK_SELECT)
        .single();

      if (updErr) return updErr.message;
      const saved = data as unknown as DailyTask;
      setTasks((prev) => prev.map((t) => (t.id === taskId ? saved : t)));
      return null;
    },
    [userId],
  );

  const toggleTaskStatus = useCallback(
    async (task: DailyTask): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
      const completedAt = nextStatus === 'completed' ? new Date().toISOString() : null;

      const { data, error: updErr } = await supabase
        .from('daily_tasks')
        .update({ status: nextStatus, completed_at: completedAt })
        .eq('id', task.id)
        .eq('user_id', userId)
        .select(TASK_SELECT)
        .single();

      if (updErr) return updErr.message;
      const saved = data as unknown as DailyTask;
      setTasks((prev) => prev.map((t) => (t.id === task.id ? saved : t)));
      return null;
    },
    [userId],
  );

  const deleteTask = useCallback(
    async (taskId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const { error: delErr } = await supabase
        .from('daily_tasks')
        .delete()
        .eq('id', taskId)
        .eq('user_id', userId);

      if (delErr) return delErr.message;
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      return null;
    },
    [userId],
  );

  return {
    tasks,
    buckets,
    loading,
    error,
    todayStr,
    refresh,
    createTask,
    updateTask,
    toggleTaskStatus,
    deleteTask,
  };
}
