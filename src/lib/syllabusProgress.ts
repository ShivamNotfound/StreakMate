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

export interface HydratedTopic {
  id: string;
  isCustom: boolean;
  name: string;
  isCompleted: boolean;
  sortOrder: number;
  updatedAt: string | null;
}

export interface HydratedChapter {
  id: string;
  isCustom: boolean;
  subjectId: string;
  sectionId: string | null;
  chapterNumber: number | null;
  defaultName: string;
  displayName: string;
  isRenamed: boolean;
  status: ProgressStatus;
  notes: string;
  sortOrder: number;
  isHidden: boolean;
  completedAt: string | null;
  updatedAt: string | null;
  topics: HydratedTopic[];
  completedTopicsCount: number;
  totalTopicsCount: number;
  topicPercent: number;
}

export interface HydratedSection {
  id: string;
  subjectId: string;
  code: string;
  name: string;
  sortOrder: number;
  chapters: HydratedChapter[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

export interface HydratedSubject {
  id: string;
  groupId: string;
  paperNumber: number;
  code: string;
  name: string;
  color: string;
  sortOrder: number;
  sections: HydratedSection[];
  chapters: HydratedChapter[];
  hiddenChapters: HydratedChapter[];
  completedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  totalCount: number;
  customCount: number;
  percent: number;
  lastUpdatedAt: string | null;
}

export interface HydratedGroup {
  id: string;
  groupNumber: 1 | 2;
  name: string;
  sortOrder: number;
  subjects: HydratedSubject[];
  completedCount: number;
  totalCount: number;
  percent: number;
}

export interface RecentCompletedChapterItem {
  chapterId: string;
  chapterName: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectColor: string;
  completedAt: string;
}

export interface SyllabusSummary {
  version: SyllabusVersion | null;
  groups: HydratedGroup[];
  subjects: HydratedSubject[];
  overallCompleted: number;
  overallTotal: number;
  overallPercent: number;
  recentlyUpdatedSubjects: HydratedSubject[];
  recentlyCompletedChapters: RecentCompletedChapterItem[];
}

export type LightChapterProgress = Omit<UserChapterProgress, 'notes'> & {
  notes?: string | null;
};

export type LightCustomChapter = Omit<UserCustomChapter, 'notes'> & {
  notes?: string | null;
};

export interface RawSyllabusBundle {
  version: SyllabusVersion | null;
  groups: SyllabusGroup[];
  subjects: SyllabusSubject[];
  sections: SyllabusSection[];
  chapters: SyllabusChapter[];
  topics: SyllabusTopic[];
  chapterProgress: LightChapterProgress[];
  topicProgress: UserTopicProgress[];
  customChapters: LightCustomChapter[];
  customTopics: UserCustomTopic[];
  includeCustomInProgress: boolean;
}

export function calculatePercent(completed: number, total: number): number {
  if (total <= 0 || completed <= 0) return 0;
  return Math.min(100, Math.round((completed / total) * 100));
}

function pickLatestIso(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

function summarizeCountableChapters(
  chapters: HydratedChapter[],
  includeCustomInProgress: boolean,
): {
  completed: number;
  inProgress: number;
  notStarted: number;
  total: number;
  percent: number;
} {
  const countable = chapters.filter(
    (ch) => !ch.isHidden && (includeCustomInProgress || !ch.isCustom),
  );
  let completed = 0;
  let inProgress = 0;
  let notStarted = 0;

  for (const ch of countable) {
    if (ch.status === 'completed') completed += 1;
    else if (ch.status === 'in_progress') inProgress += 1;
    else notStarted += 1;
  }

  return {
    completed,
    inProgress,
    notStarted,
    total: countable.length,
    percent: calculatePercent(completed, countable.length),
  };
}

export function hydrateSyllabus(bundle: RawSyllabusBundle): SyllabusSummary {
  const {
    version,
    groups,
    subjects,
    sections,
    chapters,
    topics,
    chapterProgress,
    topicProgress,
    customChapters,
    customTopics,
    includeCustomInProgress,
  } = bundle;

  const chProgById = new Map<string, LightChapterProgress>();
  for (const row of chapterProgress) chProgById.set(row.chapter_id, row);

  const topicProgById = new Map<string, UserTopicProgress>();
  for (const row of topicProgress) topicProgById.set(row.topic_id, row);

  const topicsByChapterId = new Map<string, SyllabusTopic[]>();
  for (const t of topics) {
    const arr = topicsByChapterId.get(t.chapter_id);
    if (arr) arr.push(t);
    else topicsByChapterId.set(t.chapter_id, [t]);
  }

  const customTopicsByTemplateCh = new Map<string, UserCustomTopic[]>();
  const customTopicsByCustomCh = new Map<string, UserCustomTopic[]>();
  for (const ct of customTopics) {
    if (ct.chapter_id) {
      const arr = customTopicsByTemplateCh.get(ct.chapter_id);
      if (arr) arr.push(ct);
      else customTopicsByTemplateCh.set(ct.chapter_id, [ct]);
    } else if (ct.custom_chapter_id) {
      const arr = customTopicsByCustomCh.get(ct.custom_chapter_id);
      if (arr) arr.push(ct);
      else customTopicsByCustomCh.set(ct.custom_chapter_id, [ct]);
    }
  }

  const hydrateTopicsForChapter = (
    chapterId: string,
    isCustomChapter: boolean,
  ): {
    hydratedTopics: HydratedTopic[];
    completedTopicsCount: number;
    totalTopicsCount: number;
    topicPercent: number;
    latestTopicUpdate: string | null;
  } => {
    const templateList = isCustomChapter ? [] : (topicsByChapterId.get(chapterId) ?? []);
    const customList = isCustomChapter
      ? (customTopicsByCustomCh.get(chapterId) ?? [])
      : (customTopicsByTemplateCh.get(chapterId) ?? []);

    const hydratedTopics: HydratedTopic[] = [
      ...templateList.map((t) => {
        const prog = topicProgById.get(t.id);
        return {
          id: t.id,
          isCustom: false,
          name: t.name,
          isCompleted: prog?.is_completed ?? false,
          sortOrder: t.sort_order,
          updatedAt: prog?.updated_at ?? null,
        };
      }),
      ...customList.map((ct) => ({
        id: ct.id,
        isCustom: true,
        name: ct.name,
        isCompleted: ct.is_completed,
        sortOrder: ct.sort_order,
        updatedAt: ct.updated_at,
      })),
    ].sort((a, b) => a.sortOrder - b.sortOrder);

    const countableTopics = hydratedTopics.filter(
      (t) => isCustomChapter || includeCustomInProgress || !t.isCustom,
    );
    const completedTopicsCount = countableTopics.filter((t) => t.isCompleted).length;
    const totalTopicsCount = countableTopics.length;
    let latestTopicUpdate: string | null = null;
    for (const t of hydratedTopics) {
      latestTopicUpdate = pickLatestIso(latestTopicUpdate, t.updatedAt);
    }

    return {
      hydratedTopics,
      completedTopicsCount,
      totalTopicsCount,
      topicPercent: calculatePercent(completedTopicsCount, totalTopicsCount),
      latestTopicUpdate,
    };
  };

  const chaptersBySubjectId = new Map<string, HydratedChapter[]>();
  const hiddenBySubjectId = new Map<string, HydratedChapter[]>();

  for (const ch of chapters) {
    const prog = chProgById.get(ch.id);
    const topicStats = hydrateTopicsForChapter(ch.id, false);
    const displayName = prog?.custom_name?.trim() || ch.name;
    const hydrated: HydratedChapter = {
      id: ch.id,
      isCustom: false,
      subjectId: ch.subject_id,
      sectionId: ch.section_id,
      chapterNumber: ch.chapter_number,
      defaultName: ch.name,
      displayName,
      isRenamed: Boolean(prog?.custom_name?.trim() && prog.custom_name.trim() !== ch.name),
      status: prog?.status ?? 'not_started',
      notes: prog?.notes ?? '',
      sortOrder: prog?.custom_sort_order ?? ch.sort_order,
      isHidden: prog?.is_hidden ?? false,
      completedAt: prog?.completed_at ?? null,
      updatedAt: pickLatestIso(prog?.updated_at ?? null, topicStats.latestTopicUpdate),
      topics: topicStats.hydratedTopics,
      completedTopicsCount: topicStats.completedTopicsCount,
      totalTopicsCount: topicStats.totalTopicsCount,
      topicPercent: topicStats.topicPercent,
    };

    if (hydrated.isHidden) {
      const arr = hiddenBySubjectId.get(ch.subject_id);
      if (arr) arr.push(hydrated);
      else hiddenBySubjectId.set(ch.subject_id, [hydrated]);
    } else {
      const arr = chaptersBySubjectId.get(ch.subject_id);
      if (arr) arr.push(hydrated);
      else chaptersBySubjectId.set(ch.subject_id, [hydrated]);
    }
  }

  for (const cc of customChapters) {
    const topicStats = hydrateTopicsForChapter(cc.id, true);
    const hydrated: HydratedChapter = {
      id: cc.id,
      isCustom: true,
      subjectId: cc.subject_id,
      sectionId: cc.section_id,
      chapterNumber: null,
      defaultName: cc.name,
      displayName: cc.name,
      isRenamed: false,
      status: cc.status,
      notes: cc.notes ?? '',
      sortOrder: cc.sort_order,
      isHidden: false,
      completedAt: cc.completed_at,
      updatedAt: pickLatestIso(cc.updated_at, topicStats.latestTopicUpdate),
      topics: topicStats.hydratedTopics,
      completedTopicsCount: topicStats.completedTopicsCount,
      totalTopicsCount: topicStats.totalTopicsCount,
      topicPercent: topicStats.topicPercent,
    };
    const arr = chaptersBySubjectId.get(cc.subject_id);
    if (arr) arr.push(hydrated);
    else chaptersBySubjectId.set(cc.subject_id, [hydrated]);
  }

  const sectionsBySubjectId = new Map<string, SyllabusSection[]>();
  for (const sec of sections) {
    const arr = sectionsBySubjectId.get(sec.subject_id);
    if (arr) arr.push(sec);
    else sectionsBySubjectId.set(sec.subject_id, [sec]);
  }

  const hydratedSubjects: HydratedSubject[] = subjects
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((subj) => {
      const allVisible = (chaptersBySubjectId.get(subj.id) ?? [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const allHidden = (hiddenBySubjectId.get(subj.id) ?? [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder);

      const subjSections = (sectionsBySubjectId.get(subj.id) ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((sec): HydratedSection => {
          const secChapters = allVisible.filter((ch) => ch.sectionId === sec.id);
          const counts = summarizeCountableChapters(secChapters, includeCustomInProgress);
          return {
            id: sec.id,
            subjectId: sec.subject_id,
            code: sec.code,
            name: sec.name,
            sortOrder: sec.sort_order,
            chapters: secChapters,
            completedCount: counts.completed,
            totalCount: counts.total,
            percent: counts.percent,
          };
        });

      const subjCounts = summarizeCountableChapters(allVisible, includeCustomInProgress);
      let lastUpdatedAt: string | null = null;
      for (const ch of allVisible) {
        lastUpdatedAt = pickLatestIso(lastUpdatedAt, ch.updatedAt);
      }

      return {
        id: subj.id,
        groupId: subj.group_id,
        paperNumber: subj.paper_number,
        code: subj.code,
        name: subj.name,
        color: subj.color,
        sortOrder: subj.sort_order,
        sections: subjSections,
        chapters: allVisible,
        hiddenChapters: allHidden,
        completedCount: subjCounts.completed,
        inProgressCount: subjCounts.inProgress,
        notStartedCount: subjCounts.notStarted,
        totalCount: subjCounts.total,
        customCount: allVisible.filter((c) => c.isCustom).length,
        percent: subjCounts.percent,
        lastUpdatedAt,
      };
    });

  const hydratedGroups: HydratedGroup[] = groups
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((grp) => {
      const grpSubjects = hydratedSubjects.filter((s) => s.groupId === grp.id);
      const completedCount = grpSubjects.reduce((sum, s) => sum + s.completedCount, 0);
      const totalCount = grpSubjects.reduce((sum, s) => sum + s.totalCount, 0);
      return {
        id: grp.id,
        groupNumber: grp.group_number,
        name: grp.name,
        sortOrder: grp.sort_order,
        subjects: grpSubjects,
        completedCount,
        totalCount,
        percent: calculatePercent(completedCount, totalCount),
      };
    });

  const overallCompleted = hydratedGroups.reduce((sum, g) => sum + g.completedCount, 0);
  const overallTotal = hydratedGroups.reduce((sum, g) => sum + g.totalCount, 0);

  const recentlyUpdatedSubjects = hydratedSubjects
    .filter((s) => s.lastUpdatedAt !== null)
    .sort((a, b) => (b.lastUpdatedAt ?? '').localeCompare(a.lastUpdatedAt ?? ''))
    .slice(0, 3);

  const recentCompletedPool: RecentCompletedChapterItem[] = [];
  for (const subj of hydratedSubjects) {
    for (const ch of subj.chapters) {
      if (ch.status === 'completed') {
        const stamp = ch.completedAt ?? ch.updatedAt;
        if (stamp) {
          recentCompletedPool.push({
            chapterId: ch.id,
            chapterName: ch.displayName,
            subjectId: subj.id,
            subjectCode: subj.code,
            subjectName: subj.name,
            subjectColor: subj.color,
            completedAt: stamp,
          });
        }
      }
    }
  }
  recentCompletedPool.sort((a, b) => b.completedAt.localeCompare(a.completedAt));

  return {
    version,
    groups: hydratedGroups,
    subjects: hydratedSubjects,
    overallCompleted,
    overallTotal,
    overallPercent: calculatePercent(overallCompleted, overallTotal),
    recentlyUpdatedSubjects,
    recentlyCompletedChapters: recentCompletedPool.slice(0, 5),
  };
}
