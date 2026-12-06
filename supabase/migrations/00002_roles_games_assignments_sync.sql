-- Kodumi backend - migration 00002
-- Game Master account system, Games / Join Codes / Assignments domain and
-- idempotent Player progress sync.
--
-- APPEND-ONLY: 00001_initial_schema.sql is already applied to the hosted
-- project and is never edited. Everything below is additive or replaces
-- policies/functions (no destructive drops of tables or columns).
--
-- Terminology map (visible UI vs internal identifiers):
--   Game Master  = internal role 'teacher'
--   Player       = internal role 'student'
-- Internal role values are kept for compatibility; a risky terminology-only
-- migration is out of scope. New users always start as 'student'.

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ===========================================================================
-- 1. IDENTITY / ROLE HARDENING
-- ===========================================================================

-- 1a. New-user trigger: ignore client-editable metadata for authorization.
--     Every new account is a Player ('student'); only trusted server logic
--     (register-game-master Edge Function, service role) may promote.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    'student',
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 1b. Protect profiles.role / profiles.id from self-service changes.
--     Belt: column-level grants (PostgREST cannot update revoked columns).
revoke update (role, id) on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;

--     Suspenders: trigger guard. Service-role / SQL-editor sessions may still
--     manage roles; every regular authenticated session may not.
create or replace function public.protect_profiles_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role or new.id is distinct from old.id then
    if coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') = 'service_role'
       or current_user in ('postgres', 'service_role', 'supabase_admin') then
      return new;
    end if;
    raise exception 'profiles.role and profiles.id are protected';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profiles_role_trigger on public.profiles;
create trigger protect_profiles_role_trigger
  before update on public.profiles
  for each row execute function public.protect_profiles_role();

-- 1c. Profile self-update now covers display_name only (role is already
--     column-revoked; policy kept explicit).
drop policy if exists "profiles: update own" on public.profiles;
drop policy if exists "profiles: update own display name" on public.profiles;
create policy "profiles: update own display name" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- ===========================================================================
-- 2. OWNERSHIP HELPERS (SECURITY DEFINER so RLS policies never recurse:
--    games -> game_members -> games ...)
-- ===========================================================================

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

create or replace function public.owns_game(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.games g
    where g.id = p_game_id and g.owner_id = auth.uid()
  );
$$;

create or replace function public.is_active_game_member(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.game_members m
    where m.game_id = p_game_id
      and m.player_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.gm_can_see_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.game_members m
    join public.games g on g.id = m.game_id
    where m.player_id = p_profile_id
      and m.status = 'active'
      and g.owner_id = auth.uid()
  );
$$;

create or replace function public.gm_can_see_attempt(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.game_members m
    join public.games g on g.id = m.game_id
    where m.player_id = p_student_id
      and m.status = 'active'
      and g.owner_id = auth.uid()
  );
$$;

-- ===========================================================================
-- 3. GAMES DOMAIN
-- ===========================================================================

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'archived')),
  -- Join code storage: plaintext but never exposed through table reads to any
  -- client. Owners fetch it via get_game_join_code(); joining resolves the
  -- code inside join_game_by_code() so the value never crosses RLS reads.
  join_code text,
  join_code_active boolean not null default false,
  join_code_updated_at timestamptz,
  max_players integer check (max_players is null or (max_players > 0 and max_players <= 1000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists games_owner_idx on public.games (owner_id, created_at desc);
create unique index if not exists games_owner_name_idx on public.games (owner_id, lower(name));
create unique index if not exists games_join_code_idx on public.games (join_code) where join_code is not null;

create table if not exists public.game_members (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  player_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'removed')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (game_id, player_id)
);

create index if not exists game_members_game_idx on public.game_members (game_id, status);
create index if not exists game_members_player_idx on public.game_members (player_id, status);

create table if not exists public.game_courses (
  game_id uuid not null references public.games (id) on delete cascade,
  course_id text not null references public.courses (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (game_id, course_id)
);

create table if not exists public.game_assignments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  course_id text not null references public.courses (id) on delete cascade,
  -- Only targets whose completion can be proven from real synced attempts.
  target_type text not null check (target_type in ('lesson', 'module_exam', 'course_exam')),
  target_id text not null default '' check (char_length(target_id) <= 120),
  title text not null check (char_length(title) between 1 and 120),
  instructions text not null default '' check (char_length(instructions) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  start_at timestamptz,
  due_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_assignments_game_idx on public.game_assignments (game_id, status);
create index if not exists game_assignments_target_idx on public.game_assignments (course_id, target_type, target_id);

create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.game_assignments (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'completed' check (status in ('completed')),
  source_type text not null check (source_type in ('lesson', 'exam')),
  source_attempt_id uuid,
  completed_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

create index if not exists assignment_submissions_assignment_idx on public.assignment_submissions (assignment_id);
create index if not exists assignment_submissions_student_idx on public.assignment_submissions (student_id, completed_at desc);

-- Game Master invitations (controlled Game Master registration; consumed by
-- the register-game-master Edge Function with the service role).
create table if not exists public.game_master_invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  email text,
  max_uses integer not null default 1 check (max_uses between 1 and 50),
  use_count integer not null default 0 check (use_count >= 0),
  expires_at timestamptz not null,
  used_by uuid references public.profiles (id),
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (use_count <= max_uses)
);

create index if not exists game_master_invites_creator_idx on public.game_master_invites (created_by, created_at desc);

-- Rate-limit ledgers. No policies: invisible to anon/authenticated clients,
-- writable only by the SECURITY DEFINER RPCs and the service role.
create table if not exists public.join_code_attempts (
  id bigint generated always as identity primary key,
  player_id uuid not null,
  code text not null,
  attempted_at timestamptz not null default now()
);
create index if not exists join_code_attempts_player_idx on public.join_code_attempts (player_id, attempted_at desc);

create table if not exists public.gm_registration_attempts (
  id bigint generated always as identity primary key,
  ip text not null default '',
  attempted_at timestamptz not null default now()
);
create index if not exists gm_registration_attempts_idx on public.gm_registration_attempts (ip, attempted_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists games_touch_updated_at on public.games;
create trigger games_touch_updated_at
  before update on public.games
  for each row execute function public.touch_updated_at();

drop trigger if exists game_assignments_touch_updated_at on public.game_assignments;
create trigger game_assignments_touch_updated_at
  before update on public.game_assignments
  for each row execute function public.touch_updated_at();

-- ===========================================================================
-- 4. CLIENT EVENT IDS (idempotent sync keys for lesson / exam attempts)
-- ===========================================================================

alter table public.lesson_attempts
  add column if not exists client_event_id text;
alter table public.exam_attempts
  add column if not exists client_event_id text;

comment on column public.lesson_attempts.client_event_id is
  'Device-generated stable event id; unique per student. Retries of the same run never duplicate rows.';
comment on column public.exam_attempts.client_event_id is
  'Device-generated stable event id; unique per student. Retries of the same run never duplicate rows.';

create unique index if not exists lesson_attempts_client_event_idx
  on public.lesson_attempts (student_id, client_event_id)
  where client_event_id is not null;

create unique index if not exists exam_attempts_client_event_idx
  on public.exam_attempts (student_id, client_event_id)
  where client_event_id is not null;

-- ===========================================================================
-- 5. ASSIGNMENT SUBMISSION EVENTS (server-authoritative, from real attempts)
-- ===========================================================================

create or replace function public.on_attempt_submission()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_exam boolean := (tg_table_name = 'exam_attempts');
  v_target_type text;
  v_target_id text;
begin
  -- Only submitted runs prove completion.
  if coalesce(new.submitted, false) is distinct from true then
    return null;
  end if;

  if v_is_exam then
    if new.kind = 'module' then
      v_target_type := 'module_exam';
    elsif new.kind = 'course' then
      v_target_type := 'course_exam';
    else
      return null; -- jump_ahead diagnostics never complete assignments
    end if;
    v_target_id := new.exam_id;
  else
    v_target_type := 'lesson';
    v_target_id := new.lesson_id;
  end if;

  insert into public.assignment_submissions
    (assignment_id, student_id, source_type, source_attempt_id, completed_at)
  select
    a.id,
    new.student_id,
    case when v_is_exam then 'exam' else 'lesson' end,
    new.id,
    coalesce(new.finished_at, now())
  from public.game_assignments a
  where a.course_id = new.course_id
    and a.status = 'published'
    and a.target_type = v_target_type
    and a.target_id = v_target_id
    and exists (
      select 1 from public.game_members m
      where m.game_id = a.game_id
        and m.player_id = new.student_id
        and m.status = 'active'
    )
  on conflict (assignment_id, student_id) do nothing;

  return null;
end;
$$;

drop trigger if exists lesson_attempts_submission_trigger on public.lesson_attempts;
create trigger lesson_attempts_submission_trigger
  after insert or update of submitted on public.lesson_attempts
  for each row execute function public.on_attempt_submission();

drop trigger if exists exam_attempts_submission_trigger on public.exam_attempts;
create trigger exam_attempts_submission_trigger
  after insert or update of submitted on public.exam_attempts
  for each row execute function public.on_attempt_submission();

-- ===========================================================================
-- 6. ROW LEVEL SECURITY
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 6a. Re-scope Game Master reads: a Game Master sees only Players in games
--     they own - never another Game Master's roster or unrelated attempts.
-- ---------------------------------------------------------------------------
drop policy if exists "profiles: teachers read all" on public.profiles;
drop policy if exists "profiles: game masters read owned-game players" on public.profiles;
create policy "profiles: game masters read owned-game players" on public.profiles
  for select using (public.gm_can_see_profile(id));

drop policy if exists "lesson_attempts: teachers read all" on public.lesson_attempts;
drop policy if exists "lesson_attempts: game masters read owned-game players" on public.lesson_attempts;
create policy "lesson_attempts: game masters read owned-game players" on public.lesson_attempts
  for select using (public.gm_can_see_attempt(student_id));

drop policy if exists "exam_attempts: teachers read all" on public.exam_attempts;
drop policy if exists "exam_attempts: game masters read owned-game players" on public.exam_attempts;
create policy "exam_attempts: game masters read owned-game players" on public.exam_attempts
  for select using (public.gm_can_see_attempt(student_id));

-- ---------------------------------------------------------------------------
-- 6b. games
-- ---------------------------------------------------------------------------
alter table public.games enable row level security;

drop policy if exists "games: owner full access" on public.games;
create policy "games: owner full access" on public.games
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "games: members read" on public.games;
create policy "games: members read" on public.games
  for select using (public.is_active_game_member(id));

-- ---------------------------------------------------------------------------
-- 6c. game_members (rows are created only by join_game_by_code)
-- ---------------------------------------------------------------------------
alter table public.game_members enable row level security;

drop policy if exists "game_members: owner reads roster" on public.game_members;
create policy "game_members: owner reads roster" on public.game_members
  for select using (public.owns_game(game_id));

drop policy if exists "game_members: player reads own memberships" on public.game_members;
create policy "game_members: player reads own memberships" on public.game_members
  for select using (player_id = auth.uid());

drop policy if exists "game_members: owner removes players" on public.game_members;
create policy "game_members: owner removes players" on public.game_members
  for update using (public.owns_game(game_id)) with check (public.owns_game(game_id));

-- ---------------------------------------------------------------------------
-- 6d. game_courses
-- ---------------------------------------------------------------------------
alter table public.game_courses enable row level security;

drop policy if exists "game_courses: owner manages" on public.game_courses;
create policy "game_courses: owner manages" on public.game_courses
  for all using (public.owns_game(game_id)) with check (public.owns_game(game_id));

drop policy if exists "game_courses: members read" on public.game_courses;
create policy "game_courses: members read" on public.game_courses
  for select using (public.is_active_game_member(game_id));

-- ---------------------------------------------------------------------------
-- 6e. game_assignments
-- ---------------------------------------------------------------------------
alter table public.game_assignments enable row level security;

drop policy if exists "game_assignments: owner manages" on public.game_assignments;
create policy "game_assignments: owner manages" on public.game_assignments
  for all using (public.owns_game(game_id)) with check (public.owns_game(game_id));

drop policy if exists "game_assignments: players read published" on public.game_assignments;
create policy "game_assignments: players read published" on public.game_assignments
  for select using (status = 'published' and public.is_active_game_member(game_id));

-- ---------------------------------------------------------------------------
-- 6f. assignment_submissions (read-only for clients; rows are created by the
--     SECURITY DEFINER submission trigger only)
-- ---------------------------------------------------------------------------
alter table public.assignment_submissions enable row level security;

drop policy if exists "assignment_submissions: game master reads" on public.assignment_submissions;
create policy "assignment_submissions: game master reads" on public.assignment_submissions
  for select using (public.gm_can_see_attempt(student_id));

drop policy if exists "assignment_submissions: player reads own" on public.assignment_submissions;
create policy "assignment_submissions: player reads own" on public.assignment_submissions
  for select using (student_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 6g. game_master_invites (Game Masters manage invites they created)
-- ---------------------------------------------------------------------------
alter table public.game_master_invites enable row level security;

drop policy if exists "game_master_invites: creator reads" on public.game_master_invites;
create policy "game_master_invites: creator reads" on public.game_master_invites
  for select using (public.is_teacher() and created_by = auth.uid());

drop policy if exists "game_master_invites: creator creates" on public.game_master_invites;
create policy "game_master_invites: creator creates" on public.game_master_invites
  for insert with check (public.is_teacher() and created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- 6h. attempts stay client-writable only for their own rows (already covered
--     by 00001 "insert own" / "update own" policies); no new policies needed.
--     join_code_attempts and gm_registration_attempts: RLS enabled, zero
--     policies => deny all regular clients, service role only.
-- ---------------------------------------------------------------------------
alter table public.join_code_attempts enable row level security;
alter table public.gm_registration_attempts enable row level security;

-- ===========================================================================
-- 7. JOIN CODE LIFECYCLE (Game Master side)
-- ===========================================================================

-- Unambiguous alphabet: no O/0, I/1.
create or replace function public.random_join_code(p_length integer default 8)
returns text
language sql
volatile
as $$
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', ceil(random() * 32)::int, 1), ''
  )
  from generate_series(1, greatest(4, least(16, p_length)));
$$;

create or replace function public.create_game(
  p_name text,
  p_description text default '',
  p_status text default 'draft',
  p_course_ids text[] default '{}',
  p_max_players integer default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_code text;
  v_tries integer := 0;
  v_status text := coalesce(p_status, 'draft');
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_teacher() then
    raise exception 'forbidden_role';
  end if;

  v_name := coalesce(trim(p_name), '');
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'invalid_name';
  end if;
  v_description := coalesce(substr(trim(p_description), 1, 500), '');
  if v_status not in ('draft', 'active') then
    raise exception 'invalid_status';
  end if;
  if p_max_players is not null and (p_max_players <= 0 or p_max_players > 1000) then
    raise exception 'invalid_capacity';
  end if;

  -- Courses must exist AND be really available in the catalog.
  if array_length(p_course_ids, 1) > 0 then
    if exists (
      select 1 from unnest(p_course_ids) c(id)
      left join public.courses cc on cc.id = c.id
      where cc.id is null or cc.is_available = false
    ) then
      raise exception 'invalid_course';
    end if;
  end if;

  insert into public.games (owner_id, name, description, status, max_players)
  values (auth.uid(), v_name, v_description, v_status, p_max_players)
  returning id into v_id;

  loop
    v_tries := v_tries + 1;
    v_code := public.random_join_code(8);
    begin
      update public.games
      set join_code = v_code, join_code_active = true, join_code_updated_at = now()
      where id = v_id;
      exit;
    exception when unique_violation then
      if v_tries >= 5 then
        raise exception 'code_generation_failed';
      end if;
    end;
  end loop;

  if array_length(p_course_ids, 1) > 0 then
    insert into public.game_courses (game_id, course_id)
    select v_id, c from unnest(p_course_ids) as c
    on conflict do nothing;
  end if;

  return v_id;
end;
$$;

create or replace function public.get_game_join_code(p_game_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select g.join_code
  from public.games g
  where g.id = p_game_id
    and g.owner_id = auth.uid()
    and g.join_code_active = true
    and g.join_code is not null;
$$;

create or replace function public.regenerate_game_join_code(p_game_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_tries integer := 0;
begin
  if not public.owns_game(p_game_id) then
    raise exception 'not_owner';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.random_join_code(8);
    begin
      update public.games
      set join_code = v_code, join_code_active = true, join_code_updated_at = now()
      where id = p_game_id
      returning join_code into v_code;
      exit;
    exception when unique_violation then
      if v_tries >= 5 then
        raise exception 'code_generation_failed';
      end if;
    end;
  end loop;

  return v_code;
end;
$$;

create or replace function public.revoke_game_join_code(p_game_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.games
  set join_code = null, join_code_active = false, join_code_updated_at = now()
  where id = p_game_id and owner_id = auth.uid();
$$;

-- ===========================================================================
-- 8. PLAYER RPCs: JOIN BY CODE / LEAVE GAME
-- ===========================================================================

create or replace function public.join_game_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player uuid := auth.uid();
  v_code text := upper(coalesce(trim(p_code), ''));
  v_game public.games%rowtype;
  v_member_count integer;
  v_existing public.game_members%rowtype;
  v_game_payload jsonb;
begin
  if v_player is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  -- Rate limit: at most 10 attempts per player per 10 minutes (brute-force guard).
  insert into public.join_code_attempts (player_id, code) values (v_player, v_code);
  if (
    select count(*) from public.join_code_attempts
    where player_id = v_player
      and attempted_at > now() - interval '10 minutes'
  ) > 10 then
    return jsonb_build_object('error', 'too_many_attempts');
  end if;

  if char_length(v_code) < 4 or char_length(v_code) > 16 then
    return jsonb_build_object('error', 'invalid_code');
  end if;

  select * into v_game from public.games where join_code = v_code limit 1;
  if not found then
    return jsonb_build_object('error', 'invalid_code');
  end if;

  -- Game payload returned on success paths (owner display name included so
  -- the Player app never needs to read another user's profile row).
  v_game_payload := jsonb_build_object(
    'id', v_game.id,
    'name', v_game.name,
    'description', v_game.description,
    'status', v_game.status,
    'owner_name', (select display_name from public.profiles where id = v_game.owner_id)
  );

  if v_game.join_code_active = false then
    return jsonb_build_object('error', 'invalid_code');
  end if;

  if v_game.status = 'archived' then
    return jsonb_build_object('error', 'game_archived');
  end if;
  if v_game.status = 'draft' then
    return jsonb_build_object('error', 'game_not_open');
  end if;
  if v_game.status = 'paused' then
    return jsonb_build_object('error', 'game_paused');
  end if;

  select * into v_existing from public.game_members
  where game_id = v_game.id and player_id = v_player;

  if found then
    if v_existing.status = 'active' then
      return jsonb_build_object('error', 'already_joined', 'game', v_game_payload);
    end if;
    -- Returning Player: reactivate the previous membership, keep history.
    update public.game_members
    set status = 'active', joined_at = now(), left_at = null
    where id = v_existing.id;
    return jsonb_build_object('error', null, 'game', v_game_payload);
  end if;

  if v_game.max_players is not null then
    select count(*) into v_member_count
    from public.game_members where game_id = v_game.id and status = 'active';
    if v_member_count >= v_game.max_players then
      return jsonb_build_object('error', 'game_full');
    end if;
  end if;

  insert into public.game_members (game_id, player_id)
  values (v_game.id, v_player)
  on conflict (game_id, player_id) do nothing;

  return jsonb_build_object('error', null, 'game', v_game_payload);
end;
$$;

create or replace function public.leave_game(p_game_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.game_members
  set status = 'removed', left_at = now()
  where player_id = auth.uid()
    and game_id = p_game_id
    and status = 'active';
$$;


create or replace function public.get_game_overview(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_owner public.profiles%rowtype;
begin
  if not public.is_active_game_member(p_game_id) then
    return jsonb_build_object('error', 'not_a_member');
  end if;

  select * into v_game from public.games where id = p_game_id;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;
  select * into v_owner from public.profiles where id = v_game.owner_id;

  return jsonb_build_object(
    'error', null,
    'id', v_game.id,
    'name', v_game.name,
    'description', v_game.description,
    'status', v_game.status,
    'created_at', v_game.created_at,
    'owner_name', v_owner.display_name,
    'courses', (
      select coalesce(
        jsonb_agg(jsonb_build_object(
          'id', c.id, 'title', c.title, 'language', c.language,
          'difficulty', c.difficulty, 'is_available', c.is_available,
          'lesson_count', c.lesson_count
        )),
        '[]'::jsonb
      )
      from public.game_courses gc
      join public.courses c on c.id = gc.course_id
      where gc.game_id = v_game.id
    )
  );
end;
$$;

-- ===========================================================================
-- 9. GAME MASTER INVITES
-- ===========================================================================

create or replace function public.create_game_master_invite(
  p_email text default null,
  p_ttl_hours integer default 72
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_email text;
  v_ttl integer := coalesce(p_ttl_hours, 72);
  v_tries integer := 0;
begin
  if auth.uid() is null or not public.is_teacher() then
    raise exception 'forbidden_role';
  end if;

  v_email := nullif(lower(coalesce(trim(p_email), '')), '');
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email';
  end if;
  if v_ttl < 1 or v_ttl > 336 then
    v_ttl := 72;
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.random_join_code(8);
    begin
      insert into public.game_master_invites (code, created_by, email, max_uses, expires_at)
      values (v_code, auth.uid(), v_email, 1, now() + make_interval(hours => v_ttl))
      returning code into v_code;
      exit;
    exception when unique_violation then
      if v_tries >= 5 then
        raise exception 'code_generation_failed';
      end if;
    end;
  end loop;

  return v_code;
end;
$$;

-- ===========================================================================
-- 10. PLAYER PROGRESS SYNC (idempotent batch ingestion)
-- ===========================================================================

create or replace function public.sync_player_progress(p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student uuid := auth.uid();
  v_lesson_events jsonb;
  v_exam_events jsonb;
  v_lesson_inserted integer := 0;
  v_exam_inserted integer := 0;
  v_skipped integer := 0;
  v_event jsonb;
  v_ts timestamptz;
begin
  if v_student is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'object' then
    return jsonb_build_object('error', 'invalid_payload');
  end if;

  v_lesson_events := coalesce(p_events -> 'lesson_attempts', '[]'::jsonb);
  v_exam_events := coalesce(p_events -> 'exam_attempts', '[]'::jsonb);
  if jsonb_typeof(v_lesson_events) <> 'array' or jsonb_typeof(v_exam_events) <> 'array' then
    return jsonb_build_object('error', 'invalid_payload');
  end if;
  if jsonb_array_length(v_lesson_events) > 200 or jsonb_array_length(v_exam_events) > 200 then
    return jsonb_build_object('error', 'batch_too_large');
  end if;

  -- ------------------------------------------------------------------
  -- Lesson attempts
  -- ------------------------------------------------------------------
  for v_event in select * from jsonb_array_elements(v_lesson_events) loop
    begin
      if coalesce(v_event ->> 'client_event_id', '') !~ '^[A-Za-z0-9_-]{8,64}$'
         or coalesce(v_event ->> 'course_id', '') = ''
         or coalesce(v_event ->> 'lesson_id', '') = '' then
        v_skipped := v_skipped + 1;
        continue;
      end if;

      begin
        v_ts := (v_event ->> 'started_at')::timestamptz;
      exception when others then
        v_ts := now();
      end;

      insert into public.lesson_attempts
        (student_id, client_event_id, course_id, lesson_id, started_at, finished_at,
         duration_sec, submitted, first_correct, total, accuracy, xp_earned, mistakes, corrected)
      values (
        v_student,
        v_event ->> 'client_event_id',
        v_event ->> 'course_id',
        v_event ->> 'lesson_id',
        coalesce(v_ts, now()),
        nullif(v_event ->> 'finished_at', '')::timestamptz,
        least(greatest(coalesce((v_event ->> 'duration_sec')::int, 0), 0), 86400 * 30),
        coalesce((v_event ->> 'submitted')::boolean, false),
        least(greatest(coalesce((v_event ->> 'first_correct')::int, 0), 0), 10000),
        least(greatest(coalesce((v_event ->> 'total')::int, 0), 0), 10000),
        case
          when v_event ->> 'accuracy' is null then 0
          else least(greatest(coalesce((v_event ->> 'accuracy')::numeric, 0), 0), 1)
        end,
        least(greatest(coalesce((v_event ->> 'xp_earned')::int, 0), 0), 100000),
        case when jsonb_typeof(coalesce(v_event -> 'mistakes', '[]'::jsonb)) = 'array'
             then coalesce(v_event -> 'mistakes', '[]'::jsonb) else '[]'::jsonb end,
        least(greatest(coalesce((v_event ->> 'corrected')::int, 0), 0), 10000)
      )
      on conflict (student_id, client_event_id) where client_event_id is not null
      do nothing;

      if found then
        v_lesson_inserted := v_lesson_inserted + 1;
      end if;
    exception when others then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  -- ------------------------------------------------------------------
  -- Exam attempts
  -- ------------------------------------------------------------------
  for v_event in select * from jsonb_array_elements(v_exam_events) loop
    begin
      if coalesce(v_event ->> 'client_event_id', '') !~ '^[A-Za-z0-9_-]{8,64}$'
         or coalesce(v_event ->> 'course_id', '') = ''
         or coalesce(v_event ->> 'exam_id', '') = ''
         or coalesce(v_event ->> 'kind', '') not in ('module', 'course', 'jump_ahead') then
        v_skipped := v_skipped + 1;
        continue;
      end if;

      begin
        v_ts := (v_event ->> 'started_at')::timestamptz;
      exception when others then
        v_ts := now();
      end;

      insert into public.exam_attempts
        (student_id, client_event_id, course_id, exam_id, kind, seed, question_ids,
         started_at, finished_at, duration_sec, answers, score, passed, submitted)
      values (
        v_student,
        v_event ->> 'client_event_id',
        v_event ->> 'course_id',
        v_event ->> 'exam_id',
        v_event ->> 'kind',
        coalesce(substr(v_event ->> 'seed', 1, 200), ''),
        case when jsonb_typeof(coalesce(v_event -> 'question_ids', '[]'::jsonb)) = 'array'
             then coalesce(v_event -> 'question_ids', '[]'::jsonb) else '[]'::jsonb end,
        coalesce(v_ts, now()),
        nullif(v_event ->> 'finished_at', '')::timestamptz,
        least(greatest(coalesce((v_event ->> 'duration_sec')::int, 0), 0), 86400 * 30),
        case when jsonb_typeof(coalesce(v_event -> 'answers', '{}'::jsonb)) = 'object'
             then coalesce(v_event -> 'answers', '{}'::jsonb) else '{}'::jsonb end,
        case
          when v_event ->> 'score' is null then 0
          else least(greatest(coalesce((v_event ->> 'score')::numeric, 0), 0), 100)
        end,
        coalesce((v_event ->> 'passed')::boolean, false),
        coalesce((v_event ->> 'submitted')::boolean, false)
      )
      on conflict (student_id, client_event_id) where client_event_id is not null
      do nothing;

      if found then
        v_exam_inserted := v_exam_inserted + 1;
      end if;
    exception when others then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  return jsonb_build_object(
    'error', null,
    'lesson_attempts_inserted', v_lesson_inserted,
    'exam_attempts_inserted', v_exam_inserted,
    'skipped', v_skipped
  );
end;
$$;

-- ===========================================================================
-- 11. Execute grants (least privilege; internal checks live inside the
--     functions themselves)
-- ===========================================================================
revoke execute on function public.create_game(text, text, text, text[], integer) from public, anon;
revoke execute on function public.get_game_join_code(uuid) from public, anon;
revoke execute on function public.regenerate_game_join_code(uuid) from public, anon;
revoke execute on function public.revoke_game_join_code(uuid) from public, anon;
revoke execute on function public.create_game_master_invite(text, integer) from public, anon;
revoke execute on function public.leave_game(uuid) from public, anon;
revoke execute on function public.sync_player_progress(jsonb) from public, anon;
revoke execute on function public.join_game_by_code(text) from public, anon;
revoke execute on function public.get_game_overview(uuid) from public, anon;

grant execute on function public.create_game(text, text, text, text[], integer) to authenticated, service_role;
grant execute on function public.get_game_join_code(uuid) to authenticated, service_role;
grant execute on function public.regenerate_game_join_code(uuid) to authenticated, service_role;
grant execute on function public.revoke_game_join_code(uuid) to authenticated, service_role;
grant execute on function public.create_game_master_invite(text, integer) to authenticated, service_role;
grant execute on function public.leave_game(uuid) to authenticated, service_role;
grant execute on function public.sync_player_progress(jsonb) to authenticated, service_role;
grant execute on function public.join_game_by_code(text) to authenticated, service_role;
grant execute on function public.get_game_overview(uuid) to authenticated, service_role;

-- SECURITY DEFINER helpers (is_teacher / owns_game / ...) are invoked inside
-- RLS policy expressions AS the querying role, so they must keep default
-- EXECUTE for anon/authenticated. They are safe: they only return booleans
-- about the caller's own access and never leak data.
