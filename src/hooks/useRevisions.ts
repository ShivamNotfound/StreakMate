import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/auth-context';
import {
  categorizeRevisionTasks,
  type RevisionDashboardBuckets,
} from '../lib/revisions';
import { supabase } from '../lib/supabase';
import type { RevisionTask } from '../types/database';
import { useTodayDate } from './useTodayDate';

export function useRevisions() {
  const { user, profile } = useAuth();
  const [tasks, setTasks] = useState<RevisionTask[]>([]);
  const [customNames, setCustomNames] = useState<Map<string, string>>(() => new Map());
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
      const [revRes, progRes] = await Promise.all([
        client
          .from('revision_tasks')
          .select(
            'id, revision_cycle_id, user_id, chapter_id, custom_chapter_id, subject_id, revision_number, interval_days, due_date, original_due_date, status, completed_at, reschedule_count, created_at, updated_at, revision_cycles(cycle_number, completed_local_date, is_current), syllabus_subjects(id, code, name, color), syllabus_chapters(id, chapter_number, name), user_custom_chapters(id, name)',
          )
          .eq('user_id', userId)
          .order('due_date', { ascending: true })
          .order('revision_number', { ascending: true }),
        client
          .from('user_chapter_progress')
          .select('chapter_id, custom_name')
          .eq('user_id', userId)
          .not('custom_name', 'is', null),
      ]);

      if (cancelled) return;
      if (revRes.error) {
        setError(revRes.error.message);
      } else {
        setError(null);
        setTasks((revRes.data ?? []) as unknown as RevisionTask[]);
      }

      if (!progRes.error && progRes.data) {
        const nameMap = new Map<string, string>();
        for (const row of progRes.data as Array<{ chapter_id: string; custom_name: string | null }>) {
          if (row.custom_name?.trim()) {
            nameMap.set(row.chapter_id, row.custom_name.trim());
          }
        }
        setCustomNames(nameMap);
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

  const buckets: RevisionDashboardBuckets = useMemo(
    () => categorizeRevisionTasks(tasks, todayStr, customNames),
    [customNames, tasks, todayStr],
  );

  const completeRevision = useCallback(
    async (taskId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const nowIso = new Date().toISOString();
      const { data, error: updErr } = await supabase
        .from('revision_tasks')
        .update({ status: 'completed', completed_at: nowIso })
        .eq('id', taskId)
        .eq('user_id', userId)
        .select('id, status, completed_at, updated_at')
        .single();

      if (updErr) return updErr.message;
      const updated = data as Pick<RevisionTask, 'id' | 'status' | 'completed_at' | 'updated_at'>;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: updated.status,
                completed_at: updated.completed_at,
                updated_at: updated.updated_at,
              }
            : t,
        ),
      );
      return null;
    },
    [userId],
  );

  const skipRevision = useCallback(
    async (taskId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const { data, error: updErr } = await supabase
        .from('revision_tasks')
        .update({ status: 'skipped', completed_at: null })
        .eq('id', taskId)
        .eq('user_id', userId)
        .select('id, status, completed_at, updated_at')
        .single();

      if (updErr) return updErr.message;
      const updated = data as Pick<RevisionTask, 'id' | 'status' | 'completed_at' | 'updated_at'>;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: updated.status,
                completed_at: updated.completed_at,
                updated_at: updated.updated_at,
              }
            : t,
        ),
      );
      return null;
    },
    [userId],
  );

  const reopenRevision = useCallback(
    async (taskId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const { data, error: updErr } = await supabase
        .from('revision_tasks')
        .update({ status: 'pending', completed_at: null })
        .eq('id', taskId)
        .eq('user_id', userId)
        .select('id, status, completed_at, updated_at')
        .single();

      if (updErr) return updErr.message;
      const updated = data as Pick<RevisionTask, 'id' | 'status' | 'completed_at' | 'updated_at'>;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: updated.status,
                completed_at: updated.completed_at,
                updated_at: updated.updated_at,
              }
            : t,
        ),
      );
      return null;
    },
    [userId],
  );

  const rescheduleRevision = useCallback(
    async (task: RevisionTask, nextDueDate: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(nextDueDate)) {
        return 'Choose a valid calendar date.';
      }

      const { data, error: updErr } = await supabase
        .from('revision_tasks')
        .update({
          due_date: nextDueDate,
          reschedule_count: task.reschedule_count + 1,
          status: 'pending',
          completed_at: null,
        })
        .eq('id', task.id)
        .eq('user_id', userId)
        .select('id, due_date, reschedule_count, status, completed_at, updated_at')
        .single();

      if (updErr) return updErr.message;
      const updated = data as Pick<
        RevisionTask,
        'id' | 'due_date' | 'reschedule_count' | 'status' | 'completed_at' | 'updated_at'
      >;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? {
                ...t,
                due_date: updated.due_date,
                reschedule_count: updated.reschedule_count,
                status: updated.status,
                completed_at: updated.completed_at,
                updated_at: updated.updated_at,
              }
            : t,
        ),
      );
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
    completeRevision,
    skipRevision,
    reopenRevision,
    rescheduleRevision,
  };
}
