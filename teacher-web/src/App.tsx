import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './lib/supabase';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import SignUpPage from './pages/SignUpPage';
import UpgradePage from './pages/UpgradePage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import GamesPage from './pages/GamesPage';
import CreateGamePage from './pages/CreateGamePage';
import GameDetailPage from './pages/GameDetailPage';
import PlayersPage from './pages/PlayersPage';
import PlayerDetailPage from './pages/PlayerDetailPage';
import CoursesPage from './pages/CoursesPage';
import MyCoursesPage from './pages/MyCoursesPage';
import AssignmentsPage from './pages/AssignmentsPage';
import AccountPage from './pages/AccountPage';

type AccessState = 'idle' | 'checking' | 'ok' | 'needs_upgrade';

/**
 * Routing + auth/authorization gate for the Game Master Dashboard.
 *
 * Security model (unchanged in substance):
 * - A valid authenticated account is required (Supabase Auth).
 * - Trusted Game Master authorization: once a session exists, the app
 *   verifies the caller's profile role via the profiles table (readable
 *   through RLS). While verifying, nothing is rendered. A teacher-role
 *   profile unlocks the dashboard shell; any other profile (student, or a
 *   missing profile row treated as a student) gets the full-screen Player
 *   upgrade page instead of the shell. Real verification errors fail closed:
 *   the session is signed out and the login screen shows an error.
 * - The real security boundary stays in RLS (`is_teacher()`) policies on the
 *   backend; this gate only prevents rendering the shell.
 * - Sign-up runs through the register-game-master Edge Function, which
 *   creates a confirmed Game Master account (password chosen on the form) and
 *   the client signs in immediately - there is no email verification, no
 *   password-setup page and no game_master_registrations flow anymore.
 *   /signup, /forgot and /reset are reachable without a session; /reset also
 *   stays reachable with a session and always mounts its own page.
 *
 * Visible product identity says "Game Master" and "Player" everywhere;
 * internal database role identifiers keep the legacy 'teacher' value for
 * compatibility.
 */
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [access, setAccess] = useState<AccessState>('idle');
  const [authError, setAuthError] = useState<string | null>(null);
  // Bumped by UpgradePage's onUpgraded to re-run the role check for the same
  // session (the session itself does not change on an upgrade).
  const [roleCheckKey, setRoleCheckKey] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setReady(true);
      return;
    }
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Trusted Game Master authorization: verify the profile role for every
  // session before any dashboard content is rendered. Fail closed on errors.
  useEffect(() => {
    if (!session) {
      setAccess('idle');
      return;
    }
    let cancelled = false;
    setAccess('checking');
    setAuthError(null);
    const supabase = getSupabase();
    supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      // maybeSingle: a session without a profile row must be distinguishable
      // from a read error. Missing row (no error, no data) -> treat as student.
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          // Fail closed: sign out and explain on the login screen.
          setAuthError('Could not verify Game Master access. Please try signing in again.');
          setAccess('idle');
          void supabase.auth.signOut();
          return;
        }
        const role = (data as { role?: string } | null)?.role ?? null;
        setAccess(role === 'teacher' ? 'ok' : 'needs_upgrade');
      });
    return () => {
      cancelled = true;
    };
  }, [session, roleCheckKey]);

  function handleUpgraded() {
    // The role changed server-side for the SAME session: re-run the check.
    setAccess('checking');
    setRoleCheckKey((key) => key + 1);
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="notice-wrap">
        <section className="neo-card notice-card accent-lavender">
          <img src="/companions/ember.png" alt="Ember, a Kodumi pixel companion" className="mascot" />
          <h1>Kodumi Game Master Dashboard</h1>
          <p>
            Supabase is not configured yet. Copy <code>.env.example</code> to{' '}
            <code>.env.local</code> inside <code>teacher-web/</code> and set{' '}
            <code>VITE_SUPABASE_URL</code> plus <code>VITE_SUPABASE_ANON_KEY</code>,
            then restart the dev server or rebuild.
          </p>
          <p className="muted">
            Credentials come from the shared Supabase project used by the Kodumi mobile app
            (Project Settings &gt; API). Only the public anon key belongs here.
          </p>
        </section>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="notice-wrap">
        <div className="loading-state" role="status" aria-live="polite" style={{ width: 260 }}>
          <span className="loading-label">Loading your learning world...</span>
          <span className="skeleton" />
          <span className="skeleton" style={{ width: '80%' }} />
        </div>
      </main>
    );
  }

  if (!session) {
    // Not signed in: the public auth screens are reachable (sign-up with
    // password, forgot password, password reset). They carry their own focused
    // shells, like gates before the dashboard.
    return (
      <Routes>
        <Route path="/login" element={<LoginPage initialError={authError} />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/forgot" element={<ForgotPasswordPage />} />
        <Route path="/reset" element={<ResetPasswordPage session={session} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (access === 'needs_upgrade') {
    // Authenticated Player (or a session without a profile row, treated as a
    // student): the clear upgrade surface is the ONLY screen, rendered without
    // the dashboard shell so deep links cannot leak it. /reset keeps working
    // for signed-in users exactly as it does inside the shell.
    return (
      <Routes>
        <Route path="/reset" element={<ResetPasswordPage session={session} />} />
        <Route path="*" element={<UpgradePage onUpgraded={handleUpgraded} />} />
      </Routes>
    );
  }

  if (access !== 'ok') {
    // A session exists but the Game Master role check has not approved it yet
    // (idle -> checking, or a fail-closed sign-out in flight). No routes are
    // mounted during verification: nothing is revealed and deep links keep
    // their path (no bounce to /login and back to /).
    return (
      <main className="notice-wrap">
        <div className="loading-state" role="status" aria-live="polite" style={{ width: 260 }}>
          <span className="loading-label">Verifying Game Master access...</span>
          <span className="skeleton" />
          <span className="skeleton" style={{ width: '70%' }} />
        </div>
      </main>
    );
  }

  return (
    <Routes>
      {/* /reset is public even with a session: it renders its own state (reset
          form when a matching session exists, guidance otherwise). */}
      <Route path="/reset" element={<ResetPasswordPage session={session} />} />
      <Route
        path="*"
        element={
          <Layout session={session}>
            <Routes>
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="/signup" element={<Navigate to="/" replace />} />
              <Route path="/forgot" element={<Navigate to="/" replace />} />
              <Route path="/" element={<DashboardPage />} />
              <Route path="/games" element={<GamesPage />} />
              <Route path="/games/new" element={<CreateGamePage />} />
              <Route path="/games/:id" element={<GameDetailPage />} />
              <Route path="/players" element={<PlayersPage />} />
              <Route path="/players/:id" element={<PlayerDetailPage />} />
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/my-courses" element={<MyCoursesPage />} />
              <Route path="/assignments" element={<AssignmentsPage />} />
              <Route path="/account" element={<AccountPage session={session} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}
