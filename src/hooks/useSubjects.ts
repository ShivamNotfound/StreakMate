import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/auth-context';
import { supabase } from '../lib/supabase';
import { loadStaticSyllabusTemplate } from '../lib/syllabusCache';
import type { Subject, SyllabusSubject } from '../types/database';

export const SUBJECT_COLORS = [
  '#6366f1', // Indigo
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#8b5cf6', // Violet
  '#ef4444', // Red
  '#84cc16', // Lime
] as const;

export const SUBJECT_COLOR_NAMES: Record<string, string> = {
  '#6366f1': 'Indigo',
  '#10b981': 'Emerald',
  '#f59e0b': 'Amber',
  '#ec4899': 'Pink',
  '#06b6d4': 'Cyan',
  '#8b5cf6': 'Violet',
  '#ef4444': 'Red',
  '#84cc16': 'Lime',
};

export function useSubjects() {
  const { user, profile } = useAuth();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [syllabusSubjects, setSyllabusSubjects] = useState<SyllabusSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const isApproved = profile?.access_status === 'approved';
  const userId = user?.id ?? null;

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !isApproved) return;

    let cancelled = false;
    void (async () => {
      const [customRes, templateRes] = await Promise.all([
        client
          .from('subjects')
          .select('id, user_id, name, color, description, target_hours, sort_order, created_at, updated_at')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        loadStaticSyllabusTemplate(),
      ]);

      if (cancelled) return;
      if (customRes.error) {
        setError(customRes.error.message);
      } else {
        setError(null);
        setSubjects((customRes.data ?? []) as Subject[]);
      }

      if (templateRes.data) {
        setSyllabusSubjects(templateRes.data.subjects);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isApproved, reloadNonce, userId]);

  const refreshSubjects = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  const createQuickSubject = useCallback(
    async (name: string, color: string): Promise<{ data: Subject | null; error: string | null }> => {
      if (!supabase || !user) {
        return { data: null, error: 'You must be signed in.' };
      }

      const trimmed = name.trim();
      if (!trimmed || trimmed.length > 80) {
        return { data: null, error: 'Subject name must be between 1 and 80 characters.' };
      }

      const { data, error: insertErr } = await supabase
        .from('subjects')
        .insert({
          user_id: user.id,
          name: trimmed,
          color,
          sort_order: subjects.length,
        })
        .select('id, user_id, name, color, description, target_hours, sort_order, created_at, updated_at')
        .single();

      if (insertErr) {
        return { data: null, error: insertErr.message };
      }

      const created = data as Subject;
      setSubjects((prev) => [...prev, created]);
      return { data: created, error: null };
    },
    [subjects.length, user],
  );

  return {
    subjects: userId && isApproved ? subjects : [],
    syllabusSubjects: userId && isApproved ? syllabusSubjects : [],
    loading: userId && isApproved ? loading : false,
    error,
    refreshSubjects,
    createQuickSubject,
  };
}
