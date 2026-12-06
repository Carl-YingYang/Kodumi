import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { KeyRound } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

type Props = {
  /** Current session, if the recovery link already created one. */
  session: Session | null;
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
 * Password reset page. The recovery link lands here and supabase-js
 * (detectSessionInUrl) turns it into a session, so the reset form renders
 * whenever a session exists - including sessions created right now by the
 * link. Without any session the page shows a clear "link not active" state
 * pointing back to /forgot instead of rendering a dead form.
 */
export default function ResetPasswordPage({ session: initialSession }: Props) {
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(initialSession);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    // The recovery link may still be converting into a session while this
    // page mounts; track it so the form appears as soon as it is ready.
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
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
    const { error: updateError } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(
        updateError.message === 'New password should be different from the old password.'
          ? 'The new password must be different from the old one.'
          : 'The password could not be updated. The reset link may have expired - request a new one.',
      );
      return;
    }
    setDone(true);
  }

  function goToSignIn() {
    // The recovery session ends here; the Game Master signs in fresh.
    void getSupabase().auth.signOut();
    navigate('/login');
  }

  if (!session) {
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="reset-heading">
          <p className="kicker">Game Master Access</p>
          <h1 id="reset-heading">Password reset link not active</h1>
          <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
            There is no active recovery session on this page. Reset links are single-use and
            expire quickly. Open the link from your latest recovery email, or request a new
            one.
          </p>
          <Link to="/forgot" className="btn btn-secondary btn-block" style={{ marginTop: 16 }}>
            Request a new reset link
          </Link>
        </section>
      </main>
    );
  }

  if (done) {
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="reset-done-heading">
          <div className="success-box" role="status" aria-live="polite">
            <KeyRound size={16} aria-hidden="true" />
            <span className="success-text">Your password has been updated.</span>
          </div>
          <p className="login-note">
            Sign in with your new password to return to the dashboard.
          </p>
          <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={goToSignIn}>
            Go to sign in
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="login-shell">
      <div className="login-layout">
        <section className="neo-card login-hero accent-lavender" aria-hidden="true">
          <img src="/companions/moss.png" alt="" className="mascot" />
          <div className="speech-wrap">
            <div className="speech-bubble">New keys, new adventures!</div>
            <div className="speech-tail" />
          </div>
          <div>
            <p className="login-title">Set a new password</p>
            <p className="login-copy">
              Pick a strong password with at least 8 characters, one letter and one number.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="reset-form-heading">
          <p className="kicker">Game Master Access</p>
          <h1 id="reset-form-heading">Set a new password</h1>
          <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }}>
            <label htmlFor="reset-password">New password</label>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters, one letter and one number"
            />
            <label htmlFor="reset-confirm-password">Confirm new password</label>
            <input
              id="reset-confirm-password"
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
              {busy ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
