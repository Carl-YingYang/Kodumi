import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, isSupabaseConfigured } from './lib/supabase';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import StudentDetailPage from './pages/StudentDetailPage';
import CoursesPage from './pages/CoursesPage';
import AccountPage from './pages/AccountPage';

type AccessState = 'idle' | 'checking' | 'ok' | 'rejected';

/**
 * Routing + auth/authorization gate for the Game Master Dashboard.
 *
 * Security model (Phase 1 requirements, unchanged):
 * - A valid authenticated account is required (Supabase Auth).
 * - Trusted Game Master authorization: once a session exists, the app
 *   verifies the caller's profile role server-side (the profiles table,
 *   readable via RLS). While verifying, nothing is rendered; anything other
 *   than the internal Game Master role is signed out immediately and sent
 *   back to the login screen. Fail closed on verification errors too.
 * - The real security boundary stays in RLS (`is_teacher()` policies) on the
 *   backend; this gate only prevents rendering the shell.
 * - No self-registration anywhere in this app.
 *
 * Visible product identity says "Game Master" everywhere; internal database
 * role identifiers keep the legacy 'teacher' value for compatibility.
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
              : 'This account does not have Game Master access. Students sign in from the mobile app.',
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
            Credentials come from the shared Supabase project used by the Student App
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

  if (session && access !== 'ok') {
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

  if (!session) {
    // Not signed in: only the login screen is reachable. It carries its own
    // focused shell like a gate before the dashboard.
    return (
      <Routes>
        <Route path="/login" element={<LoginPage initialError={authError} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Layout session={session}>
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/" element={<DashboardPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/students/:id" element={<StudentDetailPage />} />
        <Route path="/courses" element={<CoursesPage />} />
        <Route path="/account" element={<AccountPage session={session} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
