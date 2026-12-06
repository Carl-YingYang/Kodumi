import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

type Props = {
  /**
   * Authorization message produced by the App-level Game Master role gate
   * (e.g. a student account tried to enter the dashboard). Shown on mount.
   */
  initialError?: string | null;
};

/**
 * Email/password sign-in via Supabase Auth.
 *
 * The App-level gate verifies the caller's profile role after sign-in (fail
 * closed) and re-renders this page with a message when access is denied.
 * There is no self-registration here; Game Master accounts are provisioned
 * by the project owner in Supabase. Backend authorization is enforced by
 * RLS (`is_teacher()`) regardless of what this UI shows.
 */
export default function LoginPage({ initialError = null }: Props) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <div className="login-layout">
        <section className="neo-card login-hero accent-lavender" aria-hidden="true">
          <img src="/companions/ember.png" alt="" className="mascot" />
          <div className="speech-wrap">
            <div className="speech-bubble">Every line of code makes your players stronger!</div>
            <div className="speech-tail" />
          </div>
          <div>
            <p className="login-title">Kodumi Game Master Dashboard</p>
            <p className="login-copy">
              Your web control center for the Kodumi learning world: rosters, lesson
              runs and exam results from the Student App.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="login-heading">
          <p className="kicker">Game Master Access</p>
          <h1 id="login-heading">Welcome, Game Master</h1>
          <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
            Sign in to manage your Kodumi learning world.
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
              placeholder="gamemaster@example.com"
            />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
            />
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
          <p className="login-note">
            Game Master accounts are provisioned by the project owner in Supabase.
            Student accounts sign in from the mobile app only.
          </p>
        </section>
      </div>
    </main>
  );
}
