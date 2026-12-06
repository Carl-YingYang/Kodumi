import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './lib/supabase';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import SignUpPage from './pages/SignUpPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import GamesPage from './pages/GamesPage';
import GameDetailPage from './pages/GameDetailPage';
import PlayersPage from './pages/PlayersPage';
import PlayerDetailPage from './pages/PlayerDetailPage';
import CoursesPage from './pages/CoursesPage';
import AssignmentsPage from './pages/AssignmentsPage';
import AccountPage from './pages/AccountPage';

type AccessState = 'idle' | 'checking' | 'ok' | 'rejected';

/**
 * Routing + auth/authorization gate for the Game Master Dashboard.
 *
 * Security model (unchanged):
 * - A valid authenticated account is required (Supabase Auth).
 * - Trusted Game Master authorization: once a session exists, the app
 *   verifies the caller's profile role server-side (the profiles table,
 *   readable via RLS). While verifying, nothing is rendered; anything other
 *   than the internal Game Master role is signed out immediately and sent
 *   back to the login screen. Fail closed on verification errors too.
 * - The real security boundary stays in RLS (`is_teacher()` policies) on the
 *   backend; this gate only prevents rendering the shell.
 * - Sign-up runs through the register-game-master Edge Function (bootstrap or
 *   invite code required), so /signup, /forgot and /reset are reachable
 *   without a session. /reset always mounts its own page: it shows the reset
 *   form when a recovery session exists and a "link not active" state when
 *   none does, regardless of the gate.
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
  // session before any dashboard content is rendered. Fail closed.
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
      .single()
      .then(({ data, error }) => {
        if (cancelled) return;
        const role = error ? null : (data as { role?: string } | null)?.role ?? null;
        if (role !== 'teacher') {
          setAuthError(
            role === null
              ? 'Could not verify Game Master access. Please try again.'
              : 'This account does not have Game Master access. Players sign in from the mobile app.',
          );
          setAccess('rejected');
          void supabase.auth.signOut();
          return;
        }
        setAccess('ok');
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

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
    // bootstrap/invite code, forgot password, password reset). They carry
    // their own focused shells, like gates before the dashboard.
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

  if (access !== 'ok') {
    // A session exists but the Game Master role check has not approved it yet
    // (idle -> checking, or rejected while sign-out is in flight). No routes
    // are mounted during verification: nothing is revealed and deep links
    // keep their path (no bounce to /login and back to /).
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
      {/* /reset is public even with a session: it renders its own state
          (reset form when a recovery session exists, guidance otherwise). */}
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
              <Route path="/games/:id" element={<GameDetailPage />} />
              <Route path="/players" element={<PlayersPage />} />
              <Route path="/players/:id" element={<PlayerDetailPage />} />
              <Route path="/courses" element={<CoursesPage />} />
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
