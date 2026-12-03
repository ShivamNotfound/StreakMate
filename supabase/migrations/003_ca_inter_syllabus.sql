-- Phase II: CA Intermediate (ICAI New Scheme) Syllabus Management
-- Reusable template tables + isolated per-user progress & customization tables.
-- Safe and idempotent to run in Supabase SQL Editor after 001 & 002.

-- ============================================================================
-- 1. SYLLABUS TEMPLATE TABLES (Read-only for authenticated users)
-- ============================================================================

create table if not exists public.syllabus_versions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  course_name text not null,
  scheme_name text not null,
  version_name text not null,
  effective_from date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.syllabus_groups (
  id uuid primary key default gen_random_uuid(),
  syllabus_version_id uuid not null references public.syllabus_versions(id) on delete cascade,
  slug text not null unique,
  group_number integer not null check (group_number in (1, 2)),
  name text not null,
  sort_order integer not null default 0,
  unique (syllabus_version_id, group_number)
);

create index if not exists syllabus_groups_version_sort_idx
  on public.syllabus_groups (syllabus_version_id, sort_order);

create table if not exists public.syllabus_subjects (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.syllabus_groups(id) on delete cascade,
  slug text not null unique,
  paper_number integer not null check (paper_number between 1 and 20),
  code text not null,
  name text not null,
  color text not null default '#6366f1',
  sort_order integer not null default 0,
  unique (group_id, paper_number)
);

create index if not exists syllabus_subjects_group_sort_idx
  on public.syllabus_subjects (group_id, sort_order);

create table if not exists public.syllabus_sections (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  slug text not null unique,
  code text not null,
  name text not null,
  sort_order integer not null default 0,
  unique (subject_id, code)
);

create index if not exists syllabus_sections_subject_sort_idx
  on public.syllabus_sections (subject_id, sort_order);

create table if not exists public.syllabus_chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  section_id uuid references public.syllabus_sections(id) on delete cascade,
  slug text not null unique,
  chapter_number integer not null check (chapter_number > 0),
  name text not null,
  sort_order integer not null default 0
);

create index if not exists syllabus_chapters_subject_sort_idx
  on public.syllabus_chapters (subject_id, section_id, sort_order);

create table if not exists public.syllabus_topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.syllabus_chapters(id) on delete cascade,
  slug text not null unique,
  name text not null,
  sort_order integer not null default 0
);

create index if not exists syllabus_topics_chapter_sort_idx
  on public.syllabus_topics (chapter_id, sort_order);

-- ============================================================================
-- 2. USER PROGRESS & CUSTOMIZATION TABLES (Strictly per-user via RLS)
-- ============================================================================

create table if not exists public.user_chapter_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.syllabus_chapters(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  notes text,
  custom_name text check (custom_name is null or char_length(trim(custom_name)) between 1 and 160),
  custom_sort_order integer,
  is_hidden boolean not null default false,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, chapter_id)
);

create index if not exists user_chapter_progress_user_idx
  on public.user_chapter_progress (user_id, status);

create index if not exists user_chapter_progress_updated_idx
  on public.user_chapter_progress (user_id, updated_at desc);

create table if not exists public.user_topic_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic_id uuid not null references public.syllabus_topics(id) on delete cascade,
  is_completed boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, topic_id)
);

create index if not exists user_topic_progress_user_idx
  on public.user_topic_progress (user_id, topic_id);

create table if not exists public.user_custom_chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  section_id uuid references public.syllabus_sections(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 160),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  notes text,
  sort_order integer not null default 1000,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_custom_chapters_user_subj_idx
  on public.user_custom_chapters (user_id, subject_id, sort_order);

create table if not exists public.user_custom_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid references public.syllabus_chapters(id) on delete cascade,
  custom_chapter_id uuid references public.user_custom_chapters(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  is_completed boolean not null default false,
  sort_order integer not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_custom_topics_parent_check check (
    (chapter_id is not null and custom_chapter_id is null)
    or (chapter_id is null and custom_chapter_id is not null)
  )
);

create index if not exists user_custom_topics_user_idx
  on public.user_custom_topics (user_id, chapter_id, custom_chapter_id);

-- Add user syllabus preference flag on profiles + optional CA Inter paper link on study_sessions
alter table public.profiles
  add column if not exists include_custom_in_progress boolean not null default false;

alter table public.study_sessions
  add column if not exists syllabus_subject_id uuid references public.syllabus_subjects(id) on delete set null;

create index if not exists study_sessions_user_syllabus_subject_idx
  on public.study_sessions (user_id, syllabus_subject_id);

-- Updated_at triggers
drop trigger if exists user_chapter_progress_set_updated_at on public.user_chapter_progress;
create trigger user_chapter_progress_set_updated_at
  before update on public.user_chapter_progress
  for each row execute function public.set_updated_at();

drop trigger if exists user_topic_progress_set_updated_at on public.user_topic_progress;
create trigger user_topic_progress_set_updated_at
  before update on public.user_topic_progress
  for each row execute function public.set_updated_at();

drop trigger if exists user_custom_chapters_set_updated_at on public.user_custom_chapters;
create trigger user_custom_chapters_set_updated_at
  before update on public.user_custom_chapters
  for each row execute function public.set_updated_at();

drop trigger if exists user_custom_topics_set_updated_at on public.user_custom_topics;
create trigger user_custom_topics_set_updated_at
  before update on public.user_custom_topics
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. ROW LEVEL SECURITY & GRANTS
-- ============================================================================

alter table public.syllabus_versions enable row level security;
alter table public.syllabus_groups enable row level security;
alter table public.syllabus_subjects enable row level security;
alter table public.syllabus_sections enable row level security;
alter table public.syllabus_chapters enable row level security;
alter table public.syllabus_topics enable row level security;
alter table public.user_chapter_progress enable row level security;
alter table public.user_topic_progress enable row level security;
alter table public.user_custom_chapters enable row level security;
alter table public.user_custom_topics enable row level security;

-- Read-only template access for authenticated users
drop policy if exists "Authenticated users read syllabus versions" on public.syllabus_versions;
create policy "Authenticated users read syllabus versions"
  on public.syllabus_versions for select
  using (auth.uid() is not null);

drop policy if exists "Authenticated users read syllabus groups" on public.syllabus_groups;
create policy "Authenticated users read syllabus groups"
  on public.syllabus_groups for select
  using (auth.uid() is not null);

drop policy if exists "Authenticated users read syllabus subjects" on public.syllabus_subjects;
create policy "Authenticated users read syllabus subjects"
  on public.syllabus_subjects for select
  using (auth.uid() is not null);

drop policy if exists "Authenticated users read syllabus sections" on public.syllabus_sections;
create policy "Authenticated users read syllabus sections"
  on public.syllabus_sections for select
  using (auth.uid() is not null);

drop policy if exists "Authenticated users read syllabus chapters" on public.syllabus_chapters;
create policy "Authenticated users read syllabus chapters"
  on public.syllabus_chapters for select
  using (auth.uid() is not null);

drop policy if exists "Authenticated users read syllabus topics" on public.syllabus_topics;
create policy "Authenticated users read syllabus topics"
  on public.syllabus_topics for select
  using (auth.uid() is not null);

-- User-isolated progress and customization policies
drop policy if exists "Users manage own chapter progress" on public.user_chapter_progress;
create policy "Users manage own chapter progress"
  on public.user_chapter_progress for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (auth.uid() = user_id and public.is_approved_member(auth.uid()));

drop policy if exists "Users manage own topic progress" on public.user_topic_progress;
create policy "Users manage own topic progress"
  on public.user_topic_progress for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (auth.uid() = user_id and public.is_approved_member(auth.uid()));

drop policy if exists "Users manage own custom chapters" on public.user_custom_chapters;
create policy "Users manage own custom chapters"
  on public.user_custom_chapters for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and (
      section_id is null
      or exists (
        select 1 from public.syllabus_sections s
        where s.id = section_id and s.subject_id = subject_id
      )
    )
  );

drop policy if exists "Users manage own custom topics" on public.user_custom_topics;
create policy "Users manage own custom topics"
  on public.user_custom_topics for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and (
      custom_chapter_id is null
      or exists (
        select 1 from public.user_custom_chapters c
        where c.id = custom_chapter_id and c.user_id = auth.uid()
      )
    )
  );

grant select on
  public.syllabus_versions,
  public.syllabus_groups,
  public.syllabus_subjects,
  public.syllabus_sections,
  public.syllabus_chapters,
  public.syllabus_topics
to authenticated;

grant select, insert, update, delete on
  public.user_chapter_progress,
  public.user_topic_progress,
  public.user_custom_chapters,
  public.user_custom_topics
to authenticated;

-- ============================================================================
-- 4. SEED OFFICIAL ICAI CA INTERMEDIATE NEW SCHEME SYLLABUS
-- ============================================================================

do $$
declare
  v_version_id uuid;
  v_g1_id uuid;
  v_g2_id uuid;
  v_p1_id uuid;
  v_p2_id uuid;
  v_p3_id uuid;
  v_p4_id uuid;
  v_p5_id uuid;
  v_p6_id uuid;

  v_p2_s1_id uuid;
  v_p2_s2_id uuid;
  v_p3_sa_id uuid;
  v_p3_sb_id uuid;
  v_p6_sa_id uuid;
  v_p6_sb_id uuid;

  v_ch_id uuid;
begin
  insert into public.syllabus_versions (slug, course_name, scheme_name, version_name, effective_from, is_active)
  values (
    'ca-inter-new-scheme-2024',
    'CA Intermediate',
    'New Scheme of Education and Training',
    'ICAI New Scheme (May 2024 Onwards)',
    '2024-05-01',
    true
  )
  on conflict (slug) do update set
    course_name = excluded.course_name,
    scheme_name = excluded.scheme_name,
    version_name = excluded.version_name,
    is_active = excluded.is_active
  returning id into v_version_id;

  -- Groups
  insert into public.syllabus_groups (syllabus_version_id, slug, group_number, name, sort_order)
  values (v_version_id, 'ca-inter-g1', 1, 'Group I', 1)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_g1_id;

  insert into public.syllabus_groups (syllabus_version_id, slug, group_number, name, sort_order)
  values (v_version_id, 'ca-inter-g2', 2, 'Group II', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_g2_id;

  -- Subjects (Papers 1-6)
  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g1_id, 'p1-advanced-accounting', 1, 'Paper 1', 'Advanced Accounting', '#6366f1', 1)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p1_id;

  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g1_id, 'p2-corporate-laws', 2, 'Paper 2', 'Corporate and Other Laws', '#06b6d4', 2)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p2_id;

  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g1_id, 'p3-taxation', 3, 'Paper 3', 'Taxation', '#10b981', 3)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p3_id;

  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g2_id, 'p4-cost-management', 4, 'Paper 4', 'Cost and Management Accounting', '#f59e0b', 4)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p4_id;

  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g2_id, 'p5-auditing-ethics', 5, 'Paper 5', 'Auditing and Ethics', '#ec4899', 5)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p5_id;

  insert into public.syllabus_subjects (group_id, slug, paper_number, code, name, color, sort_order)
  values (v_g2_id, 'p6-fm-sm', 6, 'Paper 6', 'Financial Management and Strategic Management', '#8b5cf6', 6)
  on conflict (slug) do update set name = excluded.name, color = excluded.color, sort_order = excluded.sort_order
  returning id into v_p6_id;

  -- Sections for Paper 2, Paper 3, Paper 6
  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p2_id, 'p2-part-1', 'Part I', 'Company Law and Limited Liability Partnership Law', 1)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p2_s1_id;

  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p2_id, 'p2-part-2', 'Part II', 'Other Laws', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p2_s2_id;

  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p3_id, 'p3-sec-a', 'Section A', 'Income-tax Law', 1)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p3_sa_id;

  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p3_id, 'p3-sec-b', 'Section B', 'Goods and Services Tax (GST)', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p3_sb_id;

  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p6_id, 'p6-sec-a', 'Section A', 'Financial Management', 1)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p6_sa_id;

  insert into public.syllabus_sections (subject_id, slug, code, name, sort_order)
  values (v_p6_id, 'p6-sec-b', 'Section B', 'Strategic Management', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_p6_sb_id;

  -- ==========================================================================
  -- PAPER 1: ADVANCED ACCOUNTING (15 Chapters + Official AS Units)
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p1_id, null, 'p1-ch1', 1, 'Introduction to Accounting Standards', 1),
    (v_p1_id, null, 'p1-ch2', 2, 'Framework for Preparation and Presentation of Financial Statements', 2),
    (v_p1_id, null, 'p1-ch3', 3, 'Applicability of Accounting Standards', 3)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch4', 4, 'Presentation & Disclosures Based Accounting Standards', 4)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch4-u1', 'AS 1: Disclosure of Accounting Policies', 1),
    (v_ch_id, 'p1-ch4-u2', 'AS 3: Cash Flow Statements', 2),
    (v_ch_id, 'p1-ch4-u3', 'AS 17: Segment Reporting', 3),
    (v_ch_id, 'p1-ch4-u4', 'AS 18: Related Party Disclosures', 4),
    (v_ch_id, 'p1-ch4-u5', 'AS 20: Earnings Per Share', 5),
    (v_ch_id, 'p1-ch4-u6', 'AS 24: Discontinuing Operations', 6),
    (v_ch_id, 'p1-ch4-u7', 'AS 25: Interim Financial Reporting', 7)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch5', 5, 'Assets Based Accounting Standards', 5)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch5-u1', 'AS 2: Valuation of Inventories', 1),
    (v_ch_id, 'p1-ch5-u2', 'AS 10: Property, Plant and Equipment', 2),
    (v_ch_id, 'p1-ch5-u3', 'AS 13: Accounting for Investments', 3),
    (v_ch_id, 'p1-ch5-u4', 'AS 16: Borrowing Costs', 4),
    (v_ch_id, 'p1-ch5-u5', 'AS 19: Leases', 5),
    (v_ch_id, 'p1-ch5-u6', 'AS 26: Intangible Assets', 6),
    (v_ch_id, 'p1-ch5-u7', 'AS 28: Impairment of Assets', 7)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch6', 6, 'Liabilities Based Accounting Standards', 6)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch6-u1', 'AS 15: Employee Benefits', 1),
    (v_ch_id, 'p1-ch6-u2', 'AS 29 (Revised): Provisions, Contingent Liabilities and Contingent Assets', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch7', 7, 'Accounting Standards Based on Items Impacting Financial Statement', 7)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch7-u1', 'AS 4: Contingencies and Events Occurring After the Balance Sheet Date', 1),
    (v_ch_id, 'p1-ch7-u2', 'AS 5: Net Profit or Loss for the Period, Prior Period Items and Changes in Accounting Policies', 2),
    (v_ch_id, 'p1-ch7-u3', 'AS 11: The Effects of Changes in Foreign Exchange Rates', 3),
    (v_ch_id, 'p1-ch7-u4', 'AS 22: Accounting for Taxes on Income', 4)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch8', 8, 'Revenue Based Accounting Standards', 8)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch8-u1', 'AS 7: Construction Contracts', 1),
    (v_ch_id, 'p1-ch8-u2', 'AS 9: Revenue Recognition', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch9', 9, 'Other Accounting Standards', 9)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch9-u1', 'AS 12: Accounting for Government Grants', 1),
    (v_ch_id, 'p1-ch9-u2', 'AS 14: Accounting for Amalgamations', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch10', 10, 'Accounting Standards for Consolidated Financial Statements', 10)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch10-u1', 'AS 21: Consolidated Financial Statements', 1),
    (v_ch_id, 'p1-ch10-u2', 'AS 23: Accounting for Investments in Associates in Consolidated Financial Statements', 2),
    (v_ch_id, 'p1-ch10-u3', 'AS 27: Financial Reporting of Interests in Joint Ventures', 3)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p1_id, null, 'p1-ch11', 11, 'Financial Statements of Companies', 11)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p1-ch11-u1', 'Unit 1: Preparation and Presentation of Financial Statements (Schedule III)', 1),
    (v_ch_id, 'p1-ch11-u2', 'Unit 2: Cash Flow Statement', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p1_id, null, 'p1-ch12', 12, 'Buyback of Securities', 12),
    (v_p1_id, null, 'p1-ch13', 13, 'Amalgamation of Companies', 13),
    (v_p1_id, null, 'p1-ch14', 14, 'Internal Reconstruction', 14),
    (v_p1_id, null, 'p1-ch15', 15, 'Accounting for Branches including Foreign Branches', 15)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  -- ==========================================================================
  -- PAPER 2: CORPORATE AND OTHER LAWS (15 Chapters across 2 Parts)
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch1', 1, 'Preliminary', 1),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch2', 2, 'Incorporation of Company and Matters Incidental Thereto', 2),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch3', 3, 'Prospectus and Allotment of Securities', 3),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch4', 4, 'Share Capital and Debentures', 4),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch5', 5, 'Acceptance of Deposits by Companies', 5),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch6', 6, 'Registration of Charges', 6),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch7', 7, 'Management and Administration', 7),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch8', 8, 'Declaration and Payment of Dividend', 8),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch9', 9, 'Accounts of Companies', 9),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch10', 10, 'Audit and Auditors', 10),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch11', 11, 'Companies Incorporated Outside India', 11),
    (v_p2_id, v_p2_s1_id, 'p2-p1-ch12', 12, 'The Limited Liability Partnership Act, 2008', 12),
    (v_p2_id, v_p2_s2_id, 'p2-p2-ch1', 1, 'The General Clauses Act, 1897', 13),
    (v_p2_id, v_p2_s2_id, 'p2-p2-ch2', 2, 'Interpretation of Statutes', 14),
    (v_p2_id, v_p2_s2_id, 'p2-p2-ch3', 3, 'The Foreign Exchange Management Act, 1999', 15)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  -- ==========================================================================
  -- PAPER 3: TAXATION (Section A: Income-tax Law [9 Ch] + Section B: GST [15 Ch])
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p3_id, v_p3_sa_id, 'p3-a-ch1', 1, 'Basic Concepts', 1),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch2', 2, 'Residence and Scope of Total Income', 2)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p3_id, v_p3_sa_id, 'p3-a-ch3', 3, 'Heads of Income', 3)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p3-a-ch3-u1', 'Unit 1: Salaries', 1),
    (v_ch_id, 'p3-a-ch3-u2', 'Unit 2: Income from House Property', 2),
    (v_ch_id, 'p3-a-ch3-u3', 'Unit 3: Profits and Gains of Business or Profession', 3),
    (v_ch_id, 'p3-a-ch3-u4', 'Unit 4: Capital Gains', 4),
    (v_ch_id, 'p3-a-ch3-u5', 'Unit 5: Income from Other Sources', 5)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p3_id, v_p3_sa_id, 'p3-a-ch4', 4, 'Income of Other Persons Included in Total Income of Assessee', 4),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch5', 5, 'Aggregation of Income, Set-Off and Carry Forward of Losses', 5),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch6', 6, 'Deductions from Gross Total Income', 6),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch7', 7, 'Advance Tax, Tax Deduction at Source and Tax Collection at Source', 7),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch8', 8, 'Provisions for Filing Return of Income and Self Assessment', 8),
    (v_p3_id, v_p3_sa_id, 'p3-a-ch9', 9, 'Income Tax Liability – Computation and Optimisation', 9),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch1', 1, 'GST in India – An Introduction', 10),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch2', 2, 'Supply under GST', 11),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch3', 3, 'Charge of GST', 12),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch4', 4, 'Place of Supply', 13),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch5', 5, 'Exemptions from GST', 14),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch6', 6, 'Time of Supply', 15),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch7', 7, 'Value of Supply', 16),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch8', 8, 'Input Tax Credit', 17),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch9', 9, 'Registration', 18),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch10', 10, 'Tax Invoice; Credit and Debit Notes', 19),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch11', 11, 'Accounts and Records', 20),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch12', 12, 'E-Way Bill', 21),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch13', 13, 'Payment of Tax', 22),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch14', 14, 'Tax Deduction at Source and Collection of Tax at Source', 23),
    (v_p3_id, v_p3_sb_id, 'p3-b-ch15', 15, 'Returns', 24)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  -- ==========================================================================
  -- PAPER 4: COST AND MANAGEMENT ACCOUNTING (15 Chapters)
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p4_id, null, 'p4-ch1', 1, 'Introduction to Cost and Management Accounting', 1),
    (v_p4_id, null, 'p4-ch2', 2, 'Material Cost', 2),
    (v_p4_id, null, 'p4-ch3', 3, 'Employee Cost and Direct Expenses', 3),
    (v_p4_id, null, 'p4-ch4', 4, 'Overheads – Absorption Costing Method', 4),
    (v_p4_id, null, 'p4-ch5', 5, 'Activity Based Costing', 5),
    (v_p4_id, null, 'p4-ch6', 6, 'Cost Sheet', 6),
    (v_p4_id, null, 'p4-ch7', 7, 'Cost Accounting Systems', 7),
    (v_p4_id, null, 'p4-ch8', 8, 'Unit & Batch Costing', 8),
    (v_p4_id, null, 'p4-ch9', 9, 'Job Costing', 9),
    (v_p4_id, null, 'p4-ch10', 10, 'Process & Operation Costing', 10),
    (v_p4_id, null, 'p4-ch11', 11, 'Joint Products and By Products', 11),
    (v_p4_id, null, 'p4-ch12', 12, 'Service Costing', 12),
    (v_p4_id, null, 'p4-ch13', 13, 'Standard Costing', 13),
    (v_p4_id, null, 'p4-ch14', 14, 'Marginal Costing', 14),
    (v_p4_id, null, 'p4-ch15', 15, 'Budgets and Budgetary Control', 15)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  -- ==========================================================================
  -- PAPER 5: AUDITING AND ETHICS (11 Chapters)
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p5_id, null, 'p5-ch1', 1, 'Nature, Objective and Scope of Audit', 1),
    (v_p5_id, null, 'p5-ch2', 2, 'Audit Strategy, Audit Planning and Audit Programme', 2),
    (v_p5_id, null, 'p5-ch3', 3, 'Risk Assessment and Internal Control', 3),
    (v_p5_id, null, 'p5-ch4', 4, 'Audit Evidence', 4),
    (v_p5_id, null, 'p5-ch5', 5, 'Audit of Items of Financial Statements', 5),
    (v_p5_id, null, 'p5-ch6', 6, 'Audit Documentation', 6),
    (v_p5_id, null, 'p5-ch7', 7, 'Completion and Review', 7),
    (v_p5_id, null, 'p5-ch8', 8, 'Audit Report', 8),
    (v_p5_id, null, 'p5-ch9', 9, 'Special Features of Audit of Different Type of Entities', 9),
    (v_p5_id, null, 'p5-ch10', 10, 'Audit of Banks', 10),
    (v_p5_id, null, 'p5-ch11', 11, 'Ethics and Terms of Audit Engagements', 11)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  -- ==========================================================================
  -- PAPER 6: FINANCIAL MANAGEMENT & STRATEGIC MANAGEMENT (9 FM + 5 SM Chapters)
  -- ==========================================================================
  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p6_id, v_p6_sa_id, 'p6-a-ch1', 1, 'Scope and Objectives of Financial Management', 1),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch2', 2, 'Types of Financing', 2),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch3', 3, 'Financial Analysis and Planning – Ratio Analysis', 3),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch4', 4, 'Cost of Capital', 4),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch5', 5, 'Financing Decisions – Capital Structure', 5),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch6', 6, 'Financing Decisions – Leverages', 6),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch7', 7, 'Investment Decisions', 7),
    (v_p6_id, v_p6_sa_id, 'p6-a-ch8', 8, 'Dividend Decision', 8)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order)
  values (v_p6_id, v_p6_sa_id, 'p6-a-ch9', 9, 'Management of Working Capital', 9)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order
  returning id into v_ch_id;
  insert into public.syllabus_topics (chapter_id, slug, name, sort_order) values
    (v_ch_id, 'p6-a-ch9-u1', 'Unit I: Introduction to Working Capital Management', 1),
    (v_ch_id, 'p6-a-ch9-u2', 'Unit II: Treasury and Cash Management', 2),
    (v_ch_id, 'p6-a-ch9-u3', 'Unit III: Management of Inventory', 3),
    (v_ch_id, 'p6-a-ch9-u4', 'Unit IV: Management of Receivables', 4),
    (v_ch_id, 'p6-a-ch9-u5', 'Unit V: Management of Payables (Creditors)', 5),
    (v_ch_id, 'p6-a-ch9-u6', 'Unit VI: Financing of Working Capital', 6)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;

  insert into public.syllabus_chapters (subject_id, section_id, slug, chapter_number, name, sort_order) values
    (v_p6_id, v_p6_sb_id, 'p6-b-ch1', 1, 'Introduction to Strategic Management', 10),
    (v_p6_id, v_p6_sb_id, 'p6-b-ch2', 2, 'Strategic Analysis: External Environment', 11),
    (v_p6_id, v_p6_sb_id, 'p6-b-ch3', 3, 'Strategic Analysis: Internal Environment', 12),
    (v_p6_id, v_p6_sb_id, 'p6-b-ch4', 4, 'Strategic Choices', 13),
    (v_p6_id, v_p6_sb_id, 'p6-b-ch5', 5, 'Strategy Implementation and Evaluation', 14)
  on conflict (slug) do update set name = excluded.name, sort_order = excluded.sort_order;
end $$;
