import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LifeBuoy,
  LogOut,
  Mail,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase } from '../lib/supabase';
import { useThemeMode } from '../state/ThemeMode';
import {
  AvatarTile,
  Chip,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
  SectionTitle,
} from '../components/ui';
import { formatDateTime } from '../theme';
import type { Profile } from '../types';

type Props = {
  session: Session;
};

const MODE_OPTIONS = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'System', icon: Monitor },
] as const;

/**
 * Account page: the signed-in instructor's identity from Supabase Auth and
 * the profiles table, the app-wide appearance switcher (light / dark /
 * system - this is the only theme control since the shell toggle was
 * removed), a password reset email action and sign-out. No decorative
 * settings and no technical connection details - every control here does
 * something an instructor needs.
 */
export default function AccountPage({ session }: Props) {
  const navigate = useNavigate();
  const { mode, setMode } = useThemeMode();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  // Password reset email (opens the reset screen from the emailed link).
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabase();

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();
        if (profileError) throw profileError;
        if (!cancelled) setProfile(data as Profile);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [session.user.id]);

  async function signOut() {
    setSignedOut(true);
    await getSupabase().auth.signOut();
    navigate('/login');
  }

  async function sendRecoveryEmail() {
    setRecoveryBusy(true);
    setRecoveryError(null);
    setRecoverySent(false);
    const { error: resetError } = await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset`,
    });
    setRecoveryBusy(false);
    if (resetError) {
      setRecoveryError(resetError.message);
      return;
    }
    setRecoverySent(true);
  }
  const email = session.user.email ?? 'unknown';
  const displayName = profile?.display_name ?? email.split('@')[0];
  const isInstructor = profile?.role === 'teacher';

  return (
    <div className="stack">
      <PageHeader
        kicker="Your account"
        title="Account"
        subtitle="Your profile, appearance and sign-out."
      />

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading account..." rows={3} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} /> : null}

      {!loading && !error ? (
        <>
          <NeoCard bg="lavender">
            <div className="cell-name" style={{ gap: 16 }}>
              <AvatarTile name={displayName} size="lg" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h2 className="page-title">{displayName}</h2>
                <div className="meta-row" style={{ marginTop: 8 }}>
                  <Chip label={email} icon={Mail} bg="surface" />
                  <Chip
                    label={isInstructor ? 'Instructor' : 'Account'}
                    icon={ShieldCheck}
                    bg={isInstructor ? 'mint' : 'coral'}
                  />
                </div>
                <p className="page-subtitle" style={{ marginTop: 8 }}>
                  Member since {profile ? formatDateTime(profile.created_at) : '--'}
                </p>
              </div>
            </div>
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Appearance"
              subtitle="Light, dark, or follow your system setting."
            />
            <div className="mode-options" role="group" aria-label="Appearance">
              {MODE_OPTIONS.map(({ mode: option, label, icon: Icon }) => (
                <button
                  key={option}
                  type="button"
                  className={`mode-btn${mode === option ? ' active' : ''}`}
                  onClick={() => setMode(option)}
                  aria-pressed={mode === option}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </NeoCard>

          <NeoCard>
            <SectionTitle title="Password" subtitle="We email you a link to set a new password." />
            {recoverySent ? (
              <div className="success-box" role="status" aria-live="polite" style={{ marginTop: 12 }}>
                <LifeBuoy size={16} aria-hidden="true" />
                <span className="success-text">Recovery email sent.</span>
              </div>
            ) : null}
            {recoveryError ? (
              <ErrorState message={recoveryError} onRetry={sendRecoveryEmail} />
            ) : null}
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 12 }}
              onClick={sendRecoveryEmail}
              disabled={recoveryBusy}
            >
              <LifeBuoy size={16} aria-hidden="true" />
              {recoveryBusy ? 'Sending...' : 'Send password reset email'}
            </button>
          </NeoCard>

          <NeoCard>
            <SectionTitle title="Session" subtitle="Sign out of Kodumi on this device." />
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 14 }}
              onClick={signOut}
              disabled={signedOut}
            >
              <LogOut size={16} aria-hidden="true" />
              {signedOut ? 'Signing out...' : 'Sign out'}
            </button>
          </NeoCard>
        </>
      ) : null}
    </div>
  );
}
