import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

/**
 * Friendly human messages for every error code the register-game-master
 * Edge Function can return (plus generic network failures).
 */
const SIGNUP_ERROR_MESSAGES: Record<string, string> = {
  missing_fields: 'Please fill in every field to create your account.',
  weak_password: 'Passwords need at least 8 characters, including at least one letter and one number.',
  invalid_email: 'That email address does not look valid. Please check it and try again.',
  bad_display_name: 'Display names need 2 to 40 characters. Letters, numbers, spaces and simple punctuation work best.',
  invalid_code: 'That code is not recognized. Double-check the bootstrap or invite code and try again.',
  expired_code: 'That code has expired. Ask an existing Game Master for a fresh invite code.',
  used_code: 'That code has already been used. Invite codes are single-use unless marked otherwise.',
  email_bound_mismatch: 'This invite code is bound to a different email address. Sign up with the invited email.',
  email_in_use: 'An account with that email already exists. Try signing in instead.',
  rate_limited: 'Too many sign-up attempts right now. Please wait a moment and try again.',
  signup_disabled: 'Game Master sign-up is currently disabled on the backend.',
  server_error: 'Something went wrong on the backend while creating your account. Please try again.',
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
 * Game Master sign-up through the public register-game-master Edge Function
 * (plain fetch with the anon key; supabase-js functions.invoke is not used).
 * A bootstrap code creates the very first Game Master; later Game Masters
 * register with an invite code. On success the new account is signed in with
 * email + password. When email confirmation is enabled the backend answers
 * confirmation_pending and the page shows a "check your email" state.
 */
export default function SignUpPage() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedName = displayName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      setError('Display names need 2 to 40 characters.');
      return;
    }
    const passwordIssue = passwordProblem(password);
    if (passwordIssue) {
      setError(passwordIssue);
      return;
    }
    if (password !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
      const body: Record<string, string> = {
        display_name: trimmedName,
        email: email.trim(),
        password,
      };
      const trimmedCode = code.trim();
      if (trimmedCode) body.code = trimmedCode;

      const response = await fetch(`${supabaseUrl}/functions/v1/register-game-master`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey },
        body: JSON.stringify(body),
      });

      let payload: { status?: string; error?: string } | null = null;
      try {
        payload = (await response.json()) as { status?: string; error?: string };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const errorCode = payload?.error ?? 'server_error';
        setError(SIGNUP_ERROR_MESSAGES[errorCode] ?? 'Sign-up failed. Please try again.');
        setBusy(false);
        return;
      }

      if (payload?.status === 'confirmation_pending') {
        setPendingConfirmation(true);
        setBusy(false);
        return;
      }

      if (payload?.status !== 'ok') {
        setError(SIGNUP_ERROR_MESSAGES.server_error);
        setBusy(false);
        return;
      }

      // Account created without a session; sign in with the new credentials.
      const { error: signInError } = await getSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(
          'Your account was created, but signing in failed. Please sign in from the login page.',
        );
        setBusy(false);
        return;
      }
      setBusy(false);
      navigate('/');
    } catch {
      setError('Could not reach the sign-up service. Check your connection and try again.');
      setBusy(false);
    }
  }

  if (pendingConfirmation) {
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="signup-pending-heading">
          <img src="/companions/mochi.png" alt="" className="mascot mascot-sm" />
          <h1 id="signup-pending-heading" style={{ marginTop: 12 }}>Check your email</h1>
          <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
            Your Game Master account is almost ready. We sent a confirmation link to{' '}
            <strong>{email.trim()}</strong>. Confirm your email, then sign in.
          </p>
          <Link to="/login" className="btn btn-secondary btn-block" style={{ marginTop: 16 }}>
            Back to sign in
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="login-shell">
      <div className="login-layout">
        <section className="neo-card login-hero accent-lavender" aria-hidden="true">
          <img src="/companions/nimbus.png" alt="" className="mascot" />
          <div className="speech-wrap">
            <div className="speech-bubble">A new Game Master joins the world!</div>
            <div className="speech-tail" />
          </div>
          <div>
            <p className="login-title">Create your Game Master account</p>
            <p className="login-copy">
              Build Games, invite Players and follow every lesson run and exam from the
              dashboard.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="signup-heading">
          <p className="kicker">Game Master Registration</p>
          <h1 id="signup-heading">Create Game Master Account</h1>
          <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
            Register a new Game Master for the Kodumi learning world.
          </p>
          <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }}>
            <label htmlFor="signup-display-name">Display name</label>
            <input
              id="signup-display-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Nova the Game Master"
            />
            <label htmlFor="signup-email">Email</label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="gamemaster@example.com"
            />
            <label htmlFor="signup-password">Password</label>
            <input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters, one letter and one number"
            />
            <label htmlFor="signup-confirm-password">Confirm password</label>
            <input
              id="signup-confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat your password"
            />
            <label htmlFor="signup-code">Bootstrap or invite code</label>
            <input
              id="signup-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="One-time code"
            />
            <p className="faint" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.45 }}>
              First Game Master? Use the one-time bootstrap code. Have an invite? Paste your
              invite code.
            </p>
            {error && (
              <p className="error-box" role="alert" style={{ marginTop: 8 }}>
                <span className="error-text">{error}</span>
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
              <UserPlus size={16} aria-hidden="true" />
              {busy ? 'Creating account...' : 'Create account'}
            </button>
          </form>
          <div className="login-links">
            <Link to="/login" className="login-forgot">
              Already a Game Master? Sign in
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
