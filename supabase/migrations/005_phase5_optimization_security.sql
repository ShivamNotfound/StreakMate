-- Phase V: Production Readiness, Database Optimization & Security Hardening
-- Safe and idempotent to run in Supabase SQL Editor after 001, 002, 003, and 004.
-- Note: Phase IV (Analytics, Leaderboard, Exam Countdown) is intentionally skipped.

-- ============================================================================
-- 1. TARGETED INDEXES FOR FREQUENTLY QUERIED COLUMNS
-- ============================================================================

create index if not exists study_sessions_user_window_idx
  on public.study_sessions (user_id, started_at, ended_at);

create index if not exists daily_activity_user_summary_idx
  on public.daily_activity (user_id, activity_date desc)
  include (focused_seconds, sessions_count, meaningful_sessions_count, max_session_seconds);

create index if not exists revision_tasks_user_subject_idx
  on public.revision_tasks (user_id, subject_id, status);

create index if not exists revision_tasks_user_chapter_idx
  on public.revision_tasks (user_id, chapter_id)
  where chapter_id is not null;

create index if not exists revision_tasks_user_custom_ch_idx
  on public.revision_tasks (user_id, custom_chapter_id)
  where custom_chapter_id is not null;

create index if not exists daily_tasks_user_status_completed_idx
  on public.daily_tasks (user_id, status, completed_at desc);

create index if not exists user_custom_topics_user_custom_ch_idx
  on public.user_custom_topics (user_id, custom_chapter_id)
  where custom_chapter_id is not null;

-- ============================================================================
-- 2. INCREMENTAL DAILY ACTIVITY AGGREGATION (AVOIDS FULL-HISTORY SCANS)
-- ============================================================================

create or replace function public.recompute_user_daily_activity_range(
  p_user_id uuid,
  p_range_start date,
  p_range_end date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tz text := 'UTC';
  v_min_seconds integer := 900;
  v_win_start timestamptz;
  v_win_end timestamptz;
  v_sess record;
  v_start_date date;
  v_end_date date;
  v_loop_start date;
  v_loop_end date;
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
  if p_user_id is null or p_range_start is null or p_range_end is null then
    return;
  end if;

  if p_range_end < p_range_start then
    return;
  end if;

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

  v_win_start := timezone(v_tz, p_range_start::timestamp);
  v_win_end := timezone(v_tz, (p_range_end + 1)::timestamp);

  delete from public.daily_activity
  where user_id = p_user_id
    and activity_date between p_range_start and p_range_end;

  for v_sess in
    select
      s.id,
      s.started_at,
      s.ended_at,
      greatest(0, coalesce(s.duration_seconds, 0)) as duration_seconds
    from public.study_sessions s
    where s.user_id = p_user_id
      and s.duration_seconds > 0
      and s.ended_at >= v_win_start
      and s.started_at < v_win_end
  loop
    v_start_date := (timezone(v_tz, v_sess.started_at))::date;
    v_end_date := (timezone(v_tz, v_sess.ended_at))::date;
    v_wall_seconds := date_part('epoch', v_sess.ended_at - v_sess.started_at);

    if v_start_date >= v_end_date or v_wall_seconds <= 0 then
      if v_start_date between p_range_start and p_range_end then
        v_loop_start := v_start_date;
        v_loop_end := v_start_date;
      else
        continue;
      end if;
    else
      v_loop_start := greatest(v_start_date, p_range_start);
      v_loop_end := least(v_end_date, p_range_end);
    end if;

    v_cur_date := v_loop_start;
    while v_cur_date <= v_loop_end loop
      if v_start_date >= v_end_date or v_wall_seconds <= 0 then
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
declare
  v_tz text := 'UTC';
  v_old_start date;
  v_old_end date;
  v_new_start date;
  v_new_end date;
begin
  if tg_op = 'DELETE' then
    select coalesce(nullif(trim(p.timezone), ''), 'UTC')
    into v_tz
    from public.profiles p
    where p.id = old.user_id;

    v_tz := coalesce(v_tz, 'UTC');
    begin
      perform timezone(v_tz, now());
    exception when others then
      v_tz := 'UTC';
    end;

    v_old_start := (timezone(v_tz, old.started_at))::date;
    v_old_end := greatest(v_old_start, (timezone(v_tz, old.ended_at))::date);
    perform public.recompute_user_daily_activity_range(old.user_id, v_old_start, v_old_end);
    return old;
  elsif tg_op = 'UPDATE' then
    if old.user_id is distinct from new.user_id then
      select coalesce(nullif(trim(p.timezone), ''), 'UTC')
      into v_tz
      from public.profiles p
      where p.id = old.user_id;
      v_tz := coalesce(v_tz, 'UTC');
      begin perform timezone(v_tz, now()); exception when others then v_tz := 'UTC'; end;
      v_old_start := (timezone(v_tz, old.started_at))::date;
      v_old_end := greatest(v_old_start, (timezone(v_tz, old.ended_at))::date);
      perform public.recompute_user_daily_activity_range(old.user_id, v_old_start, v_old_end);
    end if;

    select coalesce(nullif(trim(p.timezone), ''), 'UTC')
    into v_tz
    from public.profiles p
    where p.id = new.user_id;
    v_tz := coalesce(v_tz, 'UTC');
    begin perform timezone(v_tz, now()); exception when others then v_tz := 'UTC'; end;

    v_new_start := (timezone(v_tz, new.started_at))::date;
    v_new_end := greatest(v_new_start, (timezone(v_tz, new.ended_at))::date);

    if old.user_id is not distinct from new.user_id then
      v_old_start := (timezone(v_tz, old.started_at))::date;
      v_old_end := greatest(v_old_start, (timezone(v_tz, old.ended_at))::date);
      perform public.recompute_user_daily_activity_range(
        new.user_id,
        least(v_old_start, v_new_start),
        greatest(v_old_end, v_new_end)
      );
    else
      perform public.recompute_user_daily_activity_range(new.user_id, v_new_start, v_new_end);
    end if;
    return new;
  else
    select coalesce(nullif(trim(p.timezone), ''), 'UTC')
    into v_tz
    from public.profiles p
    where p.id = new.user_id;
    v_tz := coalesce(v_tz, 'UTC');
    begin perform timezone(v_tz, now()); exception when others then v_tz := 'UTC'; end;

    v_new_start := (timezone(v_tz, new.started_at))::date;
    v_new_end := greatest(v_new_start, (timezone(v_tz, new.ended_at))::date);
    perform public.recompute_user_daily_activity_range(new.user_id, v_new_start, v_new_end);
    return new;
  end if;
end;
$$;

-- ============================================================================
-- 3. LIGHTWEIGHT DASHBOARD SUMMARY RPC (ELIMINATES UNBOUNDED HISTORY SCANS)
-- ============================================================================

create or replace function public.get_user_activity_summary(p_today_date date default null)
returns table (
  today_seconds integer,
  total_seconds bigint,
  total_sessions_count integer,
  current_streak integer,
  longest_streak integer,
  total_productive_days integer,
  studied_today boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_tz text := 'UTC';
  v_min_seconds integer := 900;
  v_today date;
begin
  if v_user_id is null or not public.is_approved_member(v_user_id) then
    raise exception 'Unauthorized';
  end if;

  select
    coalesce(nullif(trim(p.timezone), ''), 'UTC'),
    greatest(1, coalesce(p.minimum_study_session_minutes, 15)) * 60
  into v_tz, v_min_seconds
  from public.profiles p
  where p.id = v_user_id;

  v_tz := coalesce(v_tz, 'UTC');
  v_min_seconds := coalesce(v_min_seconds, 900);
  begin
    perform timezone(v_tz, now());
  exception when others then
    v_tz := 'UTC';
  end;

  v_today := coalesce(p_today_date, (timezone(v_tz, now()))::date);

  return query
  with totals as (
    select
      coalesce(sum(da.focused_seconds) filter (where da.activity_date = v_today), 0)::integer as today_seconds,
      coalesce(sum(da.focused_seconds), 0)::bigint as total_seconds,
      coalesce(sum(da.sessions_count), 0)::integer as total_sessions_count
    from public.daily_activity da
    where da.user_id = v_user_id
  ),
  qualifying as (
    select
      da.activity_date,
      (da.activity_date - (row_number() over (order by da.activity_date asc))::integer) as grp
    from public.daily_activity da
    where da.user_id = v_user_id
      and da.activity_date <= v_today
      and (
        (da.max_session_seconds > 0 and da.max_session_seconds >= v_min_seconds)
        or (coalesce(da.max_session_seconds, 0) = 0 and da.meaningful_sessions_count > 0)
      )
  ),
  islands as (
    select
      count(*)::integer as streak_len,
      max(q.activity_date) as max_date
    from qualifying q
    group by q.grp
  )
  select
    t.today_seconds,
    t.total_seconds,
    t.total_sessions_count,
    coalesce((
      select max(i.streak_len)
      from islands i
      where i.max_date in (v_today, v_today - 1)
    ), 0)::integer as current_streak,
    coalesce((select max(i.streak_len) from islands i), 0)::integer as longest_streak,
    (select count(*)::integer from qualifying) as total_productive_days,
    exists(select 1 from qualifying q where q.activity_date = v_today) as studied_today
  from totals t;
end;
$$;

-- ============================================================================
-- 4. SECURITY HYGIENE & PRIVILEGE CLEANUP
-- ============================================================================

-- Remove unused Phase I leaderboard RPC since Phase IV is intentionally skipped
drop function if exists public.get_private_leaderboard(date, date);

-- Lock down internal recomputation helpers
revoke all on function public.recompute_user_daily_activity(uuid) from public, anon, authenticated;
revoke all on function public.recompute_user_daily_activity_range(uuid, date, date) from public, anon, authenticated;
revoke all on function public.sync_daily_activity_from_session() from public, anon, authenticated;
revoke all on function public.sync_daily_activity_on_profile_settings() from public, anon, authenticated;

-- Allow only authenticated users to query their own summary RPC
revoke all on function public.get_user_activity_summary(date) from public, anon;
grant execute on function public.get_user_activity_summary(date) to authenticated;
