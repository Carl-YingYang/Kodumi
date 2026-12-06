-- Kodumi backend - initial schema
-- Component: Supabase backend (deployed independently via Supabase CLI)
-- Mirrors the offline-first Student App domain (see docs/ARCHITECTURE.md).
-- Course metadata mirrors data/courses/catalog.json; attempt tables mirror
-- the local SQLite lesson_attempts / exam_attempts shapes (src/database/schema.ts).

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profiles (identity + role for both students and teachers)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'teacher')),
  display_name text not null default 'Student',
  created_at timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

-- Auto-create a profile whenever a new auth user signs up.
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
    coalesce(nullif(new.raw_user_meta_data ->> 'role', ''), 'student'),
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

-- ---------------------------------------------------------------------------
-- Courses (metadata mirror of the bundled course catalog)
-- ---------------------------------------------------------------------------
create table if not exists public.courses (
  id text primary key,
  title text not null,
  language text not null,
  difficulty text not null default 'beginner',
  description text not null default '',
  is_available boolean not null default false,
  lesson_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Lesson attempts (one row per finished lesson run, mirrors lesson_attempts)
-- ---------------------------------------------------------------------------
create table if not exists public.lesson_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id text not null,
  lesson_id text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_sec integer not null default 0,
  submitted boolean not null default false,
  first_correct integer not null default 0,
  total integer not null default 0,
  accuracy numeric not null default 0,
  xp_earned integer not null default 0,
  mistakes jsonb not null default '[]',
  corrected integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists lesson_attempts_student_idx on public.lesson_attempts (student_id, created_at desc);
create index if not exists lesson_attempts_course_idx on public.lesson_attempts (course_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Exam attempts (one row per exam run, mirrors exam_attempts)
-- ---------------------------------------------------------------------------
create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  course_id text not null,
  exam_id text not null,
  kind text not null check (kind in ('module', 'course', 'jump_ahead')),
  seed text not null default '',
  question_ids jsonb not null default '[]',
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_sec integer not null default 0,
  answers jsonb not null default '{}',
  score numeric not null default 0,
  passed boolean not null default false,
  submitted boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists exam_attempts_student_idx on public.exam_attempts (student_id, created_at desc);
create index if not exists exam_attempts_course_idx on public.exam_attempts (course_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Students manage only their own rows. Teachers read everything but cannot
-- write student progress. Courses are read-only for authenticated clients.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lesson_attempts enable row level security;
alter table public.exam_attempts enable row level security;

-- Helper: is the current user a teacher?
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

-- profiles
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles: teachers read all" on public.profiles;
create policy "profiles: teachers read all" on public.profiles
  for select using (public.is_teacher());

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update using (auth.uid() = id);

-- courses
drop policy if exists "courses: authenticated read" on public.courses;
create policy "courses: authenticated read" on public.courses
  for select using (auth.role() = 'authenticated');

-- lesson_attempts
drop policy if exists "lesson_attempts: insert own" on public.lesson_attempts;
create policy "lesson_attempts: insert own" on public.lesson_attempts
  for insert with check (auth.uid() = student_id);

drop policy if exists "lesson_attempts: read own" on public.lesson_attempts;
create policy "lesson_attempts: read own" on public.lesson_attempts
  for select using (auth.uid() = student_id);

drop policy if exists "lesson_attempts: teachers read all" on public.lesson_attempts;
create policy "lesson_attempts: teachers read all" on public.lesson_attempts
  for select using (public.is_teacher());

drop policy if exists "lesson_attempts: update own" on public.lesson_attempts;
create policy "lesson_attempts: update own" on public.lesson_attempts
  for update using (auth.uid() = student_id);

-- exam_attempts
drop policy if exists "exam_attempts: insert own" on public.exam_attempts;
create policy "exam_attempts: insert own" on public.exam_attempts
  for insert with check (auth.uid() = student_id);

drop policy if exists "exam_attempts: read own" on public.exam_attempts;
create policy "exam_attempts: read own" on public.exam_attempts
  for select using (auth.uid() = student_id);

drop policy if exists "exam_attempts: teachers read all" on public.exam_attempts;
create policy "exam_attempts: teachers read all" on public.exam_attempts
  for select using (public.is_teacher());

drop policy if exists "exam_attempts: update own" on public.exam_attempts;
create policy "exam_attempts: update own" on public.exam_attempts
  for update using (auth.uid() = student_id);
