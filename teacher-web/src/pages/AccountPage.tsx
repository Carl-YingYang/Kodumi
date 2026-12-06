import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe,
  KeyRound,
  LifeBuoy,
  LogOut,
  Mail,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, SUPABASE_PROJECT_HOST } from '../lib/supabase';
import { useThemeMode } from '../state/ThemeMode';
import {
  AvatarTile,
  Chip,
  DetailCell,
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
 * Game Master Account / Settings: real account facts from Supabase Auth and
 * the profiles table, a recovery email action, a working appearance switcher
 * (the web equivalent of the app's light/dark/system setting) and a sign-out
 * action. No decorative settings - every control on this page actually does
 * something.
 */
export default function AccountPage({ session }: Props) {
  const navigate = useNavigate();
  const { mode, setMode } = useThemeMode();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  // Password recovery email (redirects to /reset).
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
  const isGameMaster = profile?.role === 'teacher';

  return (
    <div className="stack">
      <PageHeader
        kicker="Game Master Account"
        title="Account"
        subtitle="Your identity, appearance and connection to the Kodumi backend."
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
                    label={isGameMaster ? 'Game Master' : 'Verified account'}
                    icon={ShieldCheck}
                    bg={isGameMaster ? 'mint' : 'coral'}
                  />
                </div>
                <p className="page-subtitle" style={{ marginTop: 8 }}>
                  Member since {profile ? formatDateTime(profile.created_at) : '-'}
                </p>
              </div>
            </div>
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Appearance"
              subtitle="Mirrors the mobile app light and dark palettes."
            />
            <div className="mode-options" role="group" aria-label="Appearance mode">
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
            <SectionTitle title="Session details" subtitle="Facts from your current Supabase session." />
            <div className="detail-grid" style={{ marginTop: 14 }}>
              <DetailCell
                label="Last sign-in"
                value={session.user.last_sign_in_at ? formatDateTime(session.user.last_sign_in_at) : '-'}
                icon={KeyRound}
              />
              <DetailCell
                label="Account created"
                value={session.user.created_at ? formatDateTime(session.user.created_at) : '-'}
                icon={ShieldCheck}
              />
              <DetailCell label="Auth provider" value="Email + password" icon={Mail} />
            </div>
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Backend connection"
              subtitle="The shared Supabase project also powers the mobile app."
            />
            <div className="kv-list" style={{ marginTop: 10 }}>
              <div className="kv-row">
                <span className="kv-key">
                  <Globe size={14} aria-hidden="true" />
                  Project host
                </span>
                <span className="kv-val">{SUPABASE_PROJECT_HOST || 'not configured'}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">
                  <KeyRound size={14} aria-hidden="true" />
                  Credential in use
                </span>
                <span className="kv-val">Publishable anon key (safe for browsers)</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">
                  <ShieldCheck size={14} aria-hidden="true" />
                  Data access
                </span>
                <span className="kv-val">Row Level Security decides what this account reads</span>
              </div>
            </div>
            <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>
              Service role secrets never live in this browser app; they stay inside Edge
              Function secrets on the backend.
            </p>
          </NeoCard>

          <NeoCard>
            <SectionTitle
              title="Password"
              subtitle="We email a recovery link that opens the reset page."
            />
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
              {recoveryBusy ? 'Sending...' : 'Send password recovery email'}
            </button>
            <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
              The link opens {typeof window !== 'undefined' ? window.location.origin : ''}/reset,
              where you can set a new password.
            </p>
          </NeoCard>

          <NeoCard>
            <SectionTitle title="Session" subtitle="Leave the control center." />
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
