import { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle as UpgradeIcon, Sparkles } from 'lucide-react';
import { describeError, upgradeToGameMaster } from '../lib/api';
import { getSupabase } from '../lib/supabase';

type Props = {
  /**
   * Called after a successful upgrade (or when the account turns out to be an
   * instructor already) so the App-level gate can re-run its role check.
   */
  onUpgraded: () => void;
};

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

type Identity = { email: string; displayName: string | null };

/**
 * Learner -> instructor upgrade screen. Shown full-screen (without the
 * dashboard shell) when a session exists but the profile role is not the
 * trusted instructor role - i.e. a learner account from the mobile app
 * signed in on the web. Upgrading keeps the SAME account: same login, all
 * learning progress and game memberships preserved, no new account needed.
 */
export default function UpgradePage({ onUpgraded }: Props) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [identityLoaded, setIdentityLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alreadyInstructor, setAlreadyInstructor] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const supabase = getSupabase();

    async function loadIdentity() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (!user) {
          if (mounted.current) setIdentityLoaded(true);
          return;
        }
        const email = user.email ?? 'unknown';
        // Read the caller's own profile row through RLS, exactly like the
        // App-level gate does. A missing row simply means no display name.
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('id', user.id)
          .maybeSingle();
        if (!mounted.current) return;
        setIdentity({
          email,
          displayName: profileError ? null : ((data as { display_name?: string } | null)?.display_name ?? null),
        });
        setIdentityLoaded(true);
      } catch {
        if (mounted.current) setIdentityLoaded(true);
      }
    }

    void loadIdentity();
    return () => {
      mounted.current = false;
    };
  }, []);

  async function onUpgradeClick() {
    setBusy(true);
    setError(null);
    try {
      const result = await upgradeToGameMaster();
      if (!mounted.current) return;
      if (result.status === 'already_game_master') {
        // Show the success info, then let the gate take over.
        setAlreadyInstructor(true);
        window.setTimeout(() => {
          if (mounted.current) onUpgraded();
        }, 1500);
        return;
      }
      onUpgraded();
    } catch (err) {
      if (mounted.current) {
        setError(describeError(err));
        setBusy(false);
      }
    }
  }

  async function onSignOutClick() {
    setBusy(true);
    await getSupabase().auth.signOut();
    // The App-level session listener flips back to the login screen.
  }

  return (
    <main className="login-shell">
      <section className="neo-card login-card auth-card" aria-labelledby="upgrade-heading">
        <img src="/companions/orbit.png" alt="" className="mascot mascot-sm" />
        <p className="kicker" style={{ marginTop: 10 }}>Account</p>
        <h1 id="upgrade-heading">Kodumi for Instructors</h1>
        <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
          This is a learner account from the Kodumi mobile app.
        </p>

        {identityLoaded && identity ? (
          <p className="faint" style={{ fontSize: 12.5, marginTop: 10, lineHeight: 1.5 }}>
            Signed in as <strong>{identity.displayName ?? identity.email.split('@')[0]}</strong>
            {identity.email !== 'unknown' ? <> &lt;{identity.email}&gt;</> : null}
          </p>
        ) : null}

        {alreadyInstructor ? (
          <div className="success-box" role="status" aria-live="polite" style={{ marginTop: 12 }}>
            <Sparkles size={16} aria-hidden="true" />
            <span className="success-text">
              This account is already set up as an instructor. Taking you to the dashboard...
            </span>
          </div>
        ) : null}

        {error ? (
          <p className="error-box" role="alert" style={{ marginTop: 12 }}>
            <span className="error-text">{error}</span>
          </p>
        ) : null}

        <button
          type="button"
          className="btn btn-primary btn-block"
          style={{ marginTop: 16 }}
          onClick={onUpgradeClick}
          disabled={busy || alreadyInstructor}
        >
          {busy ? <Spinner /> : <UpgradeIcon size={16} aria-hidden="true" />}
          {busy ? 'Upgrading...' : 'Use this account as an instructor'}
        </button>
        <button
          type="button"
          className="link-btn"
          style={{ marginTop: 14, alignSelf: 'flex-start' }}
          onClick={onSignOutClick}
          disabled={busy}
        >
          Sign out and use the mobile app to keep learning.
        </button>
      </section>
    </main>
  );
}
