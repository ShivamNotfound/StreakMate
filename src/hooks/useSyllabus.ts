import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/auth-context';
import { supabase } from '../lib/supabase';
import { loadStaticSyllabusTemplate } from '../lib/syllabusCache';
import { getLocalDateString } from '../lib/time';
import {
  hydrateSyllabus,
  type HydratedChapter,
  type SyllabusSummary,
} from '../lib/syllabusProgress';
import type {
  ProgressStatus,
  SyllabusChapter,
  SyllabusGroup,
  SyllabusSection,
  SyllabusSubject,
  SyllabusTopic,
  SyllabusVersion,
  UserChapterProgress,
  UserCustomChapter,
  UserCustomTopic,
  UserTopicProgress,
} from '../types/database';

export interface UseSyllabusOptions {
  includeTopics?: boolean;
}

const CHAPTER_PROGRESS_COLS =
  'id, user_id, chapter_id, status, notes, custom_name, custom_sort_order, is_hidden, completed_at, updated_at';
const TOPIC_PROGRESS_COLS = 'id, user_id, topic_id, is_completed, updated_at';
const CUSTOM_CHAPTER_COLS =
  'id, user_id, subject_id, section_id, name, status, notes, sort_order, completed_at, created_at, updated_at';
const CUSTOM_TOPIC_COLS =
  'id, user_id, chapter_id, custom_chapter_id, name, is_completed, sort_order, created_at, updated_at';

interface RawState {
  version: SyllabusVersion | null;
  groups: SyllabusGroup[];
  subjects: SyllabusSubject[];
  sections: SyllabusSection[];
  chapters: SyllabusChapter[];
  topics: SyllabusTopic[];
  chapterProgress: UserChapterProgress[];
  topicProgress: UserTopicProgress[];
  customChapters: UserCustomChapter[];
  customTopics: UserCustomTopic[];
}

const EMPTY_RAW: RawState = {
  version: null,
  groups: [],
  subjects: [],
  sections: [],
  chapters: [],
  topics: [],
  chapterProgress: [],
  topicProgress: [],
  customChapters: [],
  customTopics: [],
};

export function useSyllabus(options?: UseSyllabusOptions) {
  const includeTopics = options?.includeTopics ?? true;
  const { user, profile, updateProfile } = useAuth();
  const [raw, setRaw] = useState<RawState>(EMPTY_RAW);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const userId = user?.id ?? null;
  const isApproved = profile?.access_status === 'approved';
  const includeCustomInProgress = profile?.include_custom_in_progress ?? false;
  const userTimezone = profile?.timezone ?? 'UTC';

  useEffect(() => {
    const client = supabase;
    if (!client || !userId || !isApproved) return;

    let cancelled = false;
    void (async () => {
      const [templateRes, chProgRes, topProgRes, customChRes, customTopRes] = await Promise.all([
        loadStaticSyllabusTemplate({ forceRefresh: reloadNonce > 0 }),
        client.from('user_chapter_progress').select(CHAPTER_PROGRESS_COLS).eq('user_id', userId),
        includeTopics
          ? client.from('user_topic_progress').select(TOPIC_PROGRESS_COLS).eq('user_id', userId)
          : Promise.resolve({ data: [] as UserTopicProgress[], error: null }),
        client
          .from('user_custom_chapters')
          .select(CUSTOM_CHAPTER_COLS)
          .eq('user_id', userId)
          .order('sort_order', { ascending: true }),
        includeTopics
          ? client
              .from('user_custom_topics')
              .select(CUSTOM_TOPIC_COLS)
              .eq('user_id', userId)
              .order('sort_order', { ascending: true })
          : Promise.resolve({ data: [] as UserCustomTopic[], error: null }),
      ]);

      if (cancelled) return;

      const firstErr =
        (templateRes.error ? { message: templateRes.error } : null) ??
        chProgRes.error ??
        topProgRes.error ??
        customChRes.error ??
        customTopRes.error;

      if (firstErr) {
        setError(firstErr.message);
        setLoading(false);
        return;
      }

      const template = templateRes.data;
      setError(null);
      setRaw({
        version: template?.version ?? null,
        groups: template?.groups ?? [],
        subjects: template?.subjects ?? [],
        sections: template?.sections ?? [],
        chapters: template?.chapters ?? [],
        topics: template?.topics ?? [],
        chapterProgress: (chProgRes.data ?? []) as UserChapterProgress[],
        topicProgress: (topProgRes.data ?? []) as UserTopicProgress[],
        customChapters: (customChRes.data ?? []) as UserCustomChapter[],
        customTopics: (customTopRes.data ?? []) as UserCustomTopic[],
      });
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [includeTopics, isApproved, reloadNonce, userId]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadNonce((n) => n + 1);
  }, []);

  const summary: SyllabusSummary = useMemo(
    () =>
      hydrateSyllabus({
        ...raw,
        includeCustomInProgress,
      }),
    [includeCustomInProgress, raw],
  );

  const upsertTemplateChapterProgress = useCallback(
    async (
      chapterId: string,
      patch: Partial<
        Pick<
          UserChapterProgress,
          'status' | 'notes' | 'custom_name' | 'custom_sort_order' | 'is_hidden' | 'completed_at'
        >
      >,
    ): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const existing = raw.chapterProgress.find((p) => p.chapter_id === chapterId);
      const payload = {
        user_id: userId,
        chapter_id: chapterId,
        status: patch.status ?? existing?.status ?? 'not_started',
        notes: patch.notes !== undefined ? patch.notes : (existing?.notes ?? null),
        custom_name:
          patch.custom_name !== undefined ? patch.custom_name : (existing?.custom_name ?? null),
        custom_sort_order:
          patch.custom_sort_order !== undefined
            ? patch.custom_sort_order
            : (existing?.custom_sort_order ?? null),
        is_hidden: patch.is_hidden ?? existing?.is_hidden ?? false,
        completed_at:
          patch.completed_at !== undefined ? patch.completed_at : (existing?.completed_at ?? null),
      };

      const { data, error: upsertErr } = await supabase
        .from('user_chapter_progress')
        .upsert(payload, { onConflict: 'user_id,chapter_id' })
        .select(CHAPTER_PROGRESS_COLS)
        .single();

      if (upsertErr) return upsertErr.message;
      const saved = data as UserChapterProgress;
      setRaw((prev) => ({
        ...prev,
        chapterProgress: prev.chapterProgress.some((p) => p.chapter_id === chapterId)
          ? prev.chapterProgress.map((p) => (p.chapter_id === chapterId ? saved : p))
          : [...prev.chapterProgress, saved],
      }));
      return null;
    },
    [raw.chapterProgress, userId],
  );

  const setChapterStatus = useCallback(
    async (
      chapter: HydratedChapter,
      status: ProgressStatus,
      syncTopics = false,
    ): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const completedAt = status === 'completed' ? new Date().toISOString() : null;

      if (chapter.isCustom) {
        const { data, error: updErr } = await supabase
          .from('user_custom_chapters')
          .update({ status, completed_at: completedAt })
          .eq('id', chapter.id)
          .eq('user_id', userId)
          .select(CUSTOM_CHAPTER_COLS)
          .single();

        if (updErr) return updErr.message;
        const saved = data as UserCustomChapter;
        setRaw((prev) => ({
          ...prev,
          customChapters: prev.customChapters.map((c) => (c.id === chapter.id ? saved : c)),
        }));
      } else {
        const err = await upsertTemplateChapterProgress(chapter.id, {
          status,
          completed_at: completedAt,
        });
        if (err) return err;
      }

      if (syncTopics && chapter.topics.length > 0) {
        const targetCompleted = status === 'completed';
        const templateTopicIds = chapter.topics.filter((t) => !t.isCustom).map((t) => t.id);
        const customTopicIds = chapter.topics.filter((t) => t.isCustom).map((t) => t.id);

        if (templateTopicIds.length > 0) {
          const rows = templateTopicIds.map((topicId) => ({
            user_id: userId,
            topic_id: topicId,
            is_completed: targetCompleted,
          }));
          const { data: tpData } = await supabase
            .from('user_topic_progress')
            .upsert(rows, { onConflict: 'user_id,topic_id' })
            .select(TOPIC_PROGRESS_COLS);

          if (tpData) {
            const savedList = tpData as UserTopicProgress[];
            const savedByTopic = new Map(savedList.map((r) => [r.topic_id, r]));
            setRaw((prev) => {
              const filtered = prev.topicProgress.filter((p) => !savedByTopic.has(p.topic_id));
              return { ...prev, topicProgress: [...filtered, ...savedList] };
            });
          }
        }

        if (customTopicIds.length > 0) {
          const { data: ctData } = await supabase
            .from('user_custom_topics')
            .update({ is_completed: targetCompleted })
            .in('id', customTopicIds)
            .eq('user_id', userId)
            .select(CUSTOM_TOPIC_COLS);

          if (ctData) {
            const savedList = ctData as UserCustomTopic[];
            const savedById = new Map(savedList.map((r) => [r.id, r]));
            setRaw((prev) => ({
              ...prev,
              customTopics: prev.customTopics.map((ct) => savedById.get(ct.id) ?? ct),
            }));
          }
        }
      }

      // Automatically schedule spaced-repetition revisions (Day 1, 3, 7, 21) when marked Completed
      if (status === 'completed') {
        const localDate = getLocalDateString(Date.now(), userTimezone);
        const { error: revErr } = await supabase.rpc('schedule_revision_cycle', {
          p_chapter_id: chapter.isCustom ? null : chapter.id,
          p_custom_chapter_id: chapter.isCustom ? chapter.id : null,
          p_subject_id: chapter.subjectId,
          p_local_date: localDate,
        });
        if (revErr) {
          return revErr.message;
        }
      }

      return null;
    },
    [upsertTemplateChapterProgress, userId, userTimezone],
  );

  const resetChapterProgress = useCallback(
    async (chapter: HydratedChapter): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const err = await setChapterStatus(chapter, 'not_started', true);
      if (err) return err;

      // Close active revision cycle so re-completing starts a new cycle while keeping past history
      const { error: closeErr } = await supabase.rpc('close_current_revision_cycle', {
        p_chapter_id: chapter.isCustom ? null : chapter.id,
        p_custom_chapter_id: chapter.isCustom ? chapter.id : null,
      });
      return closeErr ? closeErr.message : null;
    },
    [setChapterStatus, userId],
  );

  const toggleTopic = useCallback(
    async (
      chapter: HydratedChapter,
      topicId: string,
      isCustomTopic: boolean,
      nextCompleted: boolean,
    ): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';

      if (isCustomTopic) {
        const { data, error: updErr } = await supabase
          .from('user_custom_topics')
          .update({ is_completed: nextCompleted })
          .eq('id', topicId)
          .eq('user_id', userId)
          .select(CUSTOM_TOPIC_COLS)
          .single();

        if (updErr) return updErr.message;
        const saved = data as UserCustomTopic;
        setRaw((prev) => ({
          ...prev,
          customTopics: prev.customTopics.map((ct) => (ct.id === topicId ? saved : ct)),
        }));
      } else {
        const { data, error: upsertErr } = await supabase
          .from('user_topic_progress')
          .upsert(
            { user_id: userId, topic_id: topicId, is_completed: nextCompleted },
            { onConflict: 'user_id,topic_id' },
          )
          .select(TOPIC_PROGRESS_COLS)
          .single();

        if (upsertErr) return upsertErr.message;
        const saved = data as UserTopicProgress;
        setRaw((prev) => ({
          ...prev,
          topicProgress: prev.topicProgress.some((p) => p.topic_id === topicId)
            ? prev.topicProgress.map((p) => (p.topic_id === topicId ? saved : p))
            : [...prev.topicProgress, saved],
        }));
      }

      // Derive updated chapter status from countable topics
      const relevantTopics = chapter.topics.filter(
        (t) => chapter.isCustom || includeCustomInProgress || !t.isCustom,
      );
      if (relevantTopics.length > 0) {
        const completedAfter = relevantTopics.filter((t) =>
          t.id === topicId ? nextCompleted : t.isCompleted,
        ).length;
        const derivedStatus: ProgressStatus =
          completedAfter === relevantTopics.length
            ? 'completed'
            : completedAfter > 0
              ? 'in_progress'
              : 'not_started';

        if (derivedStatus !== chapter.status) {
          await setChapterStatus(chapter, derivedStatus, false);
        }
      }

      return null;
    },
    [includeCustomInProgress, setChapterStatus, userId],
  );

  const saveChapterNotes = useCallback(
    async (chapter: HydratedChapter, notes: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmed = notes.trim() || null;

      if (chapter.isCustom) {
        const { data, error: updErr } = await supabase
          .from('user_custom_chapters')
          .update({ notes: trimmed })
          .eq('id', chapter.id)
          .eq('user_id', userId)
          .select(CUSTOM_CHAPTER_COLS)
          .single();

        if (updErr) return updErr.message;
        const saved = data as UserCustomChapter;
        setRaw((prev) => ({
          ...prev,
          customChapters: prev.customChapters.map((c) => (c.id === chapter.id ? saved : c)),
        }));
        return null;
      }

      return upsertTemplateChapterProgress(chapter.id, { notes: trimmed });
    },
    [upsertTemplateChapterProgress, userId],
  );

  const renameChapter = useCallback(
    async (chapter: HydratedChapter, nextName: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmed = nextName.trim();
      if (!trimmed || trimmed.length > 160) {
        return 'Chapter name must be between 1 and 160 characters.';
      }

      if (chapter.isCustom) {
        const { data, error: updErr } = await supabase
          .from('user_custom_chapters')
          .update({ name: trimmed })
          .eq('id', chapter.id)
          .eq('user_id', userId)
          .select(CUSTOM_CHAPTER_COLS)
          .single();
        if (updErr) return updErr.message;
        const saved = data as UserCustomChapter;
        setRaw((prev) => ({
          ...prev,
          customChapters: prev.customChapters.map((c) => (c.id === chapter.id ? saved : c)),
        }));
        return null;
      }

      const customNameValue = trimmed === chapter.defaultName ? null : trimmed;
      return upsertTemplateChapterProgress(chapter.id, { custom_name: customNameValue });
    },
    [upsertTemplateChapterProgress, userId],
  );

  const setChapterHidden = useCallback(
    async (chapterId: string, isHidden: boolean): Promise<string | null> => {
      return upsertTemplateChapterProgress(chapterId, { is_hidden: isHidden });
    },
    [upsertTemplateChapterProgress],
  );

  const addCustomChapter = useCallback(
    async (
      subjectId: string,
      sectionId: string | null,
      name: string,
      maxSortOrder: number,
    ): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > 160) {
        return 'Chapter name must be between 1 and 160 characters.';
      }

      const { data, error: insErr } = await supabase
        .from('user_custom_chapters')
        .insert({
          user_id: userId,
          subject_id: subjectId,
          section_id: sectionId,
          name: trimmed,
          sort_order: maxSortOrder + 1,
        })
        .select(CUSTOM_CHAPTER_COLS)
        .single();

      if (insErr) return insErr.message;
      const saved = data as UserCustomChapter;
      setRaw((prev) => ({ ...prev, customChapters: [...prev.customChapters, saved] }));
      return null;
    },
    [userId],
  );

  const deleteCustomChapter = useCallback(
    async (customChapterId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const { error: delErr } = await supabase
        .from('user_custom_chapters')
        .delete()
        .eq('id', customChapterId)
        .eq('user_id', userId);

      if (delErr) return delErr.message;
      setRaw((prev) => ({
        ...prev,
        customChapters: prev.customChapters.filter((c) => c.id !== customChapterId),
        customTopics: prev.customTopics.filter((t) => t.custom_chapter_id !== customChapterId),
      }));
      return null;
    },
    [userId],
  );

  const addCustomTopic = useCallback(
    async (chapter: HydratedChapter, name: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > 160) {
        return 'Topic name must be between 1 and 160 characters.';
      }
      const nextSort =
        chapter.topics.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1;

      const { data, error: insErr } = await supabase
        .from('user_custom_topics')
        .insert({
          user_id: userId,
          chapter_id: chapter.isCustom ? null : chapter.id,
          custom_chapter_id: chapter.isCustom ? chapter.id : null,
          name: trimmed,
          sort_order: nextSort,
        })
        .select(CUSTOM_TOPIC_COLS)
        .single();

      if (insErr) return insErr.message;
      const saved = data as UserCustomTopic;
      setRaw((prev) => ({ ...prev, customTopics: [...prev.customTopics, saved] }));
      return null;
    },
    [userId],
  );

  const deleteCustomTopic = useCallback(
    async (customTopicId: string): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';
      const { error: delErr } = await supabase
        .from('user_custom_topics')
        .delete()
        .eq('id', customTopicId)
        .eq('user_id', userId);

      if (delErr) return delErr.message;
      setRaw((prev) => ({
        ...prev,
        customTopics: prev.customTopics.filter((t) => t.id !== customTopicId),
      }));
      return null;
    },
    [userId],
  );

  const reorderChapters = useCallback(
    async (orderedChapters: HydratedChapter[]): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';

      const templateUpserts: Array<{
        user_id: string;
        chapter_id: string;
        status: ProgressStatus;
        notes: string | null;
        custom_name: string | null;
        custom_sort_order: number;
        is_hidden: boolean;
        completed_at: string | null;
      }> = [];
      const customUpdates: Array<{ id: string; sort_order: number }> = [];

      orderedChapters.forEach((ch, idx) => {
        const sortValue = (idx + 1) * 10;
        if (ch.isCustom) {
          customUpdates.push({ id: ch.id, sort_order: sortValue });
        } else {
          const existing = raw.chapterProgress.find((p) => p.chapter_id === ch.id);
          templateUpserts.push({
            user_id: userId,
            chapter_id: ch.id,
            status: existing?.status ?? 'not_started',
            notes: existing?.notes ?? null,
            custom_name: existing?.custom_name ?? null,
            custom_sort_order: sortValue,
            is_hidden: existing?.is_hidden ?? false,
            completed_at: existing?.completed_at ?? null,
          });
        }
      });

      if (templateUpserts.length > 0) {
        const { data, error: upsertErr } = await supabase
          .from('user_chapter_progress')
          .upsert(templateUpserts, { onConflict: 'user_id,chapter_id' })
          .select(CHAPTER_PROGRESS_COLS);

        if (upsertErr) return upsertErr.message;
        const savedList = (data ?? []) as UserChapterProgress[];
        const savedMap = new Map(savedList.map((r) => [r.chapter_id, r]));
        setRaw((prev) => ({
          ...prev,
          chapterProgress: [
            ...prev.chapterProgress.filter((p) => !savedMap.has(p.chapter_id)),
            ...savedList,
          ],
        }));
      }

      if (customUpdates.length > 0) {
        await Promise.all(
          customUpdates.map((item) =>
            supabase!
              .from('user_custom_chapters')
              .update({ sort_order: item.sort_order })
              .eq('id', item.id)
              .eq('user_id', userId),
          ),
        );
        const sortById = new Map(customUpdates.map((c) => [c.id, c.sort_order]));
        setRaw((prev) => ({
          ...prev,
          customChapters: prev.customChapters.map((cc) =>
            sortById.has(cc.id) ? { ...cc, sort_order: sortById.get(cc.id)! } : cc,
          ),
        }));
      }

      return null;
    },
    [raw.chapterProgress, userId],
  );

  const restoreDefaultSyllabus = useCallback(
    async (options: { resetProgress: boolean }): Promise<string | null> => {
      if (!supabase || !userId) return 'Not signed in.';

      const { error: delTopicsErr } = await supabase
        .from('user_custom_topics')
        .delete()
        .eq('user_id', userId);
      if (delTopicsErr) return delTopicsErr.message;

      const { error: delChaptersErr } = await supabase
        .from('user_custom_chapters')
        .delete()
        .eq('user_id', userId);
      if (delChaptersErr) return delChaptersErr.message;

      if (options.resetProgress) {
        const { error: delChProg } = await supabase
          .from('user_chapter_progress')
          .delete()
          .eq('user_id', userId);
        if (delChProg) return delChProg.message;

        const { error: delTopProg } = await supabase
          .from('user_topic_progress')
          .delete()
          .eq('user_id', userId);
        if (delTopProg) return delTopProg.message;
      } else {
        const { error: updProgErr } = await supabase
          .from('user_chapter_progress')
          .update({ custom_name: null, custom_sort_order: null, is_hidden: false })
          .eq('user_id', userId);
        if (updProgErr) return updProgErr.message;
      }

      refresh();
      return null;
    },
    [refresh, userId],
  );

  const setIncludeCustomInProgress = useCallback(
    async (include: boolean): Promise<string | null> => {
      const res = await updateProfile({ include_custom_in_progress: include });
      return res.error;
    },
    [updateProfile],
  );

  return {
    summary,
    loading,
    error,
    includeCustomInProgress,
    refresh,
    setChapterStatus,
    resetChapterProgress,
    toggleTopic,
    saveChapterNotes,
    renameChapter,
    setChapterHidden,
    addCustomChapter,
    deleteCustomChapter,
    addCustomTopic,
    deleteCustomTopic,
    reorderChapters,
    restoreDefaultSyllabus,
    setIncludeCustomInProgress,
  };
}
