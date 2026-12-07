
-- Kodumi backend - migration 00006
-- Fix recursive RLS policies for Game Master custom course associations.
--
-- The custom_courses member-read policy queries game_custom_courses.
-- The game_custom_courses owner-manage policy previously queried
-- custom_courses directly, creating a circular RLS dependency.
--
-- A SECURITY DEFINER helper performs the ownership check outside the
-- caller's custom_courses RLS evaluation, breaking the recursion.

create or replace function public.owns_custom_course(
  p_custom_course_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.custom_courses cc
    where cc.id = p_custom_course_id
      and cc.owner_id = (select auth.uid())
  );
$$;

-- Only authenticated users need this helper for the RLS policy.
revoke all on function public.owns_custom_course(uuid) from public;
grant execute on function public.owns_custom_course(uuid) to authenticated;

-- Replace the recursive policy check with the SECURITY DEFINER helper.
drop policy if exists "game_custom_courses: owner manages"
  on public.game_custom_courses;

create policy "game_custom_courses: owner manages"
  on public.game_custom_courses
  for all
  to authenticated
  using (public.owns_game(game_id))
  with check (
    public.owns_game(game_id)
    and public.owns_custom_course(custom_course_id)
  );
