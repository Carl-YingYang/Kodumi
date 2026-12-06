import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { MailCheck } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

type Props = {
  /** Current session, if the invitation link already created one. */
  session: Session | null;
};

type CompletionError =
  | 'no_pending_registration'
  | 'registration_expired'
  | 'invite_expired'
  | 'invite_exhausted'
  | 'bootstrap_closed'
  | 'email_not_verified'
  | 'not_authenticated'
  | 'server_error';

const COMPLETION_ERROR_MESSAGES: Record<CompletionError, string> = {
  no_pending_registration:
    'This setup link has already been used or is not linked to a pending Game Master registration. If your account is already set up, just sign in.',
  registration_expired:
    'This registration has expired. Register again on the sign-up page and open the newest setup link from your inbox.',
  invite_expired:
    'The invite behind this registration has expired. Ask an existing Game Master for a fresh invite and register again.',
  invite_exhausted:
    'The invite behind this registration has already been used up. Ask an existing Game Master for a fresh invite and register again.',
  bootstrap_closed:
    'The first Game Master slot has already been claimed while this registration was pending. Ask an existing Game Master for an invite instead.',
  email_not_verified:
    'Your email is not verified yet. Open the verification link from your inbox, then return here.',
  not_authenticated:
    'Your session has expired. Open the setup link from your email again to continue.',
  server_error:
    'Something went wrong while granting Game Master access. Your password is set - try opening the setup link once more, or contact the operator.',
};

function passwordProblem(password: string): string | null {
  if (password.length < 8) {
    return 'Passwords need at least 8 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Passwords need at least one letter and one number.';
  }
  return null;
}

/**
 * Game Master password setup page - the verification callback of the
 * invitation flow. The invitation email link lands here (via the Supabase
 * Auth verify endpoint) and supabase-js (detectSessionInUrl) turns it into
 * a session, so the password form renders whenever a session exists -
 * including sessions created right now by the link. Without any session the
 * page shows a clear "link not active" state instead of a dead form.
 *
 * On submit it sets the password and calls the JWT-verified
 * complete-game-master-setup Edge Function, which is the only place that
 * grants the trusted Game Master role (and only for a verified email with a
 * pending registration, so unverified accounts never hold the role).
 */
export default function SetupAccountPage({ session: initialSession }: Props) {
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(initialSession);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    // The invitation link may still be converting into a session while this
    // page mounts; track it so the form appears as soon as it is ready.
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') {
        setSession((current) => newSession ?? current);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession((current) => current ?? data.session);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const issue = passwordProblem(password);
    if (issue) {
      setError(issue);
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const supabase = getSupabase();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setBusy(false);
        setError(
          'The password could not be set. The setup link may have expired - open the newest link from your inbox or register again.',
        );
        return;
      }

      // Grant the trusted Game Master role server-side (verified email +
      // pending registration are re-checked by the function).
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
      if (!accessToken) {
        setBusy(false);
        setError(COMPLETION_ERROR_MESSAGES.not_authenticated);
        return;
      }

      const response = await fetch(`${supabaseUrl}/functions/v1/complete-game-master-setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
        body: '{}',
      });

      let payload: { status?: string; error?: string } | null = null;
      try {
        payload = (await response.json()) as { status?: string; error?: string };
      } catch {
        payload = null;
      }

      if (!response.ok || payload?.status !== 'ok') {
        setBusy(false);
        const code = (payload?.error ?? 'server_error') as CompletionError;
        setError(COMPLETION_ERROR_MESSAGES[code] ?? COMPLETION_ERROR_MESSAGES.server_error);
        return;
      }

      setBusy(false);
      setDone(true);
    } catch {
      setBusy(false);
      setError('Could not reach the setup service. Check your connection and try again.');
    }
  }

  if (!session) {
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="setup-heading">
          <p className="kicker">Game Master Setup</p>
          <h1 id="setup-heading">Setup link not active</h1>
          <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
            There is no active setup session on this page. Setup links are single-use and
            expire. Open the newest link from your invitation email, or register again.
          </p>
          <div className="login-links" style={{ marginTop: 16 }}>
            <Link to="/signup" className="btn btn-secondary btn-block">
              Register again
            </Link>
            <Link to="/login" className="login-forgot">
              Already set up? Sign in
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (done) {
    // Game Master access is granted; the dashboard gate now approves the
    // session (the role check re-runs whenever the session changes).
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="setup-done-heading">
          <div className="success-box" role="status" aria-live="polite">
            <MailCheck size={16} aria-hidden="true" />
            <span className="success-text">Email verified and password set.</span>
          </div>
          <p className="login-note">Opening your Game Master dashboard...</p>
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 12 }}
            onClick={() => navigate('/')}
          >
            Go to the dashboard now
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="login-shell">
      <div className="login-layout">
        <section className="neo-card login-hero accent-lavender" aria-hidden="true">
          <img src="/companions/ember.png" alt="" className="mascot" />
          <div className="speech-wrap">
            <div className="speech-bubble">Email verified - claim your keys!</div>
            <div className="speech-tail" />
          </div>
          <div>
            <p className="login-title">Set your Game Master password</p>
            <p className="login-copy">
              Your email is verified. Pick a strong password with at least 8 characters, one
              letter and one number, and your Game Master access is unlocked.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="setup-form-heading">
          <p className="kicker">Game Master Setup</p>
          <h1 id="setup-form-heading">Finish setting up your account</h1>
          <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }}>
            <label htmlFor="setup-password">New password</label>
            <input
              id="setup-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters, one letter and one number"
            />
            <label htmlFor="setup-confirm-password">Confirm new password</label>
            <input
              id="setup-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your new password"
            />
            {error && (
              <p className="error-box" role="alert" style={{ marginTop: 8 }}>
                <span className="error-text">{error}</span>
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
              {busy ? 'Setting up...' : 'Set password and finish'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
