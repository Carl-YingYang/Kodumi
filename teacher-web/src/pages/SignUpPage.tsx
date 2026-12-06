import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';

/**
 * Friendly human messages for every error code the register-game-master
 * Edge Function can return (plus generic network failures). Registration is
 * OPEN: there are no bootstrap or invite codes anymore, so those error codes
 * no longer exist.
 */
const SIGNUP_ERROR_MESSAGES: Record<string, string> = {
  missing_fields: 'Please fill in every field to create your account.',
  invalid_email: 'That email address does not look valid. Please check it and try again.',
  bad_display_name: 'Display names need 2 to 40 characters. Letters, numbers, spaces and simple punctuation work best.',
  email_in_use: 'A Game Master account with that email already exists. Try signing in instead.',
  rate_limited: 'Too many sign-up attempts right now. Please wait a moment and try again.',
  email_verification_disabled:
    'The backend could not send a setup email because email confirmations are disabled on the Supabase project. Ask the project operator to enable "Confirm email" (Auth > Providers > Email), then register again.',
  ownership_email_failed:
    'We found your existing account but could not send the confirmation email just now (it may have been sent too recently). Please wait a minute and try again.',
  server_error: 'Something went wrong on the backend while sending your setup email. Please try again.',
};

type SentState = 'verification_email_sent' | 'ownership_verification_sent';

/**
 * OPEN Game Master sign-up through the public register-game-master Edge
 * Function (plain fetch with the anon key; supabase-js functions.invoke is
 * deliberately not used). Only a display name and an email are required.
 *
 * No password is collected here. The backend sends a REAL verification email
 * via Supabase Auth (the "check your email" state below is only shown after
 * the email delivery request actually succeeded):
 *   - brand-new email -> invitation email -> /setup password page
 *   - email that already belongs to a Player account -> ownership magic-link
 *     email; signing in through it verifies ownership and the same /setup
 *     page upgrades the verified account to a Game Master without touching
 *     its progress.
 */
export default function SignUpPage() {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentStatus, setSentStatus] = useState<SentState | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedName = displayName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 40) {
      setError('Display names need 2 to 40 characters.');
      return;
    }

    setBusy(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
      const body = {
        display_name: trimmedName,
        email: email.trim(),
      };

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

      if (payload?.status === 'verification_email_sent' || payload?.status === 'ownership_verification_sent') {
        // The email delivery request actually succeeded - only now is the
        // "check your email" state shown.
        setSentStatus(payload.status);
        setBusy(false);
        return;
      }

      setError(SIGNUP_ERROR_MESSAGES.server_error);
      setBusy(false);
    } catch {
      setError('Could not reach the sign-up service. Check your connection and try again.');
      setBusy(false);
    }
  }

  if (sentStatus) {
    const ownership = sentStatus === 'ownership_verification_sent';
    return (
      <main className="login-shell">
        <section className="neo-card login-card auth-card" aria-labelledby="signup-sent-heading">
          <img src="/companions/mochi.png" alt="" className="mascot mascot-sm" />
          <h1 id="signup-sent-heading" style={{ marginTop: 12 }}>Check your email</h1>
          <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
            {ownership ? (
              <>
                An account already exists for <strong>{email.trim()}</strong>, so we sent a
                sign-in link to it instead. Open the link to confirm you own the account,
                then set your password - your Game Master access unlocks automatically and
                all existing Player progress is kept.
              </>
            ) : (
              <>
                Your Game Master account is one step away. We emailed a setup link to{' '}
                <strong>{email.trim()}</strong>. Open it to verify your email, set your
                password, and your Game Master access is unlocked automatically.
              </>
            )}
          </p>
          <p className="faint" style={{ fontSize: 12, marginTop: 8, lineHeight: 1.45 }}>
            The link expires. If nothing arrives after a few minutes, register again on this
            page - registering the same email sends a fresh link.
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
              Registration is open to everyone. We email you a secure setup link to verify
              your address and set your password. Then you can build Games, invite Players
              and follow every lesson run from the dashboard.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="signup-heading">
          <p className="kicker">Game Master Registration</p>
          <h1 id="signup-heading">Create Game Master Account</h1>
          <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
            No access code needed - just your display name and email.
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
            <p className="faint" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.45 }}>
              Your password is set in the next step from the email link. Already teaching
              with the Kodumi app under this email? Registering upgrades that account to
              Game Master after a quick ownership check by email.
            </p>
            {error && (
              <p className="error-box" role="alert" style={{ marginTop: 8 }}>
                <span className="error-text">{error}</span>
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
              <UserPlus size={16} aria-hidden="true" />
              {busy ? 'Sending setup email...' : 'Create account'}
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
