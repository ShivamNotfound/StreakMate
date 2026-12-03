-- Phase III: Smart Revision Planner, Daily Task Management & Configurable Streaks
-- Safe and idempotent to run in Supabase SQL Editor after 001, 002, and 003.

-- ============================================================================
-- 1. SMART REVISION PLANNER (Revision Cycles & Spaced Repetition Tasks)
-- ============================================================================

-- Replace unused Phase I revision_tasks placeholder with cycle-aware schema
drop table if exists public.revision_tasks cascade;
drop table if exists public.revision_cycles cascade;

create table public.revision_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid references public.syllabus_chapters(id) on delete cascade,
  custom_chapter_id uuid references public.user_custom_chapters(id) on delete cascade,
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  cycle_number integer not null default 1 check (cycle_number >= 1),
  completed_local_date date not null,
  completed_at timestamptz not null default now(),
  is_current boolean not null default true,
  created_at timestamptz not null default now(),
  constraint revision_cycles_chapter_xor check (
    (chapter_id is not null and custom_chapter_id is null)
    or (chapter_id is null and custom_chapter_id is not null)
  )
);

-- Enforce at most one current active cycle per chapter per user
create unique index revision_cycles_current_template_idx
  on public.revision_cycles (user_id, chapter_id)
  where is_current = true and chapter_id is not null;

create unique index revision_cycles_current_custom_idx
  on public.revision_cycles (user_id, custom_chapter_id)
  where is_current = true and custom_chapter_id is not null;

create index revision_cycles_user_idx
  on public.revision_cycles (user_id, completed_at desc);

create table public.revision_tasks (
  id uuid primary key default gen_random_uuid(),
  revision_cycle_id uuid not null references public.revision_cycles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  chapter_id uuid references public.syllabus_chapters(id) on delete cascade,
  custom_chapter_id uuid references public.user_custom_chapters(id) on delete cascade,
  subject_id uuid not null references public.syllabus_subjects(id) on delete cascade,
  revision_number integer not null check (revision_number between 1 and 4),
  interval_days integer not null check (interval_days in (1, 3, 7, 21)),
  due_date date not null,
  original_due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  reschedule_count integer not null default 0 check (reschedule_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint revision_tasks_cycle_rev_unique unique (revision_cycle_id, revision_number),
  constraint revision_tasks_chapter_xor check (
    (chapter_id is not null and custom_chapter_id is null)
    or (chapter_id is null and custom_chapter_id is not null)
  )
);

create index revision_tasks_user_due_idx
  on public.revision_tasks (user_id, status, due_date asc);

create index revision_tasks_cycle_idx
  on public.revision_tasks (revision_cycle_id, revision_number asc);

drop trigger if exists revision_tasks_set_updated_at on public.revision_tasks;
create trigger revision_tasks_set_updated_at
  before update on public.revision_tasks
  for each row execute function public.set_updated_at();

-- Atomic revision scheduling RPC: creates cycle + 4 tasks (+1, +3, +7, +21) only if no current cycle exists
create or replace function public.schedule_revision_cycle(
  p_chapter_id uuid,
  p_custom_chapter_id uuid,
  p_subject_id uuid,
  p_local_date date
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_cycle_id uuid;
  v_next_cycle_number integer;
  v_cycle_id uuid;
begin
  if v_user_id is null or not public.is_approved_member(v_user_id) then
    raise exception 'Unauthorized';
  end if;

  if (p_chapter_id is null and p_custom_chapter_id is null)
     or (p_chapter_id is not null and p_custom_chapter_id is not null) then
    raise exception 'Exactly one of chapter_id or custom_chapter_id must be provided';
  end if;

  if p_custom_chapter_id is not null then
    if not exists (
      select 1 from public.user_custom_chapters c
      where c.id = p_custom_chapter_id and c.user_id = v_user_id
    ) then
      raise exception 'Custom chapter not found';
    end if;
  end if;

  -- Serialize per user to eliminate duplicate cycle creation on rapid double-clicks
  perform pg_advisory_xact_lock(hashtext(v_user_id::text || ':' || coalesce(p_chapter_id, p_custom_chapter_id)::text));

  select id into v_existing_cycle_id
  from public.revision_cycles
  where user_id = v_user_id
    and is_current = true
    and (
      (p_chapter_id is not null and chapter_id = p_chapter_id)
      or (p_custom_chapter_id is not null and custom_chapter_id = p_custom_chapter_id)
    )
  limit 1;

  if v_existing_cycle_id is not null then
    return v_existing_cycle_id;
  end if;

  select coalesce(max(cycle_number), 0) + 1 into v_next_cycle_number
  from public.revision_cycles
  where user_id = v_user_id
    and (
      (p_chapter_id is not null and chapter_id = p_chapter_id)
      or (p_custom_chapter_id is not null and custom_chapter_id = p_custom_chapter_id)
    );

  insert into public.revision_cycles (
    user_id,
    chapter_id,
    custom_chapter_id,
    subject_id,
    cycle_number,
    completed_local_date,
    completed_at,
    is_current
  ) values (
    v_user_id,
    p_chapter_id,
    p_custom_chapter_id,
    p_subject_id,
    v_next_cycle_number,
    p_local_date,
    now(),
    true
  )
  returning id into v_cycle_id;

  insert into public.revision_tasks (
    revision_cycle_id,
    user_id,
    chapter_id,
    custom_chapter_id,
    subject_id,
    revision_number,
    interval_days,
    due_date,
    original_due_date,
    status
  ) values
    (v_cycle_id, v_user_id, p_chapter_id, p_custom_chapter_id, p_subject_id, 1, 1, p_local_date + 1, p_local_date + 1, 'pending'),
    (v_cycle_id, v_user_id, p_chapter_id, p_custom_chapter_id, p_subject_id, 2, 3, p_local_date + 3, p_local_date + 3, 'pending'),
    (v_cycle_id, v_user_id, p_chapter_id, p_custom_chapter_id, p_subject_id, 3, 7, p_local_date + 7, p_local_date + 7, 'pending'),
    (v_cycle_id, v_user_id, p_chapter_id, p_custom_chapter_id, p_subject_id, 4, 21, p_local_date + 21, p_local_date + 21, 'pending');

  return v_cycle_id;
end;
$$;

-- Close active revision cycle when chapter is explicitly reset (preserves all revision history)
create or replace function public.close_current_revision_cycle(
  p_chapter_id uuid,
  p_custom_chapter_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.is_approved_member(v_user_id) then
    raise exception 'Unauthorized';
  end if;

  update public.revision_cycles
  set is_current = false
  where user_id = v_user_id
    and is_current = true
    and (
      (p_chapter_id is not null and chapter_id = p_chapter_id)
      or (p_custom_chapter_id is not null and custom_chapter_id = p_custom_chapter_id)
    );
end;
$$;

-- ============================================================================
-- 2. DAILY TASK MANAGEMENT
-- ============================================================================

create table if not exists public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  syllabus_subject_id uuid references public.syllabus_subjects(id) on delete set null,
  chapter_id uuid references public.syllabus_chapters(id) on delete set null,
  custom_chapter_id uuid references public.user_custom_chapters(id) on delete set null,
  due_date date not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists daily_tasks_user_due_idx
  on public.daily_tasks (user_id, due_date asc, status);

create index if not exists daily_tasks_user_subject_idx
  on public.daily_tasks (user_id, syllabus_subject_id);

drop trigger if exists daily_tasks_set_updated_at on public.daily_tasks;
create trigger daily_tasks_set_updated_at
  before update on public.daily_tasks
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. CONFIGURABLE STREAKS & MIDNIGHT-SAFE TIMEZONE ACTIVITY AGGREGATION
-- ============================================================================

alter table public.profiles
  add column if not exists minimum_study_session_minutes integer not null default 15
    check (minimum_study_session_minutes between 1 and 240);

alter table public.daily_activity
  add column if not exists max_session_seconds integer not null default 0
    check (max_session_seconds >= 0);

create or replace function public.recompute_user_daily_activity(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text := 'UTC';
  v_min_seconds integer := 900;
  v_sess record;
  v_start_date date;
  v_end_date date;
  v_cur_date date;
  v_next_date date;
  v_day_start timestamptz;
  v_day_end timestamptz;
  v_seg_start timestamptz;
  v_seg_end timestamptz;
  v_wall_seconds double precision;
  v_overlap_seconds double precision;
  v_segment_seconds integer;
  v_is_meaningful integer;
begin
  select
    coalesce(nullif(trim(p.timezone), ''), 'UTC'),
    greatest(1, coalesce(p.minimum_study_session_minutes, 15)) * 60
  into v_tz, v_min_seconds
  from public.profiles p
  where p.id = p_user_id;

  if not found then
    v_tz := 'UTC';
    v_min_seconds := 900;
  end if;

  -- Guard against invalid IANA timezone names
  begin
    perform timezone(v_tz, now());
  exception when others then
    v_tz := 'UTC';
  end;

  delete from public.daily_activity
  where user_id = p_user_id;

  for v_sess in
    select
      s.id,
      s.started_at,
      s.ended_at,
      greatest(0, coalesce(s.duration_seconds, 0)) as duration_seconds
    from public.study_sessions s
    where s.user_id = p_user_id
      and s.duration_seconds > 0
  loop
    v_start_date := (timezone(v_tz, v_sess.started_at))::date;
    v_end_date := (timezone(v_tz, v_sess.ended_at))::date;
    v_wall_seconds := date_part('epoch', v_sess.ended_at - v_sess.started_at);

    if v_start_date >= v_end_date or v_wall_seconds <= 0 then
      v_end_date := v_start_date;
    end if;

    v_cur_date := v_start_date;
    while v_cur_date <= v_end_date loop
      if v_start_date = v_end_date or v_wall_seconds <= 0 then
        v_segment_seconds := v_sess.duration_seconds;
      else
        v_next_date := v_cur_date + 1;
        v_day_start := timezone(v_tz, v_cur_date::timestamp);
        v_day_end := timezone(v_tz, v_next_date::timestamp);

        if v_sess.started_at > v_day_start then
          v_seg_start := v_sess.started_at;
        else
          v_seg_start := v_day_start;
        end if;

        if v_sess.ended_at < v_day_end then
          v_seg_end := v_sess.ended_at;
        else
          v_seg_end := v_day_end;
        end if;

        v_overlap_seconds := date_part('epoch', v_seg_end - v_seg_start);

        if v_overlap_seconds > 0 then
          v_segment_seconds := greatest(
            1,
            round((v_sess.duration_seconds::numeric) * ((v_overlap_seconds::numeric) / (v_wall_seconds::numeric)))::integer
          );
        else
          v_segment_seconds := 0;
        end if;
      end if;

      if v_segment_seconds > 0 then
        if v_segment_seconds >= v_min_seconds then
          v_is_meaningful := 1;
        else
          v_is_meaningful := 0;
        end if;

        insert into public.daily_activity (
          user_id,
          activity_date,
          focused_seconds,
          sessions_count,
          meaningful_sessions_count,
          max_session_seconds,
          updated_at
        )
        values (
          p_user_id,
          v_cur_date,
          v_segment_seconds,
          1,
          v_is_meaningful,
          v_segment_seconds,
          now()
        )
        on conflict (user_id, activity_date) do update
        set
          focused_seconds = public.daily_activity.focused_seconds + excluded.focused_seconds,
          sessions_count = public.daily_activity.sessions_count + excluded.sessions_count,
          meaningful_sessions_count = public.daily_activity.meaningful_sessions_count + excluded.meaningful_sessions_count,
          max_session_seconds = greatest(public.daily_activity.max_session_seconds, excluded.max_session_seconds),
          updated_at = now();
      end if;

      v_cur_date := v_cur_date + 1;
    end loop;
  end loop;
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
    perform public.recompute_user_daily_activity(old.user_id);
    return old;
  elsif tg_op = 'UPDATE' then
    if old.user_id is distinct from new.user_id then
      perform public.recompute_user_daily_activity(old.user_id);
    end if;
    perform public.recompute_user_daily_activity(new.user_id);
    return new;
  else
    perform public.recompute_user_daily_activity(new.user_id);
    return new;
  end if;
end;
$$;

drop trigger if exists sync_daily_activity_after_session on public.study_sessions;
create trigger sync_daily_activity_after_session
  after insert or update or delete on public.study_sessions
  for each row execute function public.sync_daily_activity_from_session();

create or replace function public.sync_daily_activity_on_profile_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.timezone is distinct from old.timezone
     or new.minimum_study_session_minutes is distinct from old.minimum_study_session_minutes then
    perform public.recompute_user_daily_activity(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists sync_daily_activity_after_profile_settings on public.profiles;
create trigger sync_daily_activity_after_profile_settings
  after update of timezone, minimum_study_session_minutes on public.profiles
  for each row execute function public.sync_daily_activity_on_profile_settings();

-- Backfill existing users' daily_activity using the updated midnight-safe & threshold-aware aggregator
do $$
declare
  r record;
begin
  for r in select id from public.profiles loop
    perform public.recompute_user_daily_activity(r.id);
  end loop;
end $$;

-- ============================================================================
-- 4. RLS POLICIES & GRANTS FOR PHASE III TABLES
-- ============================================================================

alter table public.revision_cycles enable row level security;
alter table public.revision_tasks enable row level security;
alter table public.daily_tasks enable row level security;

drop policy if exists "Users manage own revision cycles" on public.revision_cycles;
create policy "Users manage own revision cycles"
  on public.revision_cycles for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (auth.uid() = user_id and public.is_approved_member(auth.uid()));

drop policy if exists "Users manage own revision tasks" on public.revision_tasks;
create policy "Users manage own revision tasks"
  on public.revision_tasks for all
  using (auth.uid() = user_id and public.is_approved_member(auth.uid()))
  with check (auth.uid() = user_id and public.is_approved_member(auth.uid()));

drop policy if exists "Users manage own daily tasks" on public.daily_tasks;
create policy "Users manage own daily tasks"
  on public.daily_tasks for all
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
    and (
      custom_chapter_id is null
      or exists (
        select 1 from public.user_custom_chapters cc
        where cc.id = custom_chapter_id and cc.user_id = auth.uid()
      )
    )
  );

grant select, insert, update, delete on
  public.revision_cycles,
  public.revision_tasks,
  public.daily_tasks
to authenticated;

grant execute on function public.schedule_revision_cycle(uuid, uuid, uuid, date) to authenticated;
grant execute on function public.close_current_revision_cycle(uuid, uuid) to authenticated;
revoke all on function public.recompute_user_daily_activity(uuid) from public, anon, authenticated;
