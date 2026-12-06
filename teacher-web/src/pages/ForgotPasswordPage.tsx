import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

/**
 * Forgot password: sends the Supabase recovery email with a redirect back to
 * the dashboard's /reset page. The recovery link itself creates the session
 * on /reset (detectSessionInUrl), so nothing else is needed here.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: resetError } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset`,
    });
    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setSent(true);
  }

  return (
    <main className="login-shell">
      <div className="login-layout">
        <section className="neo-card login-hero accent-lavender" aria-hidden="true">
          <img src="/companions/orbit.png" alt="" className="mascot" />
          <div className="speech-wrap">
            <div className="speech-bubble">Lost keys happen to every Game Master!</div>
            <div className="speech-tail" />
          </div>
          <div>
            <p className="login-title">Reset your password</p>
            <p className="login-copy">
              Enter your email and we will send a recovery link that opens the dashboard's
              reset page.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="forgot-heading">
          <p className="kicker">Game Master Access</p>
          <h1 id="forgot-heading">Forgot password?</h1>
          {sent ? (
            <>
              <div className="success-box" role="status" aria-live="polite" style={{ marginTop: 14 }}>
                <MailCheck size={16} aria-hidden="true" />
                <span className="success-text">Recovery email sent. Check your inbox.</span>
              </div>
              <p className="login-note">
                The link opens the password reset page. If nothing arrives within a few
                minutes, check the spam folder and try again.
              </p>
              <Link to="/login" className="btn btn-secondary btn-block" style={{ marginTop: 12 }}>
                Back to sign in
              </Link>
            </>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
                We will email you a link to set a new password.
              </p>
              <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }}>
                <label htmlFor="forgot-email">Email</label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="gamemaster@example.com"
                />
                {error && (
                  <p className="error-box" role="alert" style={{ marginTop: 8 }}>
                    <span className="error-text">{error}</span>
                  </p>
                )}
                <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
                  {busy ? 'Sending...' : 'Send recovery email'}
                </button>
              </form>
              <div className="login-links">
                <Link to="/login" className="login-forgot">
                  Back to sign in
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
