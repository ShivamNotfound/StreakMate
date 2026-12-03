-- Migration 002: Open public registration + ensure table permissions (fixes 42501 permission denied)
-- Safe and idempotent to run in Supabase SQL Editor.

-- 1. Ensure schema & table grants for Supabase API roles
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

-- 2. Make open registration auto-approved for everyone
alter table public.profiles
  alter column access_status set default 'approved';

update public.profiles
set access_status = 'approved'
where access_status = 'pending';

-- 3. Allow authenticated users to self-create their own profile row if they signed up before trigger setup
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create or replace function public.guard_profile_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  -- Triggered by auth.users signup or service role: allow as provided
  if v_actor is null then
    return new;
  end if;

  -- Client-initiated fallback insert: force safe defaults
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

-- 4. Update signup trigger so every new user gets immediate access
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
  v_base_username text;
  v_username text;
  v_timezone text;
  v_full_name text;
begin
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
    'approved'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- 5. Backfill profiles for any existing auth.users rows that missed the trigger
insert into public.profiles (id, email, username, full_name, timezone, role, access_status)
select
  u.id,
  coalesce(u.email, ''),
  left(
    coalesce(
      nullif(trim(u.raw_user_meta_data->>'username'), ''),
      nullif(regexp_replace(split_part(coalesce(u.email, 'user'), '@', 1), '[^a-zA-Z0-9._-]', '', 'g'), ''),
      'scholar'
    ),
    19
  ) || '_' || substr(replace(u.id::text, '-', ''), 1, 4),
  nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
  coalesce(nullif(trim(u.raw_user_meta_data->>'timezone'), ''), 'UTC'),
  case
    when row_number() over (order by u.created_at asc) = 1
      and not exists (select 1 from public.profiles)
    then 'admin'
    else 'member'
  end,
  'approved'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
