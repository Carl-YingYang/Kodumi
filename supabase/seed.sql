-- Kodumi backend - seed data
-- Run once after migrations:  supabase db reset   (local)  or
-- supabase db execute --file supabase/seed.sql (linked project) or via Studio SQL editor.
-- Seed data is independent from schema migrations (see docs/VERSIONING.md).

-- ---------------------------------------------------------------------------
-- Course catalog metadata (mirrors data/courses/catalog.json of the Student App)
-- ---------------------------------------------------------------------------
insert into public.courses (id, title, language, difficulty, description, is_available, lesson_count)
values
  ('python-foundations',
   'Python Foundations',
   'python',
   'beginner',
   'Start coding in Python: read real code, trace it, build it and fix it across 15 interactive lessons.',
   true,
   15),
  ('csharp-foundations',
   'C# Foundations',
   'csharp',
   'beginner',
   'Meet the language behind games and apps. Print, trace, variables, conditions and loops across 15 lessons.',
   true,
   15),
  ('javascript-basics',
   'JavaScript Basics',
   'javascript',
   'beginner',
   'Make web pages come alive. Print, react to clicks and build tiny interactive programs.',
   false,
   0),
  ('sql-fundamentals',
   'SQL Fundamentals',
   'sql',
   'beginner',
   'Ask databases questions with SELECT, filter with WHERE and organize data like a pro.',
   false,
   0)
on conflict (id) do update set
  title = excluded.title,
  language = excluded.language,
  difficulty = excluded.difficulty,
  description = excluded.description,
  is_available = excluded.is_available,
  lesson_count = excluded.lesson_count;

-- ---------------------------------------------------------------------------
-- Optional demo accounts (uncomment to create demo students + teacher)
-- Accounts created here use password auth; change the passwords afterwards.
--
-- insert into auth.users (
--   instance_id, id, aud, role, email, encrypted_password,
--   email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
--   created_at, updated_at, confirmation_token, recovery_token,
--   email_change_token_new, email_change
-- ) values (
--   '00000000-0000-0000-0000-000000000000', gen_random_uuid(),
--   'authenticated', 'authenticated', 'teacher@kodumi.local',
--   crypt('change-me-teacher', gen_salt('bf')),
--   now(), '{"provider":"email","providers":["email"]}',
--   '{"role":"teacher","display_name":"Demo Teacher"}',
--   now(), now(), '', '', '', ''
-- );
--
-- Repeat with 'student1@kodumi.local' and raw_user_meta_data '{"role":"student","display_name":"Demo Student 1"}'
-- (the on_auth_user_created trigger creates matching profiles rows automatically).
-- ---------------------------------------------------------------------------
