export type UserRole = 'admin' | 'member';
export type AccessStatus = 'pending' | 'approved' | 'revoked';
export type ProgressStatus = 'not_started' | 'in_progress' | 'completed';
export type StudySessionMode = 'pomodoro_25' | 'pomodoro_50' | 'custom' | 'stopwatch';
export type TaskPriority = 'low' | 'medium' | 'high';
export type RevisionStatus = 'pending' | 'completed' | 'skipped';

export interface Profile {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  role: UserRole;
  access_status: AccessStatus;
  daily_goal_minutes: number;
  minimum_study_session_minutes: number;
  include_custom_in_progress: boolean;
  created_at: string;
  updated_at: string;
}

export interface GroupInvite {
  id: string;
  email: string;
  role: UserRole;
  invited_by: string | null;
  created_at: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  color: string;
  description: string | null;
  target_hours: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  subject_id: string | null;
  syllabus_subject_id: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  planned_seconds: number | null;
  mode: StudySessionMode;
  local_date: string;
  notes: string | null;
  created_at: string;
  subjects?: Pick<Subject, 'id' | 'name' | 'color'> | null;
  syllabus_subjects?: Pick<SyllabusSubject, 'id' | 'paper_number' | 'code' | 'name' | 'color'> | null;
}

export interface SyllabusVersion {
  id: string;
  slug: string;
  course_name: string;
  scheme_name: string;
  version_name: string;
  effective_from: string;
  is_active: boolean;
  created_at: string;
}

export interface SyllabusGroup {
  id: string;
  syllabus_version_id: string;
  slug: string;
  group_number: 1 | 2;
  name: string;
  sort_order: number;
}

export interface SyllabusSubject {
  id: string;
  group_id: string;
  slug: string;
  paper_number: number;
  code: string;
  name: string;
  color: string;
  sort_order: number;
}

export interface SyllabusSection {
  id: string;
  subject_id: string;
  slug: string;
  code: string;
  name: string;
  sort_order: number;
}

export interface SyllabusChapter {
  id: string;
  subject_id: string;
  section_id: string | null;
  slug: string;
  chapter_number: number;
  name: string;
  sort_order: number;
}

export interface SyllabusTopic {
  id: string;
  chapter_id: string;
  slug: string;
  name: string;
  sort_order: number;
}

export interface UserChapterProgress {
  id: string;
  user_id: string;
  chapter_id: string;
  status: ProgressStatus;
  notes: string | null;
  custom_name: string | null;
  custom_sort_order: number | null;
  is_hidden: boolean;
  completed_at: string | null;
  updated_at: string;
}

export interface UserTopicProgress {
  id: string;
  user_id: string;
  topic_id: string;
  is_completed: boolean;
  updated_at: string;
}

export interface UserCustomChapter {
  id: string;
  user_id: string;
  subject_id: string;
  section_id: string | null;
  name: string;
  status: ProgressStatus;
  notes: string | null;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserCustomTopic {
  id: string;
  user_id: string;
  chapter_id: string | null;
  custom_chapter_id: string | null;
  name: string;
  is_completed: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DailyActivity {
  id: string;
  user_id: string;
  activity_date: string;
  focused_seconds: number;
  sessions_count: number;
  meaningful_sessions_count: number;
  max_session_seconds?: number;
  updated_at: string;
}

export interface ChapterSummary {
  id: string;
  status: ProgressStatus;
}

export interface RevisionCycle {
  id: string;
  user_id: string;
  chapter_id: string | null;
  custom_chapter_id: string | null;
  subject_id: string;
  cycle_number: number;
  completed_local_date: string;
  completed_at: string;
  is_current: boolean;
  created_at: string;
}

export interface RevisionTask {
  id: string;
  revision_cycle_id: string;
  user_id: string;
  chapter_id: string | null;
  custom_chapter_id: string | null;
  subject_id: string;
  revision_number: 1 | 2 | 3 | 4;
  interval_days: 1 | 3 | 7 | 21;
  due_date: string;
  original_due_date: string;
  status: RevisionStatus;
  completed_at: string | null;
  reschedule_count: number;
  created_at: string;
  updated_at: string;
  revision_cycles?: Pick<RevisionCycle, 'cycle_number' | 'completed_local_date' | 'is_current'> | null;
  syllabus_subjects?: Pick<SyllabusSubject, 'id' | 'code' | 'name' | 'color'> | null;
  syllabus_chapters?: Pick<SyllabusChapter, 'id' | 'chapter_number' | 'name'> | null;
  user_custom_chapters?: Pick<UserCustomChapter, 'id' | 'name'> | null;
}

export interface DailyTask {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  subject_id: string | null;
  syllabus_subject_id: string | null;
  chapter_id: string | null;
  custom_chapter_id: string | null;
  due_date: string;
  priority: TaskPriority;
  status: 'pending' | 'completed';
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  subjects?: Pick<Subject, 'id' | 'name' | 'color'> | null;
  syllabus_subjects?: Pick<SyllabusSubject, 'id' | 'code' | 'name' | 'color'> | null;
  syllabus_chapters?: Pick<SyllabusChapter, 'id' | 'chapter_number' | 'name'> | null;
  user_custom_chapters?: Pick<UserCustomChapter, 'id' | 'name'> | null;
}

export interface TaskSummary {
  id: string;
  title: string;
  status: 'pending' | 'completed';
  priority: TaskPriority;
  due_date: string;
}

export interface RevisionSummary {
  id: string;
  revision_number: number;
  due_date: string;
  status: RevisionStatus;
  syllabus_chapters?: { name: string } | null;
  user_custom_chapters?: { name: string } | null;
  syllabus_subjects?: { code: string; name: string; color: string } | null;
}

export interface ExamSummary {
  id: string;
  title: string;
  exam_date: string;
  subjects?: { name: string; color: string } | null;
}
