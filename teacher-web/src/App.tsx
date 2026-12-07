import { Suspense, lazy, useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './lib/supabase';
import Layout from './components/Layout';

// Every page is code-split; route chunks load behind a shared page skeleton.
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SignUpPage = lazy(() => import('./pages/SignUpPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const UpgradePage = lazy(() => import('./pages/UpgradePage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const GamesPage = lazy(() => import('./pages/GamesPage'));
const CreateGamePage = lazy(() => import('./pages/CreateGamePage'));
const GameDetailPage = lazy(() => import('./pages/GameDetailPage'));
const PlayerDetailPage = lazy(() => import('./pages/PlayerDetailPage'));
const CoursesPage = lazy(() => import('./pages/CoursesPage'));
const MyCoursesPage = lazy(() => import('./pages/MyCoursesPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

type AccessState = 'idle' | 'checking' | 'ok' | 'needs_upgrade';

/** Full-page placeholder shown while a lazily loaded route chunk arrives. */
function PageSkeleton() {
  return (
    <div className="page-skeleton" role="status" aria-live="polite" aria-label="Loading page">
      <span className="page-skeleton-bar" style={{ width: '36%' }} />
      <span className="page-skeleton-bar" style={{ width: '62%' }} />
      <span className="page-skeleton-bar" style={{ width: '48%' }} />
    </div>
  );
}

/**
 * Routing + auth/authorization gate for the instructor web app.
 *
 * Security model (unchanged in substance):
 * - A valid authenticated account is required (Supabase Auth).
 * - Trusted instructor authorization: once a session exists, the app
 *   verifies the caller's profile role via the profiles table (readable
 *   through RLS). While verifying, nothing is rendered. A teacher-role
 *   profile unlocks the dashboard shell; any other profile (a learner
 *   account, or a missing profile row treated as a learner) gets the
 *   full-screen upgrade page instead of the shell. Real verification errors
 *   fail closed: the session is signed out and the login screen shows an
 *   error.
 * - The real security boundary stays in RLS (`is_teacher()`) policies on the
 *   backend; this gate only prevents rendering the shell.
 * - Sign-up runs through the register-game-master Edge Function, which
 *   creates a confirmed instructor account (password chosen on the form) and
 *   the client signs in immediately - there is no email verification, no
 *   password-setup page and no game_master_registrations flow anymore.
 *   /signup, /forgot and /reset are reachable without a session; /reset also
 *   stays reachable with a session and always mounts its own page.
 *
 * All pages are lazily loaded behind <Suspense>. Internal database role
 * identifiers keep the legacy 'teacher' value for compatibility.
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

  // Trusted instructor authorization: verify the profile role for every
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
      // from a read error. Missing row (no error, no data) -> treat as learner.
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          // Fail closed: sign out and explain on the login screen.
          setAuthError('We couldn’t confirm your instructor account. Please sign in again.');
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
          <h1>Kodumi for Instructors</h1>
          <p>
            Supabase is not configured yet. Copy <code>.env.example</code> to{' '}
            <code>.env.local</code> inside <code>teacher-web/</code>, set{' '}
            <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then
            restart the dev server or rebuild.
          </p>
          <p className="muted">
            Copy both values from the shared Supabase project used by the Kodumi mobile
            app (Project Settings &gt; API) - only the public anon key belongs here.
          </p>
        </section>
      </main>
    );
  }

  if (!ready) {
    return (
      <main className="notice-wrap">
        <div className="loading-state" role="status" aria-live="polite" style={{ width: 260 }}>
          <span className="loading-label">Signing you in...</span>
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
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/login" element={<LoginPage initialError={authError} />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/forgot" element={<ForgotPasswordPage />} />
          <Route path="/reset" element={<ResetPasswordPage session={session} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    );
  }

  if (access === 'needs_upgrade') {
    // Authenticated learner account (or a session without a profile row,
    // treated as a learner): the clear upgrade surface is the ONLY screen,
    // rendered without the dashboard shell so deep links cannot leak it.
    // /reset keeps working for signed-in users exactly as it does inside the
    // shell.
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/reset" element={<ResetPasswordPage session={session} />} />
          <Route path="*" element={<UpgradePage onUpgraded={handleUpgraded} />} />
        </Routes>
      </Suspense>
    );
  }

  if (access !== 'ok') {
    // A session exists but the instructor role check has not approved it yet
    // (idle -> checking, or a fail-closed sign-out in flight). No routes are
    // mounted during verification: nothing is revealed and deep links keep
    // their path (no bounce to /login and back to /).
    return (
      <main className="notice-wrap">
        <div className="loading-state" role="status" aria-live="polite" style={{ width: 260 }}>
          <span className="loading-label">Checking your account...</span>
          <span className="skeleton" />
          <span className="skeleton" style={{ width: '70%' }} />
        </div>
      </main>
    );
  }

  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        {/* /reset is public even with a session: it renders its own state (reset
            form when a matching session exists, guidance otherwise). */}
        <Route path="/reset" element={<ResetPasswordPage session={session} />} />
        <Route
          path="*"
          element={
            <Layout session={session}>
              <Suspense fallback={<PageSkeleton />}>
                <Routes>
                  <Route path="/login" element={<Navigate to="/" replace />} />
                  <Route path="/signup" element={<Navigate to="/" replace />} />
                  <Route path="/forgot" element={<Navigate to="/" replace />} />
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/games" element={<GamesPage />} />
                  <Route path="/games/new" element={<CreateGamePage />} />
                  <Route path="/games/:id" element={<GameDetailPage />} />
                  {/* /players and /assignments duplicated the per-class tabs;
                      old bookmarks now redirect home. Learner detail stays
                      reachable at /players/:id. */}
                  <Route path="/players" element={<Navigate to="/" replace />} />
                  <Route path="/players/:id" element={<PlayerDetailPage />} />
                  <Route path="/courses" element={<CoursesPage />} />
                  <Route path="/my-courses" element={<MyCoursesPage />} />
                  <Route path="/assignments" element={<Navigate to="/" replace />} />
                  <Route path="/account" element={<AccountPage session={session} />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </Layout>
          }
        />
      </Routes>
    </Suspense>
  );
}
