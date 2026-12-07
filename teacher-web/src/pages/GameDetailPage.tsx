import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  ChevronLeft,
  ClipboardList,
  Copy,
  Download,
  EyeOff,
  FileJson,
  Globe,
  KeyRound,
  Pause,
  CirclePlay,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  ASSIGNMENT_STATUS_LABELS,
  TARGET_LABELS,
  attachCourse,
  copyText,
  countActiveMembers,
  countCompletedByAssignment,
  createAssignment,
  datetimeLocalToIso,
  describeError,
  detachCourse,
  detachCustomCourse,
  deleteCustomCourse,
  getJoinCode,
  getCustomCourse,
  getGame,
  isoToDatetimeLocal,
  listActiveMembers,
  listAssignments,
  listCourses,
  listGameCourses,
  listGameCustomCourses,
  regenerateJoinCode,
  removeMember,
  revokeJoinCode,
  updateAssignment,
  updateGame,
} from '../lib/api';
import type { AssignmentPatch, GamePatch } from '../lib/api';
import type { CustomCourseRow, GameCustomCourseRow } from '../lib/api';
import { ConfirmDialog, Modal } from '../components/Modal';
import CustomCourseBuilder from '../components/CustomCourseBuilder';
import { groupCoursesByLanguage } from '../components/CoursePicker';
import {
  AvatarTile,
  Chip,
  DetailCell,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  SectionTitle,
  StatTile,
} from '../components/ui';
import { formatDate, formatDateTime } from '../theme';
import type {
  AssignmentStatus,
  AssignmentWithGame,
  Course,
  Game,
  GameCourseRow,
  GameMemberWithPlayer,
  GameStatus,
  GameVisibility,
  TargetType,
} from '../types';

const TAB_KEYS = ['overview', 'roster', 'courses', 'assignments', 'joincode', 'settings'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_LABELS: Record<TabKey, string> = {
  overview: 'Overview',
  roster: 'Roster',
  courses: 'Courses',
  assignments: 'Assignments',
  joincode: 'Join Code',
  settings: 'Settings',
};

function StatusChip({ status }: { status: GameStatus | AssignmentStatus }) {
  const labels: Record<string, string> = { ...ASSIGNMENT_STATUS_LABELS };
  const gameLabels: Record<GameStatus, string> = {
    draft: 'Draft',
    active: 'Active',
    paused: 'Paused',
    archived: 'Archived',
  };
  return (
    <Chip
      className={`status-${status}`}
      bg="surface"
      label={gameLabels[status as GameStatus] ?? labels[status] ?? status}
    />
  );
}

/** Public games are listed in Player discovery while active; private need the join code. */
function VisibilityChip({ visibility }: { visibility: GameVisibility }) {
  const isPublic = visibility === 'public';
  return (
    <Chip
      label={isPublic ? 'Public' : 'Private'}
      icon={isPublic ? Globe : EyeOff}
      bg={isPublic ? 'mint' : 'lavender'}
    />
  );
}

const VISIBILITY_OPTIONS: { value: GameVisibility; label: string; note: string }[] = [
  {
    value: 'public',
    label: 'Public',
    note: "Listed in Player discovery — any Player can find and join it while it's active.",
  },
  {
    value: 'private',
    label: 'Private',
    note: 'Hidden from discovery — Players join with your join code.',
  },
];

/**
 * Game detail: one Game with six tabs (Overview, Roster, Courses,
 * Assignments, Join Code, Settings). The tab is mirrored in the ?tab= query
 * param so the global Assignments page can deep-link here. Every action is a
 * real query or RPC; nothing is decorative.
 */
export default function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: TabKey = TAB_KEYS.includes(rawTab as TabKey) ? (rawTab as TabKey) : 'overview';

  const [game, setGame] = useState<Game | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const row = await getGame(id as string);
        if (!cancelled) setGame(row);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [id, reloadTick]);

  const setTab = useCallback(
    (next: TabKey) => {
      const params = new URLSearchParams(searchParams);
      if (next === 'overview') params.delete('tab');
      else params.set('tab', next);
      setSearchParams(params);
    },
    [searchParams, setSearchParams],
  );

  if (!id) {
    return (
      <div className="stack">
        <EmptyState title="Game not found." note="The link is missing the Game id." />
      </div>
    );
  }

  return (
    <div className="stack">
      <p>
        <Link to="/games" className="btn btn-ghost btn-sm">
          <ChevronLeft size={14} aria-hidden="true" />
          Back to games
        </Link>
      </p>

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading game..." rows={4} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error && !game ? (
        <EmptyState title="Game not found." note="It may belong to another Game Master or no longer exist." />
      ) : null}

      {!loading && !error && game ? (
        <>
          <NeoCard bg="lavender">
            <div className="game-title-row" style={{ justifyContent: 'space-between' }}>
              <div style={{ minWidth: 0 }}>
                <h1 className="page-title">{game.name}</h1>
                <p className="page-subtitle" style={{ marginTop: 4 }}>
                  Created {formatDate(game.created_at)} - last updated {formatDateTime(game.updated_at)}
                </p>
              </div>
              <div className="meta-row" style={{ justifyContent: 'flex-end' }}>
                <StatusChip status={game.status} />
                <VisibilityChip visibility={game.visibility} />
              </div>
            </div>
            {game.description ? (
              <p className="game-desc" style={{ marginTop: 10 }}>
                {game.description}
              </p>
            ) : null}
          </NeoCard>

          <div className="tabs" role="tablist" aria-label="Game sections">
            {TAB_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`tab-btn${tab === key ? ' active' : ''}`}
                onClick={() => setTab(key)}
              >
                {TAB_LABELS[key]}
              </button>
            ))}
          </div>

          <div role="tabpanel" aria-label={`${TAB_LABELS[tab]} tab`}>
            {tab === 'overview' ? (
              <OverviewTab game={game} onChanged={() => setReloadTick((t) => t + 1)} />
            ) : null}
            {tab === 'roster' ? <RosterTab gameId={game.id} /> : null}
            {tab === 'courses' ? <CoursesTab gameId={game.id} /> : null}
            {tab === 'assignments' ? <AssignmentsTab gameId={game.id} /> : null}
            {tab === 'joincode' ? <JoinCodeTab game={game} /> : null}
            {tab === 'settings' ? (
              <SettingsTab game={game} onChanged={() => setReloadTick((t) => t + 1)} />
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview tab
// ---------------------------------------------------------------------------

function OverviewTab({ game, onChanged }: { game: Game; onChanged: () => void }) {
  const [quickStats, setQuickStats] = useState<{ players: number; courses: number; published: number } | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'pause' | 'archive' | 'activate' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'pause' | 'archive' | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setQuickError(null);
        const [players, courseRows, assignments] = await Promise.all([
          countActiveMembers(game.id),
          listGameCourses(game.id),
          listAssignments(game.id),
        ]);
        if (cancelled) return;
        setQuickStats({
          players,
          courses: courseRows.length,
          published: assignments.filter((assignment) => assignment.status === 'published').length,
        });
      } catch (err) {
        if (!cancelled) setQuickError(describeError(err));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [game.id, game.updated_at]);

  async function setStatus(next: GameStatus) {
    setBusy(next === 'active' ? 'activate' : next === 'paused' ? 'pause' : 'archive');
    setActionError(null);
    try {
      await updateGame(game.id, { status: next });
      onChanged();
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  return (
    <div className="stack">
      {actionError ? <ErrorState message={actionError} /> : null}

      {game.status === 'archived' ? (
        <div className="locked-bar" role="status">
          <Archive size={14} aria-hidden="true" />
          This Game is archived. Restore it below to bring it back for Players.
        </div>
      ) : null}

      <NeoCard>
        <SectionTitle title="Quick stats" subtitle="Live counts for this Game." />
        {quickStats === null && !quickError ? (
          <div style={{ marginTop: 12 }}>
            <LoadingState label="Counting players and assignments..." rows={2} />
          </div>
        ) : null}
        {quickError ? <ErrorState message={quickError} /> : null}
        {quickStats ? (
          <div className="stat-grid" style={{ marginTop: 14 }}>
            <StatTile label="Players" value={String(quickStats.players)} icon={Users} bg="blue" />
            <StatTile label="Courses" value={String(quickStats.courses)} icon={BookOpen} bg="lavender" />
            <StatTile label="Published assignments" value={String(quickStats.published)} icon={ClipboardList} bg="yellow" />
          </div>
        ) : null}
        <div className="detail-grid" style={{ marginTop: 14 }}>
          <DetailCell label="Created" value={formatDateTime(game.created_at)} />
          <DetailCell label="Last updated" value={formatDateTime(game.updated_at)} />
          <DetailCell
            label="Player capacity"
            value={game.max_players === null ? 'No limit' : String(game.max_players)}
          />
          <DetailCell
            label="Visibility"
            value={
              game.visibility === 'public'
                ? 'Public - listed in discovery while active'
                : 'Private - join code only'
            }
          />
        </div>
      </NeoCard>

      <NeoCard>
        <SectionTitle title="Status actions" subtitle="Status changes apply immediately for this Game." />
        <div className="assignment-actions" style={{ marginTop: 14 }}>
          {game.status !== 'archived' && game.status !== 'active' ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStatus('active')}
              disabled={busy !== null}
            >
              <CirclePlay size={16} aria-hidden="true" />
              {busy === 'activate' ? 'Activating...' : 'Activate'}
            </button>
          ) : null}
          {game.status === 'active' ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setConfirm('pause')}
              disabled={busy !== null}
            >
              <Pause size={16} aria-hidden="true" />
              Pause
            </button>
          ) : null}
          {game.status !== 'archived' ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setConfirm('archive')}
              disabled={busy !== null}
            >
              <Archive size={16} aria-hidden="true" />
              Archive
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStatus('active')}
              disabled={busy !== null}
            >
              <RotateCcw size={16} aria-hidden="true" />
              {busy === 'activate' ? 'Restoring...' : 'Restore game'}
            </button>
          )}
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 10 }}>
          Current status: {game.status}. Pausing keeps Players learning but blocks new joins;
          archiving closes the Game. Both ask for confirmation.
        </p>
      </NeoCard>

      {confirm === 'pause' ? (
        <ConfirmDialog
          title="Pause this game?"
          message="Players keep full access and can keep learning. New players can't join until you activate the Game again."
          confirmLabel="Pause game"
          onConfirm={() => setStatus('paused')}
          onCancel={() => setConfirm(null)}
          busy={busy === 'pause'}
        />
      ) : null}
      {confirm === 'archive' ? (
        <ConfirmDialog
          title="Archive this game?"
          message="Archived closes the Game: quests stop completing and new joins are blocked. Your Players keep their history. You can restore it from this tab."
          confirmLabel="Archive game"
          danger
          onConfirm={() => setStatus('archived')}
          onCancel={() => setConfirm(null)}
          busy={busy === 'archive'}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Roster tab
// ---------------------------------------------------------------------------

function RosterTab({ gameId }: { gameId: string }) {
  const [members, setMembers] = useState<GameMemberWithPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queryInput, setQueryInput] = useState('');
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [busyRemove, setBusyRemove] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const rows = await listActiveMembers(gameId);
        if (!cancelled) setMembers(rows);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadTick]);

  async function confirmRemove() {
    if (!removingId) return;
    setBusyRemove(true);
    setRemoveError(null);
    try {
      await removeMember(removingId);
      setRemovingId(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setRemoveError(describeError(err));
    } finally {
      setBusyRemove(false);
    }
  }

  const query = queryInput.trim().toLowerCase();
  const filtered = members.filter((member) =>
    query ? (member.player?.display_name ?? '').toLowerCase().includes(query) : true,
  );

  return (
    <NeoCard>
      <SectionTitle
        title="Roster"
        subtitle="Players with an active membership in this Game."
        right={<Chip label={`${members.length} player${members.length === 1 ? '' : 's'}`} icon={Users} bg="surface" />}
      />
      <div className="toolbar" style={{ marginTop: 12, marginBottom: 8 }}>
        <input
          type="search"
          placeholder="Search by player name"
          value={queryInput}
          onChange={(e) => setQueryInput(e.target.value)}
          aria-label="Search roster by player name"
          style={{ maxWidth: 320 }}
        />
      </div>

      {removeError ? <ErrorState message={removeError} /> : null}
      {loading ? <LoadingState label="Loading roster..." rows={3} /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error && members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No Players have joined this Game yet."
          note="Share the join code from the Join Code tab so Players can hop in from the mobile app."
        />
      ) : null}

      {!loading && !error && members.length > 0 && filtered.length === 0 ? (
        <EmptyState title={`No roster names match "${queryInput.trim()}".`} note="Search is case-insensitive." />
      ) : null}

      {!loading && !error
        ? filtered.map((member) => (
            <div key={member.id} className="roster-row">
              <AvatarTile name={member.player?.display_name} />
              <span className="roster-main">
                <Link to={`/players/${member.player_id}`} className="roster-name">
                  {member.player?.display_name ?? member.player_id}
                </Link>
                <span className="roster-meta">Joined {formatDate(member.joined_at)}</span>
              </span>
              {removingId === member.id ? (
                <div className="roster-confirm">
                  <span style={{ flex: 1, minWidth: 160 }}>
                    Remove {member.player?.display_name ?? 'this Player'} from this Game? Their
                    global learning progress is never deleted.
                  </span>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={confirmRemove}
                    disabled={busyRemove}
                  >
                    <UserMinus size={14} aria-hidden="true" />
                    {busyRemove ? 'Removing...' : 'Remove'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setRemovingId(null)}
                    disabled={busyRemove}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setRemoveError(null);
                    setRemovingId(member.id);
                  }}
                >
                  <UserMinus size={14} aria-hidden="true" />
                  Remove
                </button>
              )}
            </div>
          )) : null}
      {!loading && !error && members.length > 0 ? (
        <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
          Removing keeps the membership history: the row is marked removed instead of deleted,
          so the Player's global progress is never lost.
        </p>
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Courses tab
// ---------------------------------------------------------------------------

function CoursesTab({ gameId }: { gameId: string }) {
  const [attached, setAttached] = useState<GameCourseRow[]>([]);
  const [customAttached, setCustomAttached] = useState<GameCustomCourseRow[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attachId, setAttachId] = useState('');
  const [attachQueryInput, setAttachQueryInput] = useState('');
  const [busyAttach, setBusyAttach] = useState(false);
  const [busyDetach, setBusyDetach] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editCustomId, setEditCustomId] = useState<string | null>(null);
  const [confirmDetachCustom, setConfirmDetachCustom] = useState<GameCustomCourseRow | null>(null);
  const [confirmDeleteCustom, setConfirmDeleteCustom] = useState<GameCustomCourseRow | null>(null);
  const [busyCustom, setBusyCustom] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const [attachedRows, courseRows, customRows] = await Promise.all([
          listGameCourses(gameId),
          listCourses(),
          listGameCustomCourses(gameId),
        ]);
        if (cancelled) return;
        setAttached(attachedRows);
        setCourses(courseRows);
        setCustomAttached(customRows);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadTick]);

  const attachedIds = new Set(attached.map((row) => row.course_id));
  const candidates = courses.filter((course) => course.is_available && !attachedIds.has(course.id));

  // "Available to add" search: narrows the options in the attach select only.
  // The attach handler, attachId state and candidates-based disable logic stay untouched.
  const attachQuery = attachQueryInput.trim().toLowerCase();
  const filteredCandidates = attachQuery
    ? candidates.filter((course) =>
        `${course.title} ${course.language}`.toLowerCase().includes(attachQuery),
      )
    : candidates;
  const attachGroups = groupCoursesByLanguage(filteredCandidates);

  function changeAttachQuery(value: string) {
    setAttachQueryInput(value);
    const nextQuery = value.trim().toLowerCase();
    if (!attachId || !nextQuery) return;
    // If the pending selection no longer matches the search, clear it so the
    // Attach button can never attach a course hidden from the picker.
    const stillListed = candidates.some(
      (course) =>
        course.id === attachId &&
        `${course.title} ${course.language}`.toLowerCase().includes(nextQuery),
    );
    if (!stillListed) setAttachId('');
  }

  async function attach() {
    if (!attachId) return;
    setBusyAttach(true);
    setActionError(null);
    try {
      await attachCourse(gameId, attachId);
      setAttachId('');
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusyAttach(false);
    }
  }

  async function detach(courseId: string) {
    setBusyDetach(courseId);
    setActionError(null);
    try {
      await detachCourse(gameId, courseId);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusyDetach(null);
    }
  }

  async function detachCustom(custom: GameCustomCourseRow) {
    setBusyCustom(true);
    setActionError(null);
    try {
      await detachCustomCourse(gameId, custom.custom_course_id);
      setConfirmDetachCustom(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusyCustom(false);
    }
  }

  async function deleteCustom(custom: GameCustomCourseRow) {
    setBusyCustom(true);
    setActionError(null);
    try {
      await deleteCustomCourse(custom.custom_course_id);
      setConfirmDeleteCustom(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setConfirmDeleteCustom(null);
      const coded = err as Error & { code?: string };
      if (coded.code === 'course_has_player_progress') {
        setActionError(
          'Players already have progress in this course, so deleting it is blocked. Remove it from this Game instead - that keeps the learning content.',
        );
      } else {
        setActionError(describeError(err));
      }
    } finally {
      setBusyCustom(false);
    }
  }

  /** Export one attached custom course's JSON as a downloadable file. */
  async function exportCustom(custom: GameCustomCourseRow) {
    setActionError(null);
    try {
      const row: CustomCourseRow = await getCustomCourse(custom.custom_course_id);
      const blob = new Blob([JSON.stringify(row.content, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const safeName = row.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'custom-course';
      anchor.href = url;
      anchor.download = `${safeName}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(describeError(err));
    }
  }

  return (
    <NeoCard>
      <SectionTitle
        title="Courses"
        subtitle="Courses attached to this Game. Players see exactly these worlds."
        right={<Chip label={`${attached.length + customAttached.length} attached`} icon={BookOpen} bg="surface" />}
      />

      {actionError ? <ErrorState message={actionError} /> : null}
      {loading ? <LoadingState label="Loading courses..." rows={3} /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          {/* ---- Kodumi catalog courses: attached vs available to add ---- */}
          <div className="course-zone">
            <div className="course-zone-head">
              <h3 className="course-zone-title">
                <BookOpen size={15} aria-hidden="true" />
                Attached to this Game
              </h3>
              <Chip label={`${attached.length} attached`} bg="surface" />
            </div>
            <div className="meta-row">
              {attached.length === 0 ? (
                <span className="faint" style={{ fontSize: 13 }}>
                  No catalog courses attached yet.
                </span>
              ) : (
                attached.map((row) => (
                  <span key={row.course_id} className="meta-row" style={{ gap: 6 }}>
                    <Chip label={row.course?.title ?? row.course_id} icon={BookOpen} bg="surface" />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => detach(row.course_id)}
                      disabled={busyDetach !== null}
                      aria-label={`Detach course ${row.course?.title ?? row.course_id}`}
                    >
                      Detach
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="course-zone">
            <div className="course-zone-head">
              <h3 className="course-zone-title">
                <Plus size={15} aria-hidden="true" />
                Available to add
              </h3>
              <Chip label={`${candidates.length} available`} bg="surface" />
            </div>
            <div className="filters-row">
              <span className="search-wrap">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search available courses"
                  value={attachQueryInput}
                  onChange={(event) => changeAttachQuery(event.target.value)}
                  aria-label="Search available courses by title"
                  disabled={candidates.length === 0}
                />
              </span>
              <span>
                <select
                  value={attachId}
                  onChange={(e) => setAttachId(e.target.value)}
                  aria-label="Course to attach"
                  disabled={candidates.length === 0}
                >
                  <option value="">Choose a course to attach</option>
                  {attachGroups.map((group) => (
                    <optgroup key={group.key} label={group.label}>
                      {group.items.map((course) => (
                        <option key={course.id} value={course.id}>
                          {course.title} ({course.lesson_count} lessons)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={attach}
                disabled={!attachId || busyAttach || candidates.length === 0}
              >
                <Plus size={14} aria-hidden="true" />
                {busyAttach ? 'Attaching...' : 'Attach course'}
              </button>
            </div>

            {candidates.length === 0 ? (
              <p className="course-zone-note">
                Every available catalog course is already part of this Game (planned courses cannot
                be attached yet).
              </p>
            ) : filteredCandidates.length === 0 ? (
              <p className="course-zone-note">No available courses match your search.</p>
            ) : null}
          </div>

          {/* ---- Game Master custom courses ---- */}
          <div className="course-zone">
            <div className="course-zone-head">
              <h3 className="course-zone-title">
                <Sparkles size={15} aria-hidden="true" />
                Your custom courses
              </h3>
              <Chip label={`${customAttached.length} custom`} bg="surface" />
            </div>
            <p className="course-zone-note">
              JSON learning content you created with the course builder. Removing one from this Game
              keeps the content; deleting is only possible while no Player progress exists.
            </p>

            <div className="meta-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setBuilderOpen(true)}>
                <Sparkles size={14} aria-hidden="true" />
                Create custom course
              </button>
            </div>

            {customAttached.length === 0 ? (
              <p className="course-zone-note">No custom courses attached to this Game yet.</p>
            ) : (
              <div className="custom-course-list">
              {customAttached.map((row) => {
                const meta = row.custom_course;
                return (
                  <div key={row.custom_course_id} className="neo-card custom-course-item">
                    <div className="custom-course-head">
                      <span className="course-icon" style={{ width: 38, height: 38, borderRadius: 12 }}>
                        <FileJson size={17} aria-hidden="true" />
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>
                          {meta?.title ?? 'Custom course'}
                        </strong>
                        <span className="faint" style={{ fontSize: 12 }}>
                          {meta?.lesson_count ?? 0} lesson{meta?.lesson_count === 1 ? '' : 's'}
                          {meta ? ` - updated ${formatDate(meta.updated_at)}` : ''}
                        </span>
                      </div>
                      <Chip label="Custom" bg="surface" />
                    </div>
                    <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditCustomId(row.custom_course_id)}
                        aria-label={`Edit ${meta?.title ?? 'custom course'}`}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Edit JSON
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => exportCustom(row)}
                        aria-label={`Export ${meta?.title ?? 'custom course'} as JSON`}
                      >
                        <Download size={14} aria-hidden="true" />
                        Export
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmDetachCustom(row)}
                        disabled={busyCustom}
                        aria-label={`Remove ${meta?.title ?? 'custom course'} from this Game`}
                      >
                        Remove from Game
                      </button>
                      {/* Delete sits in its own separated zone (danger styling kept). */}
                      <span className="row-danger-zone">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => setConfirmDeleteCustom(row)}
                          disabled={busyCustom}
                          aria-label={`Delete ${meta?.title ?? 'custom course'} permanently`}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          Delete
                        </button>
                      </span>
                    </div>
                  </div>
                );
              })}
              </div>
            )}
          </div>
        </>
      ) : null}

      {builderOpen ? (
        <CustomCourseBuilder
          gameId={gameId}
          onClose={() => setBuilderOpen(false)}
          onSaved={() => {
            setBuilderOpen(false);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}

      {editCustomId ? (
        <CustomCourseBuilder
          courseId={editCustomId}
          gameId={gameId}
          onClose={() => setEditCustomId(null)}
          onSaved={() => {
            setEditCustomId(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}

      {confirmDetachCustom ? (
        <ConfirmDialog
          title="Remove this custom course from the Game?"
          message="Players will no longer see it in this Game. The course content itself is kept - you can attach it again or edit it later."
          confirmLabel="Remove from Game"
          busy={busyCustom}
          onConfirm={() => confirmDetachCustom && detachCustom(confirmDetachCustom)}
          onCancel={() => setConfirmDetachCustom(null)}
        />
      ) : null}

      {confirmDeleteCustom ? (
        <ConfirmDialog
          title="Delete this custom course permanently?"
          message="The JSON content will be permanently removed. This is refused while Players still have progress in the course - remove it from the Game instead."
          confirmLabel="Delete permanently"
          danger
          busy={busyCustom}
          onConfirm={() => confirmDeleteCustom && deleteCustom(confirmDeleteCustom)}
          onCancel={() => setConfirmDeleteCustom(null)}
        />
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Assignments tab
// ---------------------------------------------------------------------------

const TARGET_OPTIONS: TargetType[] = ['lesson', 'module_exam', 'course_exam'];

function CreateAssignmentForm({
  gameId,
  attached,
  customAttached,
  onClose,
  onCreated,
}: {
  gameId: string;
  attached: GameCourseRow[];
  customAttached: GameCustomCourseRow[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('lesson');
  const [targetId, setTargetId] = useState('');
  const [instructions, setInstructions] = useState('');
  const [startAt, setStartAt] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Custom course content for the target picker (fetched when a custom
  // course is selected; ids must match what the Player app stores so the
  // completion trigger can match attempts).
  const [customDoc, setCustomDoc] = useState<{
    modules: { id: string; title: string; lessons: string[] }[];
    lessons: { id: string; title: string; moduleId: string }[];
    hasCourseExam: boolean;
  } | null>(null);
  const [customLoading, setCustomLoading] = useState(false);

  const selectedCustom = customAttached.find((row) => row.custom_course_id === courseId);
  const isCustomCourse = Boolean(selectedCustom);

  useEffect(() => {
    if (!selectedCustom) {
      setCustomDoc(null);
      return;
    }
    let cancelled = false;
    setCustomLoading(true);
    getCustomCourse(selectedCustom.custom_course_id)
      .then((row) => {
        if (cancelled) return;
        const content = row.content as {
          modules?: { id: string; title: string; lessons?: string[] }[];
          lessons?: { id: string; title: string; moduleId: string }[];
          courseExam?: unknown;
        };
        setCustomDoc({
          modules: (content.modules ?? []).map((mod) => ({
            id: mod.id,
            title: mod.title,
            lessons: mod.lessons ?? [],
          })),
          lessons: (content.lessons ?? []).map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            moduleId: lesson.moduleId,
          })),
          hasCourseExam: Boolean(content.courseExam),
        });
        setTargetId('');
      })
      .catch((err) => {
        if (!cancelled) setError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setCustomLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCustom]);

  const customLessonsForModule = (moduleId: string) =>
    (customDoc?.lessons ?? []).filter((lesson) => lesson.moduleId === moduleId);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Give the assignment a title.');
      return;
    }
    if (!courseId) {
      setError('Pick one of the Game\u2019s courses.');
      return;
    }
    if (!targetId.trim()) {
      setError(isCustomCourse ? 'Pick the lesson or exam Players should complete.' : 'Enter the exact lesson or exam id.');
      return;
    }
    setBusy(true);
    try {
      await createAssignment({
        game_id: gameId,
        course_id: courseId,
        target_type: targetType,
        target_id: targetId.trim(),
        title: title.trim(),
        instructions: instructions.trim(),
        start_at: datetimeLocalToIso(startAt),
        due_at: datetimeLocalToIso(dueAt),
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Modal labelledBy="create-assignment-title" title="Create assignment" onClose={onClose}>
      <form onSubmit={onSubmit} className="form-grid" style={{ marginTop: 4 }}>
        <div className="form-field form-span-2">
          <label htmlFor="assignment-title">Title</label>
          <input
            id="assignment-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Loops practice run"
          />
        </div>
        <div className="form-field form-span-2">
          <label htmlFor="assignment-course">Course</label>
          <select
            id="assignment-course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setTargetId('');
            }}
            disabled={attached.length === 0 && customAttached.length === 0}
          >
            <option value="">Choose a course</option>
            {attached.length > 0 ? (
              <optgroup label="Kodumi catalog">
                {attached.map((row) => (
                  <option key={row.course_id} value={row.course_id}>
                    {row.course?.title ?? row.course_id}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {customAttached.length > 0 ? (
              <optgroup label="Your custom courses">
                {customAttached.map((row) => (
                  <option key={row.custom_course_id} value={row.custom_course_id}>
                    {row.custom_course?.title ?? row.custom_course_id}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          {attached.length === 0 && customAttached.length === 0 ? (
            <span className="helper">Attach a course first (Courses tab).</span>
          ) : null}
        </div>
        <div className="form-field">
          <label htmlFor="assignment-target-type">Target type</label>
          <select
            id="assignment-target-type"
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as TargetType);
              setTargetId('');
            }}
          >
            {TARGET_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {TARGET_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field form-span-2">
          <label htmlFor="assignment-target-id">Target</label>
          {isCustomCourse ? (
            customLoading ? (
              <span className="helper">Loading the course outline...</span>
            ) : (
              <select
                id="assignment-target-id"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
              >
                <option value="">
                  {targetType === 'lesson'
                    ? 'Choose a lesson'
                    : targetType === 'module_exam'
                      ? 'Choose a module exam'
                      : 'The course exam'}
                </option>
                {targetType === 'lesson'
                  ? customDoc?.modules.map((mod) => (
                      <optgroup key={mod.id} label={mod.title || mod.id}>
                        {customLessonsForModule(mod.id).map((lesson) => (
                          <option key={lesson.id} value={lesson.id}>
                            {lesson.title || lesson.id}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  : null}
                {targetType === 'module_exam'
                  ? customDoc?.modules.map((mod) => (
                      <option key={mod.id} value={`module:${courseId}:${mod.id}`}>
                        {mod.title || mod.id} exam
                      </option>
                    ))
                  : null}
                {targetType === 'course_exam' && customDoc?.hasCourseExam ? (
                  <option value={`course:${courseId}`}>Course exam</option>
                ) : null}
              </select>
            )
          ) : (
            <input
              id="assignment-target-id"
              type="text"
              required
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              placeholder="py-l03"
            />
          )}
          <span className="helper">
            {isCustomCourse
              ? 'Targets are picked from the course content so the Player app records completion automatically.'
              : 'Exact lesson id e.g. py-l03 or exam id (module:{course}:{moduleId} or course:{course}).'}
          </span>
        </div>
        <div className="form-field form-span-2">
          <label htmlFor="assignment-instructions">Instructions</label>
          <textarea
            id="assignment-instructions"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="What should Players do?"
          />
        </div>
        <div className="form-field">
          <label htmlFor="assignment-start">Start (optional)</label>
          <input
            id="assignment-start"
            type="datetime-local"
            value={startAt}
            onChange={(e) => setStartAt(e.target.value)}
          />
        </div>
        <div className="form-field">
          <label htmlFor="assignment-due">Due (optional)</label>
          <input
            id="assignment-due"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
          />
        </div>
        {error ? (
          <div className="form-field form-span-2">
            <p className="error-box" role="alert">
              <span className="error-text">{error}</span>
            </p>
          </div>
        ) : null}
        <div className="form-field form-span-2">
          <div className="modal-actions" style={{ marginTop: 0 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Creating...' : 'Create draft'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function AssignmentsTab({ gameId }: { gameId: string }) {
  const [assignments, setAssignments] = useState<AssignmentWithGame[]>([]);
  const [attached, setAttached] = useState<GameCourseRow[]>([]);
  const [customAttached, setCustomAttached] = useState<GameCustomCourseRow[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [completedCounts, setCompletedCounts] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingDueId, setEditingDueId] = useState<string | null>(null);
  const [dueDraft, setDueDraft] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const [rows, courseRows, allCourses, customRows] = await Promise.all([
          listAssignments(gameId),
          listGameCourses(gameId),
          listCourses(),
          listGameCustomCourses(gameId),
        ]);
        const counts = await countCompletedByAssignment(rows.map((row) => row.id));
        if (cancelled) return;
        setAssignments(rows);
        setAttached(courseRows);
        setCourses(allCourses);
        setCustomAttached(customRows);
        setCompletedCounts(counts);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadTick]);

  const courseTitleFor = (courseId: string) =>
    courses.find((course) => course.id === courseId)?.title ??
    customAttached.find((row) => row.custom_course_id === courseId)?.custom_course?.title ??
    courseId;

  async function patchAssignment(assignmentId: string, patch: AssignmentPatch) {
    setBusyId(assignmentId);
    setActionError(null);
    try {
      await updateAssignment(assignmentId, patch);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusyId(null);
      setEditingDueId(null);
    }
  }

  return (
    <NeoCard>
      <SectionTitle
        title="Assignments"
        subtitle="Drafts, published goals and archived history for this Game."
        right={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}>
            <Plus size={14} aria-hidden="true" />
            Create assignment
          </button>
        }
      />

      {actionError ? <ErrorState message={actionError} /> : null}
      {loading ? <LoadingState label="Loading assignments..." rows={3} /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error && assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No assignments yet."
          note="Create a draft assignment, then publish it so Players see the goal in the mobile app."
        />
      ) : null}

      {!loading && !error ? (
        <div className="stack" style={{ gap: 12, marginTop: 12 }}>
          {assignments.map((assignment) => {
            const completed = completedCounts.get(assignment.id) ?? 0;
            return (
              <div key={assignment.id} className="row-card">
                <div className="assignment-head">
                  <span className="assignment-title">{assignment.title}</span>
                  <div className="assignment-actions">
                    <Chip
                      className={`status-${assignment.status}`}
                      bg="surface"
                      label={ASSIGNMENT_STATUS_LABELS[assignment.status]}
                    />
                    {assignment.status === 'draft' ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => patchAssignment(assignment.id, { status: 'published' })}
                        disabled={busyId === assignment.id}
                      >
                        <CirclePlay size={14} aria-hidden="true" />
                        Publish
                      </button>
                    ) : null}
                    {assignment.status === 'published' ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => patchAssignment(assignment.id, { status: 'archived' })}
                        disabled={busyId === assignment.id}
                      >
                        <Archive size={14} aria-hidden="true" />
                        Archive
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="assignment-meta">
                  <Chip label={courseTitleFor(assignment.course_id)} icon={BookOpen} bg="surface" />
                  <Chip label={TARGET_LABELS[assignment.target_type]} bg="surface" />
                  <span className="code-chip">{assignment.target_id}</span>
                  <Chip label={`${completed} completed`} bg="surface" />
                </div>
                <div className="assignment-meta">
                  <span className="faint" style={{ fontSize: 12.5 }}>
                    Start: {assignment.start_at ? formatDateTime(assignment.start_at) : 'not set'} | Due:{' '}
                    {assignment.due_at ? formatDateTime(assignment.due_at) : 'not set'}
                  </span>
                </div>
                {assignment.instructions ? (
                  <p className="assignment-note">{assignment.instructions}</p>
                ) : null}
                <div className="assignment-actions">
                  {editingDueId === assignment.id ? (
                    <>
                      <span className="due-edit">
                        <label htmlFor={`due-edit-${assignment.id}`} className="faint" style={{ fontSize: 12.5 }}>
                          New due date
                        </label>
                        <input
                          id={`due-edit-${assignment.id}`}
                          type="datetime-local"
                          value={dueDraft}
                          onChange={(e) => setDueDraft(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            patchAssignment(assignment.id, { due_at: datetimeLocalToIso(dueDraft) })
                          }
                          disabled={busyId === assignment.id}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingDueId(null)}
                          disabled={busyId === assignment.id}
                        >
                          Cancel
                        </button>
                      </span>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setDueDraft(isoToDatetimeLocal(assignment.due_at));
                        setEditingDueId(assignment.id);
                      }}
                      disabled={busyId === assignment.id}
                    >
                      Edit due date
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {showCreate ? (
        <CreateAssignmentForm
          gameId={gameId}
          attached={attached}
          customAttached={customAttached}
          onClose={() => setShowCreate(false)}
          onCreated={() => setReloadTick((t) => t + 1)}
        />
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Join Code tab
// ---------------------------------------------------------------------------

function JoinCodeTab({ game }: { game: Game }) {
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<'regen' | 'revoke' | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const value = await getJoinCode(game.id);
        if (!cancelled) setCode(value);
      } catch (err) {
        if (!cancelled) setError(describeError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [game.id, reloadTick]);

  async function copyCode() {
    if (!code) return;
    const ok = await copyText(code);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  }

  async function regenerate() {
    setBusy(true);
    setError(null);
    try {
      const next = await regenerateJoinCode(game.id);
      setCode(next);
      setCopied(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function revoke() {
    setBusy(true);
    setError(null);
    try {
      await revokeJoinCode(game.id);
      setCode(null);
      setCopied(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  return (
    <NeoCard>
      <SectionTitle
        title="Join code"
        subtitle="Players enter this code in the mobile app to join the Game."
        right={<Chip label={`Status: ${game.status}`} bg="surface" />}
      />

      {error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {loading ? (
        <LoadingState label="Fetching the join code..." rows={2} />
      ) : (
        <div className="join-code-panel" style={{ marginTop: 16 }}>
          {code ? (
            <>
              <span className="join-code-value">{code.toUpperCase()}</span>
              <div className="assignment-actions">
                <button type="button" className="btn btn-primary" onClick={copyCode} disabled={busy}>
                  <Copy size={16} aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirm('regen')}
                  disabled={busy}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Regenerate
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirm('revoke')}
                  disabled={busy}
                >
                  Revoke
                </button>
              </div>
            </>
          ) : (
            <>
              <EmptyState
                icon={KeyRound}
                centered
                title="No active join code."
                note="Nobody can join until you generate one. Existing members are not affected."
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={regenerate}
                disabled={busy}
              >
                <KeyRound size={16} aria-hidden="true" />
                {busy ? 'Generating...' : 'Generate code'}
              </button>
            </>
          )}
          <span className="join-code-meta">
            Codes are case-insensitive on the server and shown uppercase here. Game settings
            last updated {formatDateTime(game.updated_at)}.
          </span>
        </div>
      )}

      {confirm === 'regen' ? (
        <ConfirmDialog
          title="Regenerate the join code?"
          message="The old code stops working immediately. Players who already joined stay in the Game."
          confirmLabel="Regenerate"
          onConfirm={regenerate}
          onCancel={() => setConfirm(null)}
          busy={busy}
        />
      ) : null}
      {confirm === 'revoke' ? (
        <ConfirmDialog
          title="Revoke the join code?"
          message="Nobody can join with the current code until you generate a new one. Existing members stay."
          confirmLabel="Revoke code"
          danger
          onConfirm={revoke}
          onCancel={() => setConfirm(null)}
          busy={busy}
        />
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Settings tab
// ---------------------------------------------------------------------------

function SettingsTab({ game, onChanged }: { game: Game; onChanged: () => void }) {
  const [name, setName] = useState(game.name);
  const [description, setDescription] = useState(game.description ?? '');
  const [capacity, setCapacity] = useState(game.max_players === null ? '' : String(game.max_players));
  const [visibility, setVisibility] = useState<GameVisibility>(game.visibility);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);
  const [visibilitySaved, setVisibilitySaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('The Game needs a name.');
      return;
    }
    const trimmedCapacity = capacity.trim();
    let maxPlayers: number | null = null;
    if (trimmedCapacity) {
      const parsed = Number.parseInt(trimmedCapacity, 10);
      if (Number.isNaN(parsed) || parsed <= 0 || String(parsed) !== trimmedCapacity) {
        setError('Player capacity must be a positive whole number.');
        return;
      }
      maxPlayers = parsed;
    }
    const patch: GamePatch = {
      name: trimmedName,
      description: description.trim(),
      max_players: maxPlayers,
    };
    setBusy(true);
    try {
      await updateGame(game.id, patch);
      setSaved(true);
      onChanged();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveVisibility() {
    setVisibilityBusy(true);
    setVisibilityError(null);
    setVisibilitySaved(false);
    try {
      await updateGame(game.id, { visibility });
      setVisibilitySaved(true);
      onChanged();
    } catch (err) {
      setVisibilityError(describeError(err));
    } finally {
      setVisibilityBusy(false);
    }
  }

  async function archive() {
    setBusy(true);
    setError(null);
    try {
      await updateGame(game.id, { status: 'archived' });
      setConfirmArchive(false);
      onChanged();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <NeoCard>
        <SectionTitle title="Settings" subtitle="Name, description and Player capacity." />
        <form onSubmit={saveSettings} className="form-grid" style={{ marginTop: 12 }}>
          <div className="form-field form-span-2">
            <label htmlFor="settings-name">Name</label>
            <input
              id="settings-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-field form-span-2">
            <label htmlFor="settings-description">Description</label>
            <textarea
              id="settings-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this Game about?"
            />
          </div>
          <div className="form-field">
            <label htmlFor="settings-capacity">Player capacity</label>
            <input
              id="settings-capacity"
              type="number"
              min={1}
              step={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="Leave empty for no limit"
            />
            <span className="helper">Positive whole number, or empty for no limit.</span>
          </div>
          <div className="form-field form-span-2">
            {saved ? (
              <div className="success-box" role="status" aria-live="polite">
                <span className="success-text">Settings saved.</span>
              </div>
            ) : null}
            {error ? (
              <p className="error-box" role="alert">
                <span className="error-text">{error}</span>
              </p>
            ) : null}
            <div className="modal-actions" style={{ marginTop: 8, justifyContent: 'flex-start' }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving...' : 'Save settings'}
              </button>
            </div>
          </div>
        </form>
      </NeoCard>

      <NeoCard>
        <SectionTitle
          title="Visibility"
          subtitle="Who can discover this Game in the Player app."
        />
        <div
          className="check-grid"
          role="radiogroup"
          aria-label="Game visibility"
          style={{ marginTop: 12 }}
        >
          {VISIBILITY_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`check-tile${visibility === option.value ? ' checked' : ''}`}
            >
              <input
                type="radio"
                name="settings-visibility"
                value={option.value}
                checked={visibility === option.value}
                onChange={() => setVisibility(option.value)}
                disabled={visibilityBusy}
              />
              <span>
                {option.label}
                <span className="faint" style={{ display: 'block', fontSize: 11.5, fontWeight: 600 }}>
                  {option.note}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 10 }}>
          Public games appear in Player discovery only while the Game is active. Private games are
          never listed - Players always join with your join code.
        </p>
        {visibilitySaved ? (
          <div className="success-box" role="status" aria-live="polite" style={{ marginTop: 10 }}>
            <span className="success-text">Visibility saved.</span>
          </div>
        ) : null}
        {visibilityError ? (
          <p className="error-box" role="alert" style={{ marginTop: 10 }}>
            <span className="error-text">{visibilityError}</span>
          </p>
        ) : null}
        <div className="modal-actions" style={{ marginTop: 8, justifyContent: 'flex-start' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={saveVisibility}
            disabled={visibilityBusy || visibility === game.visibility}
          >
            {visibilityBusy ? 'Saving...' : 'Save visibility'}
          </button>
        </div>
      </NeoCard>

      <NeoCard>
        <SectionTitle title="Danger zone" subtitle="One-way doors live here." />
        {game.status === 'archived' ? (
          <p className="faint" style={{ fontSize: 13 }}>
            This Game is already archived. Restore it from the Overview tab.
          </p>
        ) : (
          <>
            <div className="danger-zone" style={{ marginTop: 12 }}>
              <span className="assignment-title">Archive this game</span>
              <p className="assignment-note">
                Archiving closes the Game: quests stop completing and new joins are blocked. Every
                member, course and assignment is preserved and you can restore it from the Overview
                tab at any time.
              </p>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmArchive(true)}
                disabled={busy}
                style={{ alignSelf: 'flex-start' }}
              >
                <Archive size={16} aria-hidden="true" />
                Archive game
              </button>
            </div>
          </>
        )}
      </NeoCard>

      {confirmArchive ? (
        <ConfirmDialog
          title="Archive this game?"
          message="Archived closes the Game: quests stop completing and new joins are blocked. Your Players keep their history. Restore any time from Overview."
          confirmLabel="Archive game"
          danger
          onConfirm={archive}
          onCancel={() => setConfirmArchive(false)}
          busy={busy}
        />
      ) : null}
    </div>
  );
}
