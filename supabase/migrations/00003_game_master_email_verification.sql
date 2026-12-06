-- Kodumi backend - migration 00003
-- Game Master email verification lifecycle.
--
-- APPEND-ONLY: 00001 and 00002 are already applied and are never edited.
-- Everything below is additive (one new table + indexes + RLS policy +
-- updated_at trigger). No existing table, column, policy or function is
-- dropped or altered.
--
-- Why this table exists
-- ---------------------
-- Before this migration, register-game-master created the auth user with
-- admin.createUser() and promoted the profile to 'teacher' immediately. That
-- produced an UNVERIFIED Game Master holding the trusted role whenever the
-- hosted project had email confirmations enabled (admin.createUser never
-- sends an email). Because the profile already said 'teacher', the bootstrap
-- lock ("refuse while a Game Master exists") was consumed by an abandoned
-- registration and the initial registration flow could lock permanently.
--
-- New lifecycle (implemented by the Edge Functions):
--   1. register-game-master invites the email via Supabase Auth
--      (auth.admin.inviteUserByEmail) -> Supabase Auth itself sends a real
--      invitation email. The profile is NOT promoted here.
--   2. The invite link lands on the web dashboard /setup route; the new
--      Game Master sets their password (verified email = trusted session).
--   3. complete-game-master-setup (JWT-verified Edge Function) re-checks,
--      with the admin API, that the email is actually confirmed and that a
--      pending registration row exists, then promotes the profile to
--      'teacher' and consumes the invite / closes the bootstrap.
--
-- Consequences:
--   * 'teacher' profiles only ever exist for VERIFIED accounts.
--   * The bootstrap lock ("profiles.role = 'teacher' count > 0") therefore
--     only closes after the first Game Master is fully provisioned; an
--     abandoned or expired registration can never lock it. Abandoned
--     registrations stay unverified Player profiles with no password.
--   * Safe recovery: re-registering the same email re-sends the invitation
--     and refreshes this row's expiry (rows are soft-expired; completion
--     refuses rows older than expires_at).

-- ---------------------------------------------------------------------------
-- Pending Game Master registrations (service-role managed; the auth user can
-- read their own row through RLS so the dashboard can route a pending
-- session to the /setup page instead of rejecting it).
-- ---------------------------------------------------------------------------
create table if not exists public.game_master_registrations (
  id uuid primary key default gen_random_uuid(),
  -- 'bootstrap' (first Game Master), 'invite' (invited code), 'open' (dev-only mode)
  mode text not null check (mode in ('bootstrap', 'invite', 'open')),
  email text not null,
  display_name text not null,
  -- auth user id once the invitation email was requested successfully
  user_id uuid,
  -- invite row this registration came from (null for bootstrap/open)
  invite_id uuid references public.game_master_invites (id) on delete set null,
  -- when an invitation email delivery request actually succeeded
  invite_sent_at timestamptz,
  -- 'invited' = waiting for the Game Master to verify + set a password,
  -- 'completed' = email verified and profile promoted to 'teacher'
  status text not null default 'invited' check (status in ('invited', 'completed')),
  completed_at timestamptz,
  -- completion is refused after this moment; re-registering refreshes it
  expires_at timestamptz not null default (now() + interval '72 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_master_registrations_email_idx
  on public.game_master_registrations (lower(email), status);

create index if not exists game_master_registrations_user_idx
  on public.game_master_registrations (user_id)
  where user_id is not null;

-- RLS: a signed-in user may read their own registration row (pending-state
-- detection in the web dashboard). Nobody else reads or writes through
-- client keys; the Edge Functions use the service role.
alter table public.game_master_registrations enable row level security;

drop policy if exists "game_master_registrations: user reads own" on public.game_master_registrations;
create policy "game_master_registrations: user reads own"
  on public.game_master_registrations
  for select
  to authenticated
  using (auth.uid() = user_id);

-- updated_at maintenance (shared trigger function from migration 00002)
drop trigger if exists game_master_registrations_touch on public.game_master_registrations;
create trigger game_master_registrations_touch
  before update on public.game_master_registrations
  for each row execute function public.touch_updated_at();
