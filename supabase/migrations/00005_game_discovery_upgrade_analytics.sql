-- Kodumi backend - migration 00005
-- Game Discovery (public/private visibility), Game Master upgrade path,
-- game status enforcement, and Game Master analytics rollups.
--
-- HOSTED STATUS (verified with a dry-run against the linked hosted project):
-- 00001-00003 are applied; 00004_custom_courses.sql is PENDING. This
-- migration MUST run AFTER 00004 (it reads public.game_custom_courses,
-- created there). 00001-00003 are append-only and never edited. This
-- migration is additive or replaces functions outright (the only drop is
-- the superseded create_game signature - see the comment below; no
-- destructive drops of tables or columns).
--
-- Design notes (why RPC-only discovery):
--   Public discovery is exposed ONLY through SECURITY DEFINER RPCs that
--   return explicitly whitelisted fields. No new row-level SELECT policy is
--   added on public.games. This guarantees that private games and sensitive
--   columns (join_code) can never leak through client queries: the games
--   table keeps its existing policies (owner + active members only), while
--   Players browse public games exclusively through discover_public_games /
--   get_public_game_preview / join_public_game.
--
-- Rollback considerations (not executed automatically):
--   alter table public.games drop column if exists visibility;
--   drop function if exists public.discover_public_games(text, integer, integer);
--   drop function if exists public.get_public_game_preview(uuid);
--   drop function if exists public.join_public_game(uuid);
--   drop function if exists public.upgrade_to_game_master();
--   drop function if exists public.gm_player_rollups(uuid[]);
--   drop trigger if exists games_status_transition_guard on public.games;
--   drop function if exists public.validate_game_status_transition();
--   (re-apply on_attempt_submission from 00002 to remove the archived gate)
--   (re-create the five-parameter create_game from 00002 to fully revert)

-- ===========================================================================
-- 1. GAME VISIBILITY (public discovery vs private join-code only)
-- ===========================================================================

alter table public.games
  add column if not exists visibility text not null default 'private';

do $$
begin
  -- CHECK constraint is idempotent-by-name guard (Postgres lacks IF NOT EXISTS).
  if not exists (
    select 1 from pg_constraint
    where conname = 'games_visibility_check' and conrelid = 'public.games'::regclass
  ) then
    alter table public.games
      add constraint games_visibility_check
      check (visibility in ('public', 'private'));
  end if;
end $$;

comment on column public.games.visibility is
  'public: appears in Player discovery (while status=active) and can be joined from the platform. private: never listed; join requires the Game Master''s join code.';

-- create_game: optional visibility parameter (defaults to private so existing
-- callers behave exactly as before).
--
-- Compatibility note: CREATE OR REPLACE FUNCTION matches on the FULL
-- argument-type signature. The 00002 definition has five parameters, so the
-- six-parameter version below would create a second OVERLOAD instead of
-- replacing it. With two overloads, PostgREST raises PGRST203 (ambiguous
-- function) for older five-argument rpc('create_game') payloads, because
-- both signatures match (the new parameter has a default). The old
-- five-parameter signature is therefore dropped first so exactly one
-- create_game exists. SQL-level callers passing five arguments keep working
-- through the p_visibility default, so existing Game creation remains
-- backward-compatible. Grants for the new signature follow the function
-- body (mirroring the 00002 lockdown).
drop function if exists public.create_game(text, text, text, text[], integer);

create or replace function public.create_game(
  p_name text,
  p_description text default '',
  p_status text default 'draft',
  p_course_ids text[] default '{}',
  p_max_players integer default null,
  p_visibility text default 'private'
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
  v_visibility text := coalesce(p_visibility, 'private');
  v_name text;
  v_description text;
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
  if v_visibility not in ('public', 'private') then
    raise exception 'invalid_visibility';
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

  insert into public.games (owner_id, name, description, status, max_players, visibility)
  values (auth.uid(), v_name, v_description, v_status, p_max_players, v_visibility)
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

-- Lock down the replaced create_game the same way as 00002 did for the old
-- signature (a fresh CREATE OR REPLACE would otherwise inherit PostgreSQL's
-- default EXECUTE-to-public).
revoke execute on function public.create_game(text, text, text, text[], integer, text) from public, anon;
grant execute on function public.create_game(text, text, text, text[], integer, text) to authenticated, service_role;

-- ===========================================================================
-- 2. GAME STATUS TRANSITION ENFORCEMENT
--    draft   -> active | archived
--    active  -> paused | archived
--    paused  -> active | archived
--    archived -> active (restore)
--    Going back to draft is not allowed: publishing is one-way.
--    Applies to every writer (owner RLS updates, RPCs, service role).
-- ===========================================================================

create or replace function public.validate_game_status_transition()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'active') then
      raise exception 'invalid_status: % (new games must be draft or active)', new.status
        using errcode = 'check_violation';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'draft'    and new.status in ('active', 'archived')) or
      (old.status = 'active'   and new.status in ('paused', 'archived')) or
      (old.status = 'paused'   and new.status in ('active', 'archived')) or
      (old.status = 'archived' and new.status = 'active')
    ) then
      raise exception 'invalid_status_transition: % -> %', old.status, new.status
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists games_status_transition_guard on public.games;
create trigger games_status_transition_guard
  before insert or update of status on public.games
  for each row execute function public.validate_game_status_transition();

-- ===========================================================================
-- 3. ARCHIVED GAMES CLOSE PARTICIPATION (quests), LEARNING HISTORY PERSISTS
--    Replacement of the 00002 trigger. Raw lesson/exam attempts of archived
--    games still sync (the Player's offline-first history must never break),
--    but no NEW assignment_submissions are created for archived games, so
--    archived quests can no longer be completed.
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
    and exists (
      -- Archived games are closed for participation: quests stop completing.
      select 1 from public.games g
      where g.id = a.game_id
        and g.status <> 'archived'
    )
  on conflict (assignment_id, student_id) do nothing;

  return null;
end;
$$;

-- ===========================================================================
-- 4. DISCOVERY RPCs (public, whitelisted fields, never exposes join_code)
-- ===========================================================================

-- Browse/search public + active games. Authenticated Players only.
create or replace function public.discover_public_games(
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  return jsonb_build_object(
    'error', null,
    'games', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', page.id,
            'name', page.name,
            'description', page.description,
            'status', page.status,
            'visibility', page.visibility,
            'owner_name', page.owner_name,
            'member_count', (
              select count(*)
              from public.game_members mem
              where mem.game_id = page.id
                and mem.status = 'active'
            ),
            'max_players', page.max_players,
            'course_count', (
              select count(*)
              from public.game_courses gc
              where gc.game_id = page.id
            ) + (
              select count(*)
              from public.game_custom_courses gcc
              where gcc.game_id = page.id
            ),
            'joined', exists (
              select 1
              from public.game_members mem2
              where mem2.game_id = page.id
                and mem2.player_id = auth.uid()
                and mem2.status = 'active'
            ),
            'is_owner', page.owner_id = auth.uid(),
            'created_at', page.created_at
          )
          order by page.created_at desc, page.id desc
        )
        from (
          select
            g.id,
            g.name,
            g.description,
            g.status,
            g.visibility,
            gm.display_name as owner_name,
            g.owner_id,
            g.max_players,
            g.created_at
          from public.games g
          join public.profiles gm on gm.id = g.owner_id
          where g.visibility = 'public'
            and g.status = 'active'
            and (
              p_search is null
              or g.name ilike '%' || p_search || '%'
              or g.description ilike '%' || p_search || '%'
            )
          order by g.created_at desc, g.id desc
          limit least(greatest(coalesce(p_limit, 20), 1), 50)
          offset greatest(coalesce(p_offset, 0), 0)
        ) page
      ),
      '[]'::jsonb
    )
  );
end;
$$;

-- Public preview of one game: description, Game Master name, capacity,
-- attached course list. Private games are never previewable.
create or replace function public.get_public_game_preview(p_game_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_game public.games%rowtype;
  v_player uuid := auth.uid();
begin
  if v_player is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  select * into v_game from public.games where id = p_game_id;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  -- Private games and non-active public games are not publicly previewable.
  -- Members see their games through get_game_overview instead.
  if v_game.visibility <> 'public' or v_game.status <> 'active' then
    return jsonb_build_object('error', 'not_available');
  end if;

  return jsonb_build_object(
    'error', null,
    'id', v_game.id,
    'name', v_game.name,
    'description', v_game.description,
    'status', v_game.status,
    'visibility', v_game.visibility,
    'owner_name', (select display_name from public.profiles where id = v_game.owner_id),
    'member_count', (
      select count(*) from public.game_members mem
      where mem.game_id = v_game.id and mem.status = 'active'
    ),
    'max_players', v_game.max_players,
    'joined', exists (
      select 1 from public.game_members mem2
      where mem2.game_id = v_game.id
        and mem2.player_id = v_player
        and mem2.status = 'active'
    ),
    'is_owner', v_game.owner_id = v_player,
    'created_at', v_game.created_at,
    'courses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'language', c.language,
        'difficulty', c.difficulty, 'lesson_count', c.lesson_count,
        'type', 'catalog'
      ) order by c.title), '[]'::jsonb)
      from public.game_courses gc
      join public.courses c on c.id = gc.course_id
      where gc.game_id = v_game.id and c.is_available = true
    ),
    'custom_courses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', cc.id, 'title', cc.title, 'description', cc.description,
        'language', cc.language, 'difficulty', cc.difficulty,
        'lesson_count', cc.lesson_count, 'type', 'custom'
      ) order by cc.title), '[]'::jsonb)
      from public.game_custom_courses gcc
      join public.custom_courses cc on cc.id = gcc.custom_course_id
      where gcc.game_id = v_game.id
    )
  );
end;
$$;

-- Join a PUBLIC game from the platform (no code needed). Same safety rules
-- as join_game_by_code: rate limited, capacity checked, idempotent for
-- returning Players (reactivates a previous removed membership, keeps
-- history). Private games are never joinable through this RPC.
create or replace function public.join_public_game(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player uuid := auth.uid();
  v_game public.games%rowtype;
  v_member_count integer;
  v_existing public.game_members%rowtype;
  v_game_payload jsonb;
begin
  if v_player is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  select * into v_game from public.games where id = p_game_id;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  -- Game Masters cannot join their own game.
  if v_game.owner_id = v_player then
    return jsonb_build_object('error', 'is_owner', 'game', jsonb_build_object(
      'id', v_game.id, 'name', v_game.name
    ));
  end if;

  v_game_payload := jsonb_build_object(
    'id', v_game.id,
    'name', v_game.name,
    'description', v_game.description,
    'status', v_game.status,
    'owner_name', (select display_name from public.profiles where id = v_game.owner_id)
  );

  if v_game.visibility <> 'public' then
    return jsonb_build_object('error', 'not_public');
  end if;

  -- Rate limit: at most 30 public join attempts per player per 10 minutes.
  insert into public.join_code_attempts (player_id, code)
  values (v_player, 'public:' || v_game.id::text);
  if (
    select count(*) from public.join_code_attempts
    where player_id = v_player
      and attempted_at > now() - interval '10 minutes'
  ) > 30 then
    return jsonb_build_object('error', 'too_many_attempts');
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

-- ===========================================================================
-- 5. PLAYER -> GAME MASTER UPGRADE (clear, secure, no duplicate accounts)
--    Any authenticated Player may upgrade their own account. The same user
--    id, email, learning history and memberships are preserved; the internal
--    role moves student -> teacher using the trusted service context (the
--    protect_profiles_role trigger from 00002 allows only service-like
--    contexts to change role - SECURITY DEFINER owned by postgres qualifies).
-- ===========================================================================

create or replace function public.upgrade_to_game_master()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_display_name text;
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  select role, display_name into v_role, v_display_name
  from public.profiles where id = auth.uid();
  if not found then
    return jsonb_build_object('error', 'profile_not_found');
  end if;

  if v_role = 'teacher' then
    return jsonb_build_object(
      'error', null,
      'status', 'already_game_master',
      'display_name', v_display_name
    );
  end if;

  update public.profiles set role = 'teacher' where id = auth.uid();

  return jsonb_build_object(
    'error', null,
    'status', 'upgraded',
    'display_name', v_display_name
  );
end;
$$;

revoke all on function public.upgrade_to_game_master() from public;
revoke all on function public.upgrade_to_game_master() from anon;
grant execute on function public.upgrade_to_game_master() to authenticated;

-- ===========================================================================
-- 6. GAME MASTER ANALYTICS ROLLUPS (real aggregate data, no client guessing)
--    Lifetime per-player aggregates over synced attempts, restricted to
--    Players who are active members of a game owned by the caller.
--    xp_from_runs covers synced attempt XP (device-only bonuses such as
--    lesson/module bonuses are intentionally out of scope and documented).
-- ===========================================================================

create or replace function public.gm_player_rollups(p_player_ids uuid[] default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  return jsonb_build_object(
    'error', null,
    'players', coalesce(
      (
        select jsonb_agg(jsonb_build_object(
          'player_id', p.id,
          'display_name', p.display_name,
          'lesson_runs', coalesce(la.runs, 0),
          'exam_runs', coalesce(ea.runs, 0),
          'xp_from_runs', coalesce(la.xp, 0),
          'lessons_completed', coalesce(la.lessons, 0),
          'avg_accuracy', round(la.avg_acc, 1),
          'last_activity', nullif(
            greatest(
              coalesce(la.last_at, '-infinity'::timestamptz),
              coalesce(ea.last_at, '-infinity'::timestamptz)
            ),
            '-infinity'::timestamptz
          )
        ) order by p.display_name)
        from unnest(coalesce(p_player_ids, array[]::uuid[])) as u(pid)
        join public.profiles p on p.id = u.pid
        left join lateral (
          select
            count(*) as runs,
            sum(la2.xp_earned) as xp,
            count(distinct (la2.course_id, la2.lesson_id)) as lessons,
            avg(la2.accuracy) as avg_acc,
            max(la2.submitted_at) as last_at
          from public.lesson_attempts la2
          where la2.student_id = u.pid and la2.submitted = true
        ) la on true
        left join lateral (
          select
            count(*) as runs,
            max(ea2.submitted_at) as last_at
          from public.exam_attempts ea2
          where ea2.student_id = u.pid and ea2.submitted = true
        ) ea on true
        where exists (
          select 1
          from public.game_members mem
          join public.games g on g.id = mem.game_id
          where mem.player_id = u.pid
            and g.owner_id = auth.uid()
            and mem.status = 'active'
        )
      ),
      '[]'::jsonb
    )
  );
end;
$$;

revoke all on function public.gm_player_rollups(uuid[]) from public;
revoke all on function public.gm_player_rollups(uuid[]) from anon;
grant execute on function public.gm_player_rollups(uuid[]) to authenticated;

-- ===========================================================================
-- 7. DISCOVERY RPC GRANTS
-- ===========================================================================

revoke all on function public.discover_public_games(text, integer, integer) from public, anon;
grant execute on function public.discover_public_games(text, integer, integer) to authenticated;

revoke all on function public.get_public_game_preview(uuid) from public, anon;
grant execute on function public.get_public_game_preview(uuid) to authenticated;

revoke all on function public.join_public_game(uuid) from public, anon;
grant execute on function public.join_public_game(uuid) to authenticated;
