import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Clock,
  Copy,
  Globe,
  KeyRound,
  LifeBuoy,
  LogOut,
  Mail,
  MailPlus,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Ticket,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { getSupabase, SUPABASE_PROJECT_HOST } from '../lib/supabase';
import { copyText, createInvite, describeError, listInvites, type InviteTtl } from '../lib/api';
import { useThemeMode } from '../state/ThemeMode';
import {
  AvatarTile,
  Chip,
  DetailCell,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
  SectionTitle,
} from '../components/ui';
import { formatDateTime } from '../theme';
import type { GameMasterInvite, Profile } from '../types';

type Props = {
  session: Session;
};

const MODE_OPTIONS = [
  { mode: 'light', label: 'Light', icon: Sun },
  { mode: 'dark', label: 'Dark', icon: Moon },
  { mode: 'system', label: 'System', icon: Monitor },
] as const;

const TTL_OPTIONS: { value: InviteTtl; label: string }[] = [
  { value: 24, label: 'Expires in 24 hours' },
  { value: 72, label: 'Expires in 72 hours' },
  { value: 168, label: 'Expires in 7 days' },
];

type InviteStatus = 'pending' | 'expired' | 'used';

function inviteStatus(invite: GameMasterInvite): InviteStatus {
  if (invite.used_at || invite.use_count >= invite.max_uses) return 'used';
  if (new Date(invite.expires_at).getTime() < Date.now()) return 'expired';
  return 'pending';
}

const INVITE_STATUS_LABELS: Record<InviteStatus, string> = {
  pending: 'Pending',
  expired: 'Expired',
  used: 'Used',
};

/**
 * Game Master Account / Settings: real account facts from Supabase Auth and
 * the profiles table, invite codes for additional Game Masters, a recovery
 * email action, a working appearance switcher (the web equivalent of the
 * app's light/dark/system setting) and a sign-out action. No decorative
 * settings - every control on this page actually does something.
 */
export default function AccountPage({ session }: Props) {
  const navigate = useNavigate();
  const { mode, setMode } = useThemeMode();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  // Game Master invites (RLS: only invites this account created are visible).
  const [invites, setInvites] = useState<GameMasterInvite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [invitesError, setInvitesError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteTtl, setInviteTtl] = useState<InviteTtl>(72);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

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

  useEffect(() => {
    let cancelled = false;
    async function loadInvites() {
      try {
        setInvitesLoading(true);
        setInvitesError(null);
        const rows = await listInvites();
        if (!cancelled) setInvites(rows);
      } catch (err) {
        if (!cancelled) setInvitesError(describeError(err));
      } finally {
        if (!cancelled) setInvitesLoading(false);
      }
    }
    void loadInvites();
    return () => {
      cancelled = true;
    };
  }, [createdCode]);

  async function signOut() {
    setSignedOut(true);
    await getSupabase().auth.signOut();
    navigate('/login');
  }

  async function onCreateInvite() {
    setCreatingInvite(true);
    setInviteError(null);
    setCreatedCode(null);
    const trimmedEmail = inviteEmail.trim();
    try {
      const code = await createInvite(trimmedEmail ? trimmedEmail : null, inviteTtl);
      setCreatedCode(code);
      setInviteEmail('');
    } catch (err) {
      setInviteError(describeError(err));
    } finally {
      setCreatingInvite(false);
    }
  }

  async function onCopyInvite(code: string) {
    const ok = await copyText(code);
    if (ok) {
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    }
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
              title="Game Master invites"
              subtitle="Registration is open, so codes are optional now - they still work for invited colleagues. Bound emails keep the code single-invite."
              right={<Chip label={`${invites.length} invite${invites.length === 1 ? '' : 's'}`} icon={Ticket} bg="surface" />}
            />
            <div className="form-grid" style={{ marginTop: 12 }}>
              <div className="form-field">
                <label htmlFor="invite-email">Invite email (optional)</label>
                <input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="newgamemaster@example.com"
                />
                <span className="helper">Leave empty for a code any email can use.</span>
              </div>
              <div className="form-field">
                <label htmlFor="invite-ttl">Expiry</label>
                <select
                  id="invite-ttl"
                  value={inviteTtl}
                  onChange={(e) => setInviteTtl(Number(e.target.value) as InviteTtl)}
                >
                  {TTL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field form-span-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onCreateInvite}
                  disabled={creatingInvite}
                >
                  <MailPlus size={16} aria-hidden="true" />
                  {creatingInvite ? 'Creating...' : 'Create invite'}
                </button>
              </div>
            </div>
            {inviteError ? <ErrorState message={inviteError} /> : null}
            {createdCode ? (
              <div className="success-box" role="status" aria-live="polite" style={{ marginTop: 10 }}>
                <BadgeCheck size={16} aria-hidden="true" />
                <span className="success-text">
                  New invite code: <span className="code-chip">{createdCode}</span>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onCopyInvite(createdCode)}>
                  <Copy size={14} aria-hidden="true" />
                  {copiedCode === createdCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : null}
            <div style={{ marginTop: 10 }}>
              {invitesLoading ? <LoadingState label="Loading invites..." rows={2} /> : null}
              {!invitesLoading && invitesError ? <ErrorState message={invitesError} /> : null}
              {!invitesLoading && !invitesError && invites.length === 0 ? (
                <EmptyState
                  icon={Ticket}
                  title="No invites created yet."
                  note="Create an invite code so another Game Master can register."
                />
              ) : null}
              {!invitesLoading && !invitesError
                ? invites.map((invite) => {
                    const status = inviteStatus(invite);
                    return (
                      <div key={invite.id} className="invite-row">
                        <span className="invite-main">
                          <span className="meta-row">
                            <span className="code-chip">{invite.code}</span>
                            <Chip
                              className={`status-${status}`}
                              bg="surface"
                              label={INVITE_STATUS_LABELS[status]}
                            />
                          </span>
                          <span className="invite-meta">
                            <span>{invite.email ? `Bound to ${invite.email}` : 'Any email'}</span>
                            <span aria-hidden="true">|</span>
                            <span>
                              Uses {invite.use_count}/{invite.max_uses}
                            </span>
                            <span aria-hidden="true">|</span>
                            <span>
                              <Clock size={12} aria-hidden="true" style={{ verticalAlign: '-2px' }} />{' '}
                              Expires {formatDateTime(invite.expires_at)}
                            </span>
                          </span>
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onCopyInvite(invite.code)}
                        >
                          <Copy size={14} aria-hidden="true" />
                          {copiedCode === invite.code ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    );
                  })
                : null}
            </div>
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
