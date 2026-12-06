import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { registerGameMaster } from '../lib/api';
import { getSupabase } from '../lib/supabase';

/**
 * Single-form Game Master registration.
 *
 * The register-game-master Edge Function takes {display_name, email, password},
 * creates a CONFIRMED account with the trusted Game Master role server-side,
 * and this page signs the new Game Master in immediately with the same
 * password. There is no email verification step and no separate password
 * setup page: pick a password here, land on the dashboard right away.
 * (Visible identity says "Game Master"; the internal role value is the legacy
 * 'teacher'. Players use the mobile app, or upgrade a Player account from the
 * upgrade screen the gate shows them.)
 */

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type FieldKey = 'name' | 'email' | 'password' | 'confirm';
type FieldErrors = Partial<Record<FieldKey, string>>;

function validateName(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 40) {
    return 'Display names need 2 to 40 characters.';
  }
  return null;
}

function validateEmail(value: string): string | null {
  if (!EMAIL_PATTERN.test(value.trim())) {
    return 'That email address does not look valid. Please check it and try again.';
  }
  return null;
}

function validatePassword(value: string): string | null {
  if (value.length < 8) {
    return 'Passwords need at least 8 characters.';
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Passwords need at least one letter and one number.';
  }
  return null;
}

function validateConfirm(confirm: string, password: string): string | null {
  if (confirm !== password) {
    return 'The two passwords do not match.';
  }
  return null;
}

/** Tiny dependency-free spinner (SMIL, no CSS keyframes needed). */
function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 12 12"
          to="360 12 12"
          dur="0.8s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'new-password';
  placeholder: string;
  error?: string;
  onBlur: () => void;
};

/** Password input with a per-field show/hide eye toggle (>=44px touch target). */
function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  error,
  onBlur,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          style={{ paddingRight: 58, width: '100%' }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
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
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          style={{ color: 'var(--danger)', fontSize: 12.5, fontWeight: 600, margin: '2px 0 0' }}
        >
          {error}
        </p>
      ) : null}
    </>
  );
}

export default function SignUpPage() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function checkField(key: FieldKey): string | null {
    switch (key) {
      case 'name':
        return validateName(displayName);
      case 'email':
        return validateEmail(email);
      case 'password':
        return validatePassword(password);
      case 'confirm':
        return validateConfirm(confirmPassword, password);
    }
  }

  function onFieldBlur(key: FieldKey) {
    const issue = checkField(key);
    setFieldErrors((current) => ({ ...current, [key]: issue ?? undefined }));
  }

  function onFieldChange(key: FieldKey, value: string) {
    if (key === 'name') setDisplayName(value);
    if (key === 'email') setEmail(value);
    if (key === 'password') setPassword(value);
    if (key === 'confirm') setConfirmPassword(value);
    // Typing invalidates the previous verdict; let blur/submit re-check.
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  function validateAll(): FieldErrors {
    const issues: FieldErrors = {
      name: validateName(displayName) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
      confirm: validateConfirm(confirmPassword, password) ?? undefined,
    };
    return issues;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const issues = validateAll();
    setFieldErrors(issues);
    if (issues.name || issues.email || issues.password || issues.confirm) {
      return;
    }

    const trimmedName = displayName.trim();
    const trimmedEmail = email.trim();

    setBusy(true);
    try {
      // Creates a confirmed account with the Game Master role server-side.
      // Server error codes are mapped to readable messages inside this helper.
      await registerGameMaster(trimmedName, trimmedEmail, password);
    } catch (err) {
      setBusy(false);
      setFormError(err instanceof Error && err.message ? err.message : 'Registration failed. Please try again.');
      return;
    }

    // Account exists and is confirmed: sign in immediately with the same
    // password. No email verification, no extra setup step.
    const { error: signInError } = await getSupabase().auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });
    if (signInError) {
      setBusy(false);
      setFormError(
        `Your account was created, but automatic sign-in failed (${signInError.message}). ` +
          'The account exists and works - sign in with your email and password.',
      );
      return;
    }
    // Session is set; the App-level gate verifies the role and enters the
    // dashboard. Navigate so no stale form stays mounted in between.
    navigate('/');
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
              You&rsquo;ll pick a password now and can sign in right away. Players use the
              mobile app instead.
            </p>
          </div>
        </section>

        <section className="neo-card login-card" aria-labelledby="signup-heading">
          <p className="kicker">Game Master Registration</p>
          <h1 id="signup-heading">Create your Game Master account</h1>
          <p className="muted" style={{ marginTop: 4, fontWeight: 600, fontSize: 13.5 }}>
            One quick form - the dashboard opens right after.
          </p>
          <form onSubmit={onSubmit} className="form" style={{ marginTop: 12 }} noValidate>
            <label htmlFor="signup-display-name">Display name</label>
            <input
              id="signup-display-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              maxLength={40}
              value={displayName}
              onChange={(e) => onFieldChange('name', e.target.value)}
              onBlur={() => onFieldBlur('name')}
              placeholder="e.g. Nova the Game Master"
              aria-invalid={fieldErrors.name ? true : undefined}
              aria-describedby={fieldErrors.name ? 'signup-display-name-error' : undefined}
            />
            {fieldErrors.name ? (
              <p
                id="signup-display-name-error"
                role="alert"
                style={{ color: 'var(--danger)', fontSize: 12.5, fontWeight: 600, margin: '2px 0 0' }}
              >
                {fieldErrors.name}
              </p>
            ) : null}

            <label htmlFor="signup-email">Email</label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              spellCheck={false}
              value={email}
              onChange={(e) => onFieldChange('email', e.target.value)}
              onBlur={() => onFieldBlur('email')}
              placeholder="gamemaster@example.com"
              aria-invalid={fieldErrors.email ? true : undefined}
              aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
            />
            {fieldErrors.email ? (
              <p
                id="signup-email-error"
                role="alert"
                style={{ color: 'var(--danger)', fontSize: 12.5, fontWeight: 600, margin: '2px 0 0' }}
              >
                {fieldErrors.email}
              </p>
            ) : null}

            <PasswordField
              id="signup-password"
              label="Password"
              value={password}
              onChange={(value) => onFieldChange('password', value)}
              onBlur={() => onFieldBlur('password')}
              autoComplete="new-password"
              placeholder="At least 8 characters, one letter and one number"
              error={fieldErrors.password}
            />
            <p className="faint" style={{ fontSize: 12, margin: '2px 0 0', lineHeight: 1.45 }}>
              At least 8 characters, including a letter and a number.
            </p>

            <PasswordField
              id="signup-confirm-password"
              label="Confirm password"
              value={confirmPassword}
              onChange={(value) => onFieldChange('confirm', value)}
              onBlur={() => onFieldBlur('confirm')}
              autoComplete="new-password"
              placeholder="Repeat your password"
              error={fieldErrors.confirm}
            />

            {formError && (
              <p className="error-box" role="alert" style={{ marginTop: 8 }}>
                <span className="error-text">{formError}</span>
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ marginTop: 12 }}>
              {busy ? <Spinner /> : <UserPlus size={16} aria-hidden="true" />}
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
