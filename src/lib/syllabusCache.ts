import { supabase } from './supabase';
import type {
  SyllabusChapter,
  SyllabusGroup,
  SyllabusSection,
  SyllabusSubject,
  SyllabusTopic,
  SyllabusVersion,
} from '../types/database';

export interface StaticSyllabusTemplate {
  version: SyllabusVersion | null;
  groups: SyllabusGroup[];
  subjects: SyllabusSubject[];
  sections: SyllabusSection[];
  chapters: SyllabusChapter[];
  topics: SyllabusTopic[];
}

let cachedTemplate: StaticSyllabusTemplate | null = null;
let inflightPromise: Promise<{ data: StaticSyllabusTemplate | null; error: string | null }> | null =
  null;

export function clearSyllabusTemplateCache(): void {
  cachedTemplate = null;
  inflightPromise = null;
}

/**
 * Loads and caches the read-only CA Intermediate template hierarchy in memory for the session
 * so switching between Dashboard, Syllabus, Subject Detail, Focus, and Tasks avoids repeating
 * 6 template database queries on every navigation.
 */
export async function loadStaticSyllabusTemplate(options?: {
  forceRefresh?: boolean;
}): Promise<{ data: StaticSyllabusTemplate | null; error: string | null }> {
  const client = supabase;
  if (!client) {
    return { data: null, error: 'Supabase is not configured.' };
  }

  if (options?.forceRefresh) {
    clearSyllabusTemplateCache();
  }

  if (cachedTemplate) {
    return { data: cachedTemplate, error: null };
  }

  if (inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const [versionsRes, groupsRes, subjectsRes, sectionsRes, chaptersRes, topicsRes] =
        await Promise.all([
          client
            .from('syllabus_versions')
            .select('id, slug, course_name, scheme_name, version_name, effective_from, is_active, created_at')
            .eq('is_active', true)
            .order('effective_from', { ascending: false })
            .limit(1)
            .maybeSingle(),
          client
            .from('syllabus_groups')
            .select('id, syllabus_version_id, slug, group_number, name, sort_order')
            .order('sort_order', { ascending: true }),
          client
            .from('syllabus_subjects')
            .select('id, group_id, slug, paper_number, code, name, color, sort_order')
            .order('sort_order', { ascending: true }),
          client
            .from('syllabus_sections')
            .select('id, subject_id, slug, code, name, sort_order')
            .order('sort_order', { ascending: true }),
          client
            .from('syllabus_chapters')
            .select('id, subject_id, section_id, slug, chapter_number, name, sort_order')
            .order('sort_order', { ascending: true }),
          client
            .from('syllabus_topics')
            .select('id, chapter_id, slug, name, sort_order')
            .order('sort_order', { ascending: true }),
        ]);

      const firstErr =
        versionsRes.error ??
        groupsRes.error ??
        subjectsRes.error ??
        sectionsRes.error ??
        chaptersRes.error ??
        topicsRes.error;

      if (firstErr) {
        return { data: null, error: firstErr.message };
      }

      const activeVersion = (versionsRes.data ?? null) as SyllabusVersion | null;
      const groups = ((groupsRes.data ?? []) as SyllabusGroup[]).filter(
        (g) => !activeVersion || g.syllabus_version_id === activeVersion.id,
      );
      const groupIds = new Set(groups.map((g) => g.id));
      const subjects = ((subjectsRes.data ?? []) as SyllabusSubject[]).filter((s) =>
        groupIds.size === 0 ? true : groupIds.has(s.group_id),
      );

      const template: StaticSyllabusTemplate = {
        version: activeVersion,
        groups,
        subjects,
        sections: (sectionsRes.data ?? []) as SyllabusSection[],
        chapters: (chaptersRes.data ?? []) as SyllabusChapter[],
        topics: (topicsRes.data ?? []) as SyllabusTopic[],
      };

      // Cache non-empty template data (or leave uncached if seed migration hasn't run yet)
      if (subjects.length > 0) {
        cachedTemplate = template;
      }

      return { data: template, error: null };
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}
