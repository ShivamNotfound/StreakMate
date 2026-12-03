-- StreakMate Initial Relational Database Schema & Row Level Security
-- Safe to run in Supabase SQL Editor on a fresh project.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. PROFILES & PRIVATE GROUP INVITES
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text not null check (char_length(trim(username)) between 2 and 32),
  full_name text,
  avatar_url text,
  timezone text not null default 'UTC',
  role text not null default 'member' check (role in ('admin', 'member')),
  access_status text not null default 'approved' check (access_status in ('pending', 'approved', 'revoked')),
  daily_goal_minutes integer not null default 120 check (daily_goal_minutes between 15 and 1440),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create table if not exists public.group_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (position('@' in email) > 1),
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists group_invites_email_lower_idx
  on public.group_invites (lower(email));

-- ============================================================================
-- 2. SYLLABUS ENTITIES (Subject -> Chapters -> Optional Subtopics)
-- ============================================================================

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  color text not null default '#6366f1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  description text,
  target_hours numeric(6,2) not null default 0 check (target_hours >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subjects_user_sort_idx
  on public.subjects (user_id, sort_order, created_at);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chapters_subject_sort_idx
  on public.chapters (subject_id, sort_order, created_at);

create index if not exists chapters_user_status_idx
  on public.chapters (user_id, status);

create table if not exists public.subtopics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'completed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subtopics_chapter_sort_idx
  on public.subtopics (chapter_id, sort_order, created_at);

create index if not exists subtopics_user_idx
  on public.subtopics (user_id);

-- ============================================================================
-- 3. STUDY SESSIONS & DAILY ACTIVITY
-- ============================================================================

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds > 0 and duration_seconds <= 86400),
  planned_seconds integer check (planned_seconds is null or planned_seconds > 0),
  mode text not null default 'pomodoro_25' check (mode in ('pomodoro_25', 'pomodoro_50', 'custom', 'stopwatch')),
  local_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint study_sessions_time_order check (ended_at >= started_at)
);

create index if not exists study_sessions_user_local_date_idx
  on public.study_sessions (user_id, local_date desc);

create index if not exists study_sessions_user_started_idx
  on public.study_sessions (user_id, started_at desc);

create index if not exists study_sessions_user_subject_idx
  on public.study_sessions (user_id, subject_id);

create table if not exists public.daily_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_date date not null,
  focused_seconds integer not null default 0 check (focused_seconds >= 0),
  sessions_count integer not null default 0 check (sessions_count >= 0),
  meaningful_sessions_count integer not null default 0 check (meaningful_sessions_count >= 0),
  updated_at timestamptz not null default now(),
  constraint daily_activity_user_date_unique unique (user_id, activity_date)
);

create index if not exists daily_activity_user_date_idx
  on public.daily_activity (user_id, activity_date desc);

-- ============================================================================
-- 4. TASKS, SPACED-REPETITION REVISIONS & EXAMS
-- ============================================================================

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text,
  due_date date,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  is_completed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_user_due_idx
  on public.tasks (user_id, due_date, is_completed);

create table if not exists public.revision_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  interval_day integer not null check (interval_day in (1, 3, 7, 21)),
  scheduled_date date not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  reschedule_count integer not null default 0 check (reschedule_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint revision_tasks_chapter_interval_unique unique (chapter_id, interval_day)
);

create index if not exists revision_tasks_user_schedule_idx
  on public.revision_tasks (user_id, scheduled_date, status);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 120),
  exam_date date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists exams_user_date_idx
  on public.exams (user_id, exam_date asc);

-- ============================================================================
-- 5. SECURITY HELPERS & TRIGGERS
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_approved_member(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = uid
      and access_status = 'approved'
  );
$$;

create or replace function public.is_admin(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = uid
      and role = 'admin'
      and access_status = 'approved'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_count integer;
  v_invite record;
  v_role text := 'member';
  v_status text := 'approved';
  v_base_username text;
  v_username text;
  v_timezone text;
  v_full_name text;
begin
  -- Serialize first-admin bootstrap check so concurrent signups cannot both become admin
  perform pg_advisory_xact_lock(918273645);

  select count(*) into v_profile_count from public.profiles;

  if v_profile_count = 0 then
    v_role := 'admin';
  else
    select * into v_invite
    from public.group_invites
    where lower(email) = lower(coalesce(new.email, ''))
    limit 1;

    if found then
      v_role := v_invite.role;
      delete from public.group_invites where id = v_invite.id;
    end if;
  end if;

  v_base_username := coalesce(
    nullif(trim(new.raw_user_meta_data->>'username'), ''),
    nullif(regexp_replace(split_part(coalesce(new.email, 'user'), '@', 1), '[^a-zA-Z0-9._-]', '', 'g'), ''),
    'scholar'
  );
  v_base_username := left(v_base_username, 24);
  if char_length(v_base_username) < 2 then
    v_base_username := 'scholar';
  end if;

  v_username := v_base_username;
  if exists (select 1 from public.profiles where lower(username) = lower(v_username)) then
    v_username := left(v_base_username, 19) || '_' || substr(replace(new.id::text, '-', ''), 1, 4);
  end if;

  v_timezone := coalesce(nullif(trim(new.raw_user_meta_data->>'timezone'), ''), 'UTC');
  v_full_name := nullif(trim(new.raw_user_meta_data->>'full_name'), '');

  insert into public.profiles (
    id,
    email,
    username,
    full_name,
    timezone,
    role,
    access_status
  ) values (
    new.id,
    coalesce(new.email, ''),
    v_username,
    v_full_name,
    v_timezone,
    v_role,
    v_status
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.guard_profile_privilege_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_other_admin_exists boolean;
begin
  -- Allow direct postgres/service maintenance outside user session context
  if v_actor is null then
    return new;
  end if;

  if (new.role is distinct from old.role or new.access_status is distinct from old.access_status) then
    if not public.is_admin(v_actor) then
      raise exception 'Only approved administrators can change role or access status';
    end if;

    -- Prevent the last active admin from revoking or demoting themselves
    if old.id = v_actor and (new.role <> 'admin' or new.access_status <> 'approved') then
      select exists (
        select 1 from public.profiles
        where id <> v_actor and role = 'admin' and access_status = 'approved'
      ) into v_other_admin_exists;

      if not v_other_admin_exists then
        raise exception 'Cannot demote or revoke the only active administrator';
      end if;
    end if;
  end if;

  if new.email is distinct from old.email and not public.is_admin(v_actor) then
    raise exception 'Email cannot be changed directly on profile';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profiles_before_update on public.profiles;
create trigger guard_profiles_before_update
  before update on public.profiles
  for each row execute function public.guard_profile_privilege_columns();

create or replace function public.recompute_daily_activity_for(p_user_id uuid, p_local_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_focused integer;
  v_total_count integer;
  v_meaningful_count integer;
begin
  select
    coalesce(sum(duration_seconds), 0)::integer,
    count(*)::integer,
    count(*) filter (where duration_seconds >= 60)::integer
  into v_focused, v_total_count, v_meaningful_count
  from public.study_sessions
  where user_id = p_user_id
    and local_date = p_local_date;

  if v_total_count = 0 then
    delete from public.daily_activity
    where user_id = p_user_id
      and activity_date = p_local_date;
  else
    insert into public.daily_activity (
      user_id,
      activity_date,
      focused_seconds,
      sessions_count,
      meaningful_sessions_count,
      updated_at
    ) values (
      p_user_id,
      p_local_date,
      v_focused,
      v_total_count,
      v_meaningful_count,
      now()
    )
    on conflict (user_id, activity_date) do update
    set focused_seconds = excluded.focused_seconds,
        sessions_count = excluded.sessions_count,
        meaningful_sessions_count = excluded.meaningful_sessions_count,
        updated_at = now();
  end if;
end;
$$;

create or replace function public.sync_daily_activity_from_session()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recompute_daily_activity_for(old.user_id, old.local_date);
    return old;
  elsif tg_op = 'UPDATE' then
    if old.user_id is distinct from new.user_id or old.local_date is distinct from new.local_date then
      perform public.recompute_daily_activity_for(old.user_id, old.local_date);
    end if;
    perform public.recompute_daily_activity_for(new.user_id, new.local_date);
    return new;
  else
    perform public.recompute_daily_activity_for(new.user_id, new.local_date);
    return new;
  end if;
end;
$$;

drop trigger if exists sync_daily_activity_after_session on public.study_sessions;
create trigger sync_daily_activity_after_session
  after insert or update or delete on public.study_sessions
  for each row execute function public.sync_daily_activity_from_session();

-- Updated_at triggers
drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists subjects_set_updated_at on public.subjects;
create trigger subjects_set_updated_at before update on public.subjects
  for each row execute function public.set_updated_at();

drop trigger if exists chapters_set_updated_at on public.chapters;
create trigger chapters_set_updated_at before update on public.chapters
  for each row execute function public.set_updated_at();

drop trigger if exists subtopics_set_updated_at on public.subtopics;
create trigger subtopics_set_updated_at before update on public.subtopics
  for each row execute function public.set_updated_at();

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists revision_tasks_set_updated_at on public.revision_tasks;
create trigger revision_tasks_set_updated_at before update on public.revision_tasks
  for each row execute function public.set_updated_at();

drop trigger if exists exams_set_updated_at on public.exams;
create trigger exams_set_updated_at before update on public.exams
  for each row execute function public.set_updated_at();

-- Private leaderboard RPC (exposes only username, avatar_url, and aggregated study hours to approved members)
create or replace function public.get_private_leaderboard(
  p_week_start date,
  p_month_start date
)
returns table (
  user_id uuid,
  username text,
  avatar_url text,
  weekly_seconds bigint,
  monthly_seconds bigint,
  total_seconds bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_approved_member(auth.uid()) then
    raise exception 'Access denied: approved membership required';
  end if;

  return query
  select
    p.id as user_id,
    p.username,
    p.avatar_url,
    coalesce(sum(da.focused_seconds) filter (where da.activity_date >= p_week_start), 0)::bigint as weekly_seconds,
    coalesce(sum(da.focused_seconds) filter (where da.activity_date >= p_month_start), 0)::bigint as monthly_seconds,
    coalesce(sum(da.focused_seconds), 0)::bigint as total_seconds
  from public.profiles p
  left join public.daily_activity da on da.user_id = p.id
  where p.access_status = 'approved'
  group by p.id, p.username, p.avatar_url
  order by weekly_seconds desc, monthly_seconds desc, p.username asc;
end;
$$;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.group_invites enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.subtopics enable row level security;
alter table public.study_sessions enable row level security;
alter table public.daily_activity enable row level security;
alter table public.tasks enable row level security;
alter table public.revision_tasks enable row level security;
alter table public.exams enable row level security;

-- PROFILES
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin(auth.uid()));

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin(auth.uid()))
  with check (auth.uid() = id or public.is_admin(auth.uid()));

create or replace function public.guard_profile_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    return new;
  end if;

  new.id := v_actor;
  new.role := 'member';
  new.access_status := 'approved';
  return new;
end;
$$;

drop trigger if exists guard_profiles_before_insert on public.profiles;
create trigger guard_profiles_before_insert
  before insert on public.profiles
  for each row execute function public.guard_profile_before_insert();

-- GROUP INVITES (Admins only)
drop policy if exists "Admins manage group invites" on public.group_invites;
create policy "Admins manage group invites"
  on public.group_invites for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- SUBJECTS
drop policy if exists "Approved users manage own subjects" on public.subjects;
create policy "Approved users manage own subjects"
  on public.subjects for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (auth.uid() = user_id and public.is_approved_member(auth.uid()));

-- CHAPTERS (also verify subject belongs to user)
drop policy if exists "Approved users manage own chapters" on public.chapters;
create policy "Approved users manage own chapters"
  on public.chapters for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

-- SUBTOPICS (also verify chapter belongs to user)
drop policy if exists "Approved users manage own subtopics" on public.subtopics;
create policy "Approved users manage own subtopics"
  on public.subtopics for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and exists (
      select 1 from public.chapters c
      where c.id = chapter_id and c.user_id = auth.uid()
    )
  );

-- STUDY SESSIONS (verify optional subject belongs to user)
drop policy if exists "Approved users manage own study sessions" on public.study_sessions;
create policy "Approved users manage own study sessions"
  on public.study_sessions for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and (
      subject_id is null
      or exists (
        select 1 from public.subjects s
        where s.id = subject_id and s.user_id = auth.uid()
      )
    )
  );

-- DAILY ACTIVITY (read-only for owner; mutations occur via trigger)
drop policy if exists "Approved users view own daily activity" on public.daily_activity;
create policy "Approved users view own daily activity"
  on public.daily_activity for select
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()));

-- TASKS
drop policy if exists "Approved users manage own tasks" on public.tasks;
create policy "Approved users manage own tasks"
  on public.tasks for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and (
      subject_id is null
      or exists (
        select 1 from public.subjects s
        where s.id = subject_id and s.user_id = auth.uid()
      )
    )
  );

-- REVISION TASKS
drop policy if exists "Approved users manage own revision tasks" on public.revision_tasks;
create policy "Approved users manage own revision tasks"
  on public.revision_tasks for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and exists (
      select 1 from public.chapters c
      where c.id = chapter_id and c.user_id = auth.uid()
    )
    and exists (
      select 1 from public.subjects s
      where s.id = subject_id and s.user_id = auth.uid()
    )
  );

-- EXAMS
drop policy if exists "Approved users manage own exams" on public.exams;
create policy "Approved users manage own exams"
  on public.exams for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (
    auth.uid() = user_id
    and public.is_approved_member(auth.uid())
    and (
      subject_id is null
      or exists (
        select 1 from public.subjects s
        where s.id = subject_id and s.user_id = auth.uid()
      )
    )
  );

-- ============================================================================
-- 7. AVATAR STORAGE BUCKET & POLICIES
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_approved_member(auth.uid())
  );

drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_approved_member(auth.uid())
  );

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
    and public.is_approved_member(auth.uid())
  );

-- ============================================================================
-- 8. API ROLE GRANTS
-- ============================================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.subjects,
  public.chapters,
  public.subtopics,
  public.study_sessions,
  public.tasks,
  public.revision_tasks,
  public.exams,
  public.group_invites
to authenticated;
grant select on public.daily_activity to authenticated;

grant execute on function public.is_approved_member(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.get_private_leaderboard(date, date) to authenticated;
