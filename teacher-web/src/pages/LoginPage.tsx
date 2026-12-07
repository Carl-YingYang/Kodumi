import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

type Props = {
  /**
   * Authorization message produced by the App-level instructor role gate
   * (e.g. a learner account tried to enter the dashboard). Shown on mount.
   */
  initialError?: string | null;
};

/**
 * Email/password sign-in via Supabase Auth.
 *
 * The App-level gate verifies the caller's profile role after sign-in (fail
 * closed) and either enters the dashboard or shows the learner-account
 * upgrade screen. New instructors register through the OPEN /signup page
 * (display name, email and a password chosen on the form). Backend
 * authorization is enforced by RLS (`is_teacher()`) regardless of what this
 * UI shows.
 */
export default function LoginPage({ initialError = null }: Props) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await getSupabase().auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setBusy(false);
      setError(signInError.message);
      return;
    }
    // Session is set; the App-level gate takes it from here (verify role,
    // then either enter the dashboard or return to this page with a message).
    setBusy(false);
    navigate('/');
  }

  return (
    <main className="login-shell">
      <section className="neo-card login-card auth-card" aria-labelledby="login-heading">
        <img src="/companions/ember.png" alt="" className="mascot mascot-sm" />
        <p className="kicker" style={{ marginTop: 10 }}>Sign in</p>
        <h1 id="login-heading">Kodumi for Instructors</h1>
        <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
          Sign in to manage your classes.
        </p>
        <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <label htmlFor="password">Password</label>
          <div style={{ position: 'relative' }}>
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              style={{ paddingRight: 58, width: '100%' }}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              style={{
                position: 'absolute',
                top: '50%',
                right: 5,
                transform: 'translateY(-50%)',
                width: 44,
                height: 44,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--ink)',
                borderRadius: 12,
              }}
            >
              {showPassword ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>
          {error && (
            <p className="error-box" role="alert">
              <span className="error-text">{error}</span>
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
            <LogIn size={16} aria-hidden="true" />
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <div className="login-links">
          <Link to="/signup" className="btn btn-secondary btn-block">
            Create instructor account
          </Link>
          <Link to="/forgot" className="login-forgot">
            Forgot password?
          </Link>
        </div>
      </section>
    </main>
  );
}
