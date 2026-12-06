-- Kodumi backend - migration 00004
-- Game Master custom learning content (JSON courses) + open registration support.
--
-- APPEND-ONLY discipline: 00001, 00002 and 00003 are already applied and are
-- never edited. This migration is additive except for two safe, deliberate
-- schema adjustments on tables introduced by 00002 (no data is lost):
--   1. game_assignments loses its hard FK to the catalog `courses` table so
--      assignments can also target Game Master custom courses. Integrity is
--      enforced by a SECURITY DEFINER trigger that validates the course id
--      against BOTH the catalog and custom courses.
--   2. public.get_game_overview is replaced (create or replace) to include the
--      custom courses attached to a Game.
--
-- Custom content model
-- --------------------
-- Custom courses are created on the Game Master Dashboard from a versioned
-- JSON document (schemaVersion "1.0") shaped after the Player app's bundled
-- course model (modules -> lessons -> questions). The JSON is validated on
-- the trusted backend (save-custom-course Edge Function) BEFORE persistence;
-- clients never write `custom_courses.content` directly, so RLS grants only
-- SELECT. Association rows (game_custom_courses) are plain id pairs and are
-- safe to manage through RLS by the owning Game Master.
--
-- Ownership and access
-- ---------------------
--   * A custom course belongs to exactly one Game Master (owner_id).
--   * The owner reads their own courses; Players (and Game Masters) who are
--     active members of a Game that attached the course may read it too.
--   * Another Game Master's private (unattached) custom content is never
--     readable - no broad policies.
--   * Deleting learning content that still has Player progress is refused by
--     the save-custom-course Edge Function (safe deletion policy); detaching
--     from a Game never deletes the content itself.

-- ---------------------------------------------------------------------------
-- Association table first (custom_courses RLS references it)
-- ---------------------------------------------------------------------------
create table if not exists public.game_custom_courses (
  game_id uuid not null references public.games (id) on delete cascade,
  custom_course_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (game_id, custom_course_id)
);

-- ---------------------------------------------------------------------------
-- Custom course content (JSON validated server-side; read-only for clients)
-- ---------------------------------------------------------------------------
create table if not exists public.custom_courses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  language text not null default 'en' check (char_length(language) <= 24),
  difficulty text not null default 'beginner'
    check (difficulty in ('beginner', 'intermediate', 'advanced')),
  -- Derived from the JSON content on every save (kept denormalized for cheap
  -- listings and assignment pickers).
  lesson_count integer not null default 0 check (lesson_count between 0 and 500),
  -- The full validated custom course document (schemaVersion "1.0").
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists custom_courses_owner_idx
  on public.custom_courses (owner_id, updated_at desc);

-- FK for the association table (created after custom_courses)
alter table public.game_custom_courses
  add constraint game_custom_courses_custom_course_fkey
  foreign key (custom_course_id) references public.custom_courses (id) on delete cascade;

create index if not exists game_custom_courses_course_idx
  on public.game_custom_courses (custom_course_id);

-- ---------------------------------------------------------------------------
-- RLS: custom_courses is client-READ-ONLY (owner + game members). All writes
-- go through the save-custom-course Edge Function (service role) so content
-- is always validated first.
-- ---------------------------------------------------------------------------
alter table public.custom_courses enable row level security;
alter table public.game_custom_courses enable row level security;

drop policy if exists "custom_courses: owner reads own" on public.custom_courses;
create policy "custom_courses: owner reads own"
  on public.custom_courses
  for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "custom_courses: game members read" on public.custom_courses;
create policy "custom_courses: game members read"
  on public.custom_courses
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.game_custom_courses gcc
      join public.game_members gm on gm.game_id = gcc.game_id
      where gcc.custom_course_id = custom_courses.id
        and gm.player_id = auth.uid()
        and gm.status = 'active'
    )
  );

-- Associations: the owning Game Master manages them through RLS (attach and
-- detach never touch the course content itself). Ownership of the custom
-- course is verified on insert so a Game Master cannot attach content they
-- do not own.
drop policy if exists "game_custom_courses: owner manages" on public.game_custom_courses;
create policy "game_custom_courses: owner manages"
  on public.game_custom_courses
  for all
  to authenticated
  using (public.owns_game(game_id))
  with check (
    public.owns_game(game_id)
    and exists (
      select 1 from public.custom_courses cc
      where cc.id = custom_course_id and cc.owner_id = auth.uid()
    )
  );

drop policy if exists "game_custom_courses: members read" on public.game_custom_courses;
create policy "game_custom_courses: members read"
  on public.game_custom_courses
  for select
  to authenticated
  using (public.is_active_game_member(game_id));

-- ---------------------------------------------------------------------------
-- game_assignments: allow custom courses as assignment targets.
-- The 00002 hard FK (course_id -> courses.id) is replaced by a trigger that
-- accepts ids from either the catalog (courses) or custom_courses. Existing
-- rows are unaffected; deleting a catalog course no longer silently cascades
-- published assignments away.
-- ---------------------------------------------------------------------------
alter table public.game_assignments
  drop constraint if exists game_assignments_course_id_fkey;

create or replace function public.validate_assignment_course()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.course_id is null then
    raise exception 'invalid_course';
  end if;
  if not exists (select 1 from public.courses c where c.id = new.course_id)
     and not (
       -- Only attempt the uuid cast for uuid-shaped ids (catalog ids are slugs).
       new.course_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       and exists (select 1 from public.custom_courses cc where cc.id = new.course_id::uuid)
     ) then
    raise exception 'invalid_course';
  end if;
  return new;
end;
$$;

drop trigger if exists game_assignments_validate_course on public.game_assignments;
create trigger game_assignments_validate_course
  before insert or update of course_id on public.game_assignments
  for each row execute function public.validate_assignment_course();

-- ---------------------------------------------------------------------------
-- get_game_overview: include the Game's custom courses so the Player app can
-- list them alongside the catalog courses (players read the full content via
-- the custom_courses RLS member policy).
-- ---------------------------------------------------------------------------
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
    ),
    'custom_courses', (
      select coalesce(
        jsonb_agg(jsonb_build_object(
          'id', cc.id, 'title', cc.title, 'description', cc.description,
          'language', cc.language, 'difficulty', cc.difficulty,
          'lesson_count', cc.lesson_count, 'updated_at', cc.updated_at
        ) order by gcc.added_at),
        '[]'::jsonb
      )
      from public.game_custom_courses gcc
      join public.custom_courses cc on cc.id = gcc.custom_course_id
      where gcc.game_id = v_game.id
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- updated_at maintenance for the new tables (shared trigger from 00002)
-- ---------------------------------------------------------------------------
drop trigger if exists custom_courses_touch on public.custom_courses;
create trigger custom_courses_touch
  before update on public.custom_courses
  for each row execute function public.touch_updated_at();
