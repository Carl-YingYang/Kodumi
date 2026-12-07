import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, lazy, Suspense } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  ChevronLeft,
  CirclePlay,
  ClipboardList,
  Copy,
  Download,
  FileJson,
  KeyRound,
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
  attachCourse,
  copyText,
  countActiveMembers,
  countCompletedByAssignment,
  createAssignment,
  createDraftAssignment,
  datetimeLocalToIso,
  describeError,
  detachCourse,
  detachCustomCourse,
  deleteCustomCourse,
  getCustomCourse,
  getGame,
  getJoinCode,
  gmPlayerRollups,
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
import type { CustomCourseRow, GameCustomCourseRow, PlayerRollup } from '../lib/api';
import { ConfirmDialog, Modal } from '../components/Modal';
const CustomCourseBuilder = lazy(() => import('../components/CustomCourseBuilder'));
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
import { courseOutlineFor } from '../lib/courseOutlines';
import type {
  AssignmentWithGame,
  Course,
  Game,
  GameCourseRow,
  GameMemberWithPlayer,
  GameStatus,
  GameVisibility,
  TargetType,
} from '../types';

const TAB_KEYS = ['overview', 'learners', 'assignments', 'courses', 'settings'] as const;
type TabKey = (typeof TAB_KEYS)[number];

const TAB_LABELS: Record<TabKey, string> = {
  overview: 'Overview',
  learners: 'Learners',
  assignments: 'Assignments',
  courses: 'Courses',
  settings: 'Settings',
};

/** Old deep links keep working: ?tab=roster -> learners, ?tab=joincode -> overview. */
const LEGACY_TABS: Record<string, TabKey> = {
  roster: 'learners',
  joincode: 'overview',
};

/** One-line header status (values mirror updateGame statuses exactly). */
const GAME_STATUS_LINE: Record<GameStatus, string> = {
  draft: 'Draft',
  active: 'Opened',
  paused: 'Joining closed',
  archived: 'Archived',
};

/** Visible wording per stored assignment target type. */
const TARGET_KIND_LABELS: Record<TargetType, string> = {
  lesson: 'Lesson',
  module_exam: 'Unit test',
  course_exam: 'Final test',
};

const VISIBILITY_OPTIONS: { value: GameVisibility; label: string; note: string }[] = [
  {
    value: 'public',
    label: 'Anyone can find this class',
    note: 'Listed in discovery while the class is open.',
  },
  {
    value: 'private',
    label: 'Only with code',
    note: 'Hidden from discovery - learners join with your invite code.',
  },
];

/** Learners whose last activity is older than this get the attention dot. */
const INACTIVE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** '2 days ago' style relative timestamps for the Learners tab. */
function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '--';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return days === 1 ? 'yesterday' : `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return months === 1 ? '1 month ago' : `${months} months ago`;
  const years = Math.floor(days / 365);
  return years === 1 ? '1 year ago' : `${years} years ago`;
}

/** True when the last activity happened more than 7 days ago. */
function isStale(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return false;
  return Date.now() - then > INACTIVE_AFTER_MS;
}

/** 'module:{courseId}:{moduleId}' -> moduleId (null when not an exam id). */
function examModuleId(targetId: string): string | null {
  if (!targetId.startsWith('module:')) return null;
  const parts = targetId.split(':');
  return parts.length >= 3 ? parts.slice(2).join(':') : null;
}

/** 'course:{courseId}' -> courseId (null when not a course-exam id). */
function examCourseId(targetId: string): string | null {
  if (!targetId.startsWith('course:')) return null;
  return targetId.slice('course:'.length) || null;
}

/** datetime-local value for `daysAhead` days from now, end of day. */
function presetDueValue(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  date.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parsed custom-course content used for target titles and the picker. */
interface CustomDoc {
  modules: { id: string; title: string; lessons: string[] }[];
  lessons: { id: string; title: string; moduleId: string }[];
  hasCourseExam: boolean;
}

function parseCustomDoc(content: unknown): CustomDoc {
  const doc = (content ?? {}) as {
    modules?: { id: string; title: string; lessons?: string[] }[];
    lessons?: { id: string; title: string; moduleId: string }[];
    courseExam?: unknown;
  };
  return {
    modules: (doc.modules ?? []).map((mod) => ({
      id: mod.id,
      title: mod.title,
      lessons: mod.lessons ?? [],
    })),
    lessons: (doc.lessons ?? []).map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      moduleId: lesson.moduleId,
    })),
    hasCourseExam: Boolean(doc.courseExam),
  };
}

/** Encoded picker value ('lesson:py-l03') back into stored target fields. */
function parseTargetChoice(value: string): { type: TargetType; id: string } | null {
  const index = value.indexOf(':');
  if (index <= 0) return null;
  const kind = value.slice(0, index);
  const id = value.slice(index + 1);
  if (!id) return null;
  if (kind === 'lesson' || kind === 'module_exam' || kind === 'course_exam') {
    return { type: kind, id };
  }
  return null;
}

/**
 * Resolves a stored assignment target into a human title using the generated
 * course outline (catalog) or the custom course content. Falls back to the
 * stored id (as plain text, never a code chip) only when nothing resolves it.
 */
function targetTitleFor(
  courseId: string,
  targetType: TargetType,
  targetId: string,
  customDocs: Map<string, CustomDoc>,
): string {
  const outline = courseOutlineFor(courseId);
  if (outline) {
    if (targetType === 'lesson') {
      for (const unit of outline.units) {
        const lesson = unit.lessons.find((item) => item.id === targetId);
        if (lesson) return lesson.title;
      }
      return targetId;
    }
    if (targetType === 'module_exam') {
      const unit =
        outline.units.find((item) => item.unitTest?.id === targetId) ??
        outline.units.find((item) => examModuleId(targetId) === item.id);
      return unit ? `${unit.title} test` : targetId;
    }
    if (outline.finalTest && outline.finalTest.id === targetId) return outline.finalTest.title;
    if (examCourseId(targetId) === outline.id) return `${outline.title} final test`;
    return targetId;
  }
  const doc = customDocs.get(courseId);
  if (doc) {
    if (targetType === 'lesson') {
      return doc.lessons.find((item) => item.id === targetId)?.title ?? targetId;
    }
    if (targetType === 'module_exam') {
      const unit = doc.modules.find((item) => item.id === examModuleId(targetId));
      return unit ? `${unit.title} test` : targetId;
    }
    return 'Final test';
  }
  return targetId;
}

/**
 * Class detail: one class with five tabs (Overview, Learners, Assignments,
 * Courses, Settings). The tab is mirrored in the ?tab= query param so other
 * pages can deep-link here. Every action is a real query or RPC; nothing is
 * decorative.
 */
export default function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const legacyTab = rawTab ? LEGACY_TABS[rawTab] : undefined;
  const tab: TabKey = TAB_KEYS.includes(rawTab as TabKey)
    ? (rawTab as TabKey)
    : (legacyTab ?? 'overview');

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

  // Rewrite legacy ?tab= values in place (roster -> learners, joincode -> overview).
  useEffect(() => {
    if (!legacyTab) return;
    const params = new URLSearchParams(searchParams);
    if (legacyTab === 'overview') params.delete('tab');
    else params.set('tab', legacyTab);
    setSearchParams(params, { replace: true });
  }, [legacyTab, searchParams, setSearchParams]);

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
        <EmptyState title="Class not found." note="The link is missing the class id." />
      </div>
    );
  }

  return (
    <div className="stack">
      <p>
        <Link to="/games" className="btn btn-ghost btn-sm">
          <ChevronLeft size={14} aria-hidden="true" />
          Back to classes
        </Link>
      </p>

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading class..." rows={4} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error && !game ? (
        <EmptyState title="Class not found." note="It may belong to another instructor or no longer exist." />
      ) : null}

      {!loading && !error && game ? (
        <>
          <NeoCard bg="lavender">
            <h1 className="page-title">{game.name}</h1>
            <p className="page-subtitle" style={{ marginTop: 4 }}>
              {GAME_STATUS_LINE[game.status]} - last updated {formatDateTime(game.updated_at)}
            </p>
            {game.description ? (
              <p className="game-desc" style={{ marginTop: 10 }}>
                {game.description}
              </p>
            ) : null}
          </NeoCard>

          <div className="tabs" role="tablist" aria-label="Class sections">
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
            {tab === 'learners' ? <LearnersTab gameId={game.id} /> : null}
            {tab === 'assignments' ? <AssignmentsTab gameId={game.id} /> : null}
            {tab === 'courses' ? <CoursesTab gameId={game.id} /> : null}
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
// Overview tab (invite code + class status + real numbers)
// ---------------------------------------------------------------------------

function OverviewTab({ game, onChanged }: { game: Game; onChanged: () => void }) {
  const [stats, setStats] = useState<{ learners: number; courses: number; published: number } | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setStatsError(null);
        const [learners, courseRows, assignments] = await Promise.all([
          countActiveMembers(game.id),
          listGameCourses(game.id),
          listAssignments(game.id),
        ]);
        if (cancelled) return;
        setStats({
          learners,
          courses: courseRows.length,
          published: assignments.filter((assignment) => assignment.status === 'published').length,
        });
      } catch (err) {
        if (!cancelled) setStatsError(describeError(err));
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [game.id, game.updated_at]);

  return (
    <div className="stack">
      <InviteCodeCard gameId={game.id} />

      <StatusControl game={game} onChanged={onChanged} />

      <NeoCard>
        <SectionTitle title="This class" subtitle="Live numbers for this class." />
        {stats === null && !statsError ? (
          <div style={{ marginTop: 12 }}>
            <LoadingState label="Counting learners and assignments..." rows={2} />
          </div>
        ) : null}
        {statsError ? <ErrorState message={statsError} /> : null}
        {stats ? (
          <div className="stat-grid" style={{ marginTop: 14 }}>
            <StatTile label="Learners" value={String(stats.learners)} icon={Users} bg="blue" />
            <StatTile label="Courses" value={String(stats.courses)} icon={BookOpen} bg="lavender" />
            <StatTile label="Published assignments" value={String(stats.published)} icon={ClipboardList} bg="yellow" />
          </div>
        ) : null}
        <div className="detail-grid" style={{ marginTop: 14 }}>
          <DetailCell label="Created" value={formatDateTime(game.created_at)} />
          <DetailCell label="Last updated" value={formatDateTime(game.updated_at)} />
          <DetailCell
            label="Max learners"
            value={game.max_players === null ? 'No limit' : String(game.max_players)}
          />
          <DetailCell
            label="Who can find this class"
            value={game.visibility === 'public' ? 'Anyone can find this class' : 'Only with code'}
          />
        </div>
      </NeoCard>
    </div>
  );
}

function InviteCodeCard({ gameId }: { gameId: string }) {
  const [code, setCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<'new' | 'off' | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const value = await getJoinCode(gameId);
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
  }, [gameId, reloadTick]);

  async function copyCode() {
    if (!code) return;
    const ok = await copyText(code);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 2000);
  }

  async function makeNewCode() {
    setBusy(true);
    setError(null);
    try {
      const next = await regenerateJoinCode(gameId);
      setCode(next);
      setCopied(false);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  async function turnOffCode() {
    setBusy(true);
    setError(null);
    try {
      await revokeJoinCode(gameId);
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
        title="Invite code"
        subtitle="Learners enter this code in the app to join your class."
      />
      {error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}
      {loading ? <LoadingState label="Fetching the invite code..." rows={2} /> : null}
      {!loading && !error ? (
        <div className="invite-card">
          {code ? (
            <>
              <span className="invite-code">{code.toUpperCase()}</span>
              <div className="assignment-actions">
                <button type="button" className="btn btn-primary" onClick={copyCode} disabled={busy}>
                  <Copy size={16} aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirm('new')}
                  disabled={busy}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  New code
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirm('off')}
                  disabled={busy}
                >
                  Turn off code
                </button>
              </div>
              <span className="invite-meta">New learners join with this code.</span>
            </>
          ) : (
            <>
              <EmptyState
                icon={KeyRound}
                centered
                title="No code right now"
                note="Nobody can join by code until you make one. Learners already in the class are not affected."
              />
              <button type="button" className="btn btn-primary" onClick={makeNewCode} disabled={busy}>
                <KeyRound size={16} aria-hidden="true" />
                {busy ? 'Generating...' : 'New code'}
              </button>
            </>
          )}
        </div>
      ) : null}

      {confirm === 'new' ? (
        <ConfirmDialog
          title="Replace the current code?"
          message="Anyone with the old code can no longer join."
          confirmLabel="New code"
          onConfirm={makeNewCode}
          onCancel={() => setConfirm(null)}
          busy={busy}
        />
      ) : null}
      {confirm === 'off' ? (
        <ConfirmDialog
          title="Turn off joining by code?"
          message="Learners without a link cannot join until you turn it back on."
          confirmLabel="Turn off code"
          danger
          onConfirm={turnOffCode}
          onCancel={() => setConfirm(null)}
          busy={busy}
        />
      ) : null}
    </NeoCard>
  );
}

const ALLOWED_STATUS_CHANGES: Record<GameStatus, GameStatus[]> = {
  draft: ['active', 'archived'],
  active: ['paused', 'archived'],
  paused: ['active', 'archived'],
  archived: ['active'],
};

const STATUS_CONSEQUENCE: Record<GameStatus, string> = {
  draft: 'Opening the class lets learners join and start their assignments.',
  active: 'Closing joining keeps current learners and blocks new ones. You can reopen anytime.',
  paused: 'Closing joining keeps current learners and blocks new ones. You can reopen anytime.',
  archived:
    'Archiving closes the class: assignments stop counting and new learners cannot join. You can restore it later.',
};

function StatusControl({ game, onChanged }: { game: Game; onChanged: () => void }) {
  const [busy, setBusy] = useState<GameStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'paused' | 'archived' | null>(null);

  const segments: { key: GameStatus; label: string; busyLabel: string }[] = [
    { key: 'active', label: 'Open', busyLabel: 'Opening...' },
    { key: 'paused', label: 'Close joining', busyLabel: 'Closing...' },
    { key: 'archived', label: 'Archive', busyLabel: 'Archiving...' },
  ];

  async function setStatus(next: GameStatus) {
    setBusy(next);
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
    <NeoCard>
      <SectionTitle
        title="Class status"
        subtitle="Changes apply immediately for everyone in this class."
      />
      {actionError ? <ErrorState message={actionError} /> : null}
      <div className="seg-buttons" role="group" aria-label="Class status">
        {segments.map((segment) => {
          const isCurrent = game.status === segment.key;
          const allowed = ALLOWED_STATUS_CHANGES[game.status].includes(segment.key);
          return (
            <button
              key={segment.key}
              type="button"
              className={`seg-btn${isCurrent ? ' current' : ''}`}
              aria-pressed={isCurrent}
              title={!allowed && !isCurrent ? 'Not available from the current status.' : undefined}
              onClick={() => {
                if (segment.key === 'paused' || segment.key === 'archived') setConfirm(segment.key);
                else void setStatus('active');
              }}
              disabled={busy !== null || isCurrent || !allowed}
            >
              {busy === segment.key ? segment.busyLabel : segment.label}
            </button>
          );
        })}
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 10 }}>
        {STATUS_CONSEQUENCE[game.status]}
      </p>

      {confirm === 'paused' ? (
        <ConfirmDialog
          title="Close joining?"
          message="Current learners keep learning. New learners cannot join until you reopen joining."
          confirmLabel="Close joining"
          onConfirm={() => setStatus('paused')}
          onCancel={() => setConfirm(null)}
          busy={busy === 'paused'}
        />
      ) : null}
      {confirm === 'archived' ? (
        <ConfirmDialog
          title="Archive this class?"
          message="Archiving closes the class: assignments stop counting and new learners cannot join. Learners keep their history. You can restore it later."
          confirmLabel="Archive class"
          danger
          onConfirm={() => setStatus('archived')}
          onCancel={() => setConfirm(null)}
          busy={busy === 'archived'}
        />
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Learners tab
// ---------------------------------------------------------------------------

type LearnerSort = 'name' | 'progress' | 'last' | 'xp';

const LEARNER_SORT_OPTIONS: { value: LearnerSort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'progress', label: 'Progress' },
  { value: 'last', label: 'Last active' },
  { value: 'xp', label: 'XP' },
];

function LearnersTab({ gameId }: { gameId: string }) {
  const [members, setMembers] = useState<GameMemberWithPlayer[]>([]);
  const [rollups, setRollups] = useState<Map<string, PlayerRollup>>(new Map());
  const [rollupsError, setRollupsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<LearnerSort>('name');
  const [removing, setRemoving] = useState<GameMemberWithPlayer | null>(null);
  const [busyRemove, setBusyRemove] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        setRollupsError(null);
        const rows = await listActiveMembers(gameId);
        if (cancelled) return;
        setMembers(rows);
        try {
          const rollupRows = await gmPlayerRollups(rows.map((row) => row.player_id));
          if (!cancelled) {
            setRollups(new Map(rollupRows.map((rollup) => [rollup.player_id, rollup])));
          }
        } catch (rollupErr) {
          if (!cancelled) {
            setRollups(new Map());
            setRollupsError(describeError(rollupErr));
          }
        }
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

  // Debounced client-side search (250ms).
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim().toLowerCase()), 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  async function confirmRemove() {
    if (!removing) return;
    setBusyRemove(true);
    setRemoveError(null);
    try {
      await removeMember(removing.id);
      setRemoving(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setRemoveError(describeError(err));
    } finally {
      setBusyRemove(false);
    }
  }

  const nameOf = (member: GameMemberWithPlayer) => member.player?.display_name ?? 'Learner';

  const visible = useMemo(() => {
    const filtered = search
      ? members.filter((member) => nameOf(member).toLowerCase().includes(search))
      : members;
    const byName = (a: GameMemberWithPlayer, b: GameMemberWithPlayer) =>
      nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' });
    const lastTime = (member: GameMemberWithPlayer) => {
      const iso = rollups.get(member.player_id)?.last_activity;
      const time = iso ? new Date(iso).getTime() : 0;
      return Number.isNaN(time) ? 0 : time;
    };
    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'progress':
          return (
            (rollups.get(b.player_id)?.lessons_completed ?? -1) -
              (rollups.get(a.player_id)?.lessons_completed ?? -1) || byName(a, b)
          );
        case 'last':
          return lastTime(b) - lastTime(a) || byName(a, b);
        case 'xp':
          return (
            (rollups.get(b.player_id)?.xp_from_runs ?? -1) -
              (rollups.get(a.player_id)?.xp_from_runs ?? -1) || byName(a, b)
          );
        default:
          return byName(a, b);
      }
    });
  }, [members, rollups, search, sortBy]);

  return (
    <NeoCard>
      <SectionTitle title="Learners" subtitle="Everyone currently in this class." />

      {!loading && !error && members.length > 0 ? (
        <div className="toolbar" style={{ marginTop: 12, marginBottom: 8 }}>
          {members.length > 8 ? (
            <span className="search-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search learners by name"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search learners by name"
              />
            </span>
          ) : null}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="learner-sort" className="faint" style={{ fontSize: 12.5 }}>
              Sort
            </label>
            <select
              id="learner-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as LearnerSort)}
              aria-label="Sort learners"
            >
              {LEARNER_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </span>
        </div>
      ) : null}

      {removeError ? <ErrorState message={removeError} /> : null}
      {loading ? <LoadingState label="Loading learners..." rows={4} /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}
      {!loading && !error && rollupsError ? (
        <p className="faint" style={{ fontSize: 12.5 }}>
          Progress details could not be loaded ({rollupsError}), so some columns show dashes.
        </p>
      ) : null}

      {!loading && !error && members.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No learners yet"
          note="Share the invite code from the Overview tab."
        />
      ) : null}

      {!loading && !error && members.length > 0 && visible.length === 0 ? (
        <EmptyState title={`No learners match "${searchInput.trim()}".`} />
      ) : null}

      {!loading && !error && visible.length > 0 ? (
        <div className="table-wrap">
          <table className="table-cards">
            <thead>
              <tr>
                <th>Learner</th>
                <th>Progress</th>
                <th>Last active</th>
                <th>XP</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {visible.map((member) => {
                const name = nameOf(member);
                const rollup = rollups.get(member.player_id);
                const stale = isStale(rollup?.last_activity);
                return (
                  <tr key={member.id}>
                    <td data-label="Learner">
                      <span className="cell-name">
                        <AvatarTile name={member.player?.display_name} />
                        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                          <Link to={`/players/${member.player_id}`} className="roster-name">
                            {name}
                          </Link>
                          <span className="roster-meta">Joined {formatDate(member.joined_at)}</span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Progress">
                      {rollup
                        ? `${rollup.lessons_completed} lesson${rollup.lessons_completed === 1 ? '' : 's'}`
                        : '--'}
                    </td>
                    <td data-label="Last active">
                      {rollup?.last_activity ? (
                        <span className="last-active-cell">
                          {relativeTime(rollup.last_activity)}
                          {stale ? (
                            <span
                              className="attention-dot"
                              role="img"
                              aria-label="Inactive for 7+ days"
                              title="Inactive for 7+ days"
                            />
                          ) : null}
                        </span>
                      ) : (
                        '--'
                      )}
                    </td>
                    <td data-label="XP">{rollup ? String(rollup.xp_from_runs) : '--'}</td>
                    <td data-label="Actions" className="cell-actions no-label">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setRemoveError(null);
                          setRemoving(member);
                        }}
                      >
                        <UserMinus size={14} aria-hidden="true" />
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {!loading && !error && members.length > 0 ? (
        <p className="faint" style={{ fontSize: 12, marginTop: 8 }}>
          Removing a learner keeps their history: the record is marked removed instead of deleted,
          so their learning progress is never lost.
        </p>
      ) : null}

      {removing ? (
        <ConfirmDialog
          title="Remove from class"
          message={`Remove ${nameOf(removing)} from this class? Their learning progress stays.`}
          confirmLabel="Remove"
          danger
          busy={busyRemove}
          onConfirm={confirmRemove}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Assignments tab
// ---------------------------------------------------------------------------

function AssignmentsTab({ gameId }: { gameId: string }) {
  const [assignments, setAssignments] = useState<AssignmentWithGame[]>([]);
  const [attached, setAttached] = useState<GameCourseRow[]>([]);
  const [customAttached, setCustomAttached] = useState<GameCustomCourseRow[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [customDocs, setCustomDocs] = useState<Map<string, CustomDoc>>(new Map());
  const [completedCounts, setCompletedCounts] = useState<Map<string, number>>(new Map());
  const [learnerCount, setLearnerCount] = useState<number | null>(null);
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
        const [rows, courseRows, allCourses, customRows, learners] = await Promise.all([
          listAssignments(gameId),
          listGameCourses(gameId),
          listCourses(),
          listGameCustomCourses(gameId),
          countActiveMembers(gameId),
        ]);
        const counts = await countCompletedByAssignment(rows.map((row) => row.id));
        if (cancelled) return;
        setAssignments(rows);
        setAttached(courseRows);
        setCourses(allCourses);
        setCustomAttached(customRows);
        setCompletedCounts(counts);
        setLearnerCount(learners);
        setCustomDocs(new Map());

        // Custom course content, only for courses actually referenced by the
        // listed assignments, so list rows can show target titles.
        const referenced = new Set(rows.map((row) => row.course_id));
        const customIds = customRows
          .map((row) => row.custom_course_id)
          .filter((customId) => referenced.has(customId));
        if (customIds.length > 0) {
          const loaded = await Promise.all(
            customIds.map(async (customId) => {
              try {
                return [customId, parseCustomDoc((await getCustomCourse(customId)).content)] as const;
              } catch {
                return null;
              }
            }),
          );
          if (!cancelled) {
            setCustomDocs(
              new Map(
                loaded.filter((item): item is readonly [string, CustomDoc] => item !== null),
              ),
            );
          }
        }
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
    attached.find((row) => row.course_id === courseId)?.course?.title ??
    customAttached.find((row) => row.custom_course_id === courseId)?.custom_course?.title ??
    courses.find((course) => course.id === courseId)?.title ??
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
        subtitle="Drafts, published work and archived history for this class."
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
          note="Create an assignment, then publish it so learners see it in the app."
        />
      ) : null}

      {!loading && !error ? (
        <div className="stack" style={{ gap: 12, marginTop: 12 }}>
          {assignments.map((assignment) => {
            const completed = completedCounts.get(assignment.id) ?? 0;
            const targetTitle = targetTitleFor(
              assignment.course_id,
              assignment.target_type,
              assignment.target_id,
              customDocs,
            );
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
                  <Chip label={TARGET_KIND_LABELS[assignment.target_type]} bg="surface" />
                  <span className="faint" style={{ fontSize: 12.5 }}>
                    {targetTitle}
                  </span>
                  <Chip
                    label={`${completed} of ${learnerCount ?? 0} learners completed`}
                    bg="surface"
                  />
                </div>
                <div className="assignment-meta">
                  <span className="faint" style={{ fontSize: 12.5 }}>
                    Due: {assignment.due_at ? formatDateTime(assignment.due_at) : 'not set'}
                  </span>
                </div>
                {assignment.instructions ? (
                  <p className="assignment-note">{assignment.instructions}</p>
                ) : null}
                <div className="assignment-actions">
                  {editingDueId === assignment.id ? (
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
        <CreateAssignmentModal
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

function CreateAssignmentModal({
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
  const [unitId, setUnitId] = useState('');
  const [targetChoice, setTargetChoice] = useState('');
  const [instructions, setInstructions] = useState('');
  const [startAt, setStartAt] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dueInputRef = useRef<HTMLInputElement | null>(null);

  // Custom course content for the target picker (fetched when a custom
  // course is selected; ids must match what the student app stores so the
  // completion trigger can match attempts).
  const [customDoc, setCustomDoc] = useState<CustomDoc | null>(null);
  const [customLoading, setCustomLoading] = useState(false);

  const selectedCustom = customAttached.find((row) => row.custom_course_id === courseId);
  const outline = courseId ? courseOutlineFor(courseId) : undefined;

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
        setCustomDoc(parseCustomDoc(row.content));
        setUnitId('');
        setTargetChoice('');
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

  const outlineUnit = outline?.units.find((unit) => unit.id === unitId);
  const customModule = customDoc?.modules.find((mod) => mod.id === unitId);
  const hasCourses = attached.length > 0 || customAttached.length > 0;

  function changeCourse(next: string) {
    setCourseId(next);
    setUnitId('');
    setTargetChoice('');
    setError(null);
  }

  async function submit(publish: boolean) {
    setError(null);
    const parsed = parseTargetChoice(targetChoice);
    if (!title.trim()) {
      setError('Give the assignment a title.');
      return;
    }
    if (!courseId) {
      setError('Pick one of the class courses.');
      return;
    }
    if (!parsed) {
      setError('Pick the lesson or test learners should complete.');
      return;
    }
    setBusy(true);
    try {
      const input = {
        game_id: gameId,
        course_id: courseId,
        target_type: parsed.type,
        target_id: parsed.id,
        title: title.trim(),
        instructions: instructions.trim(),
        start_at: datetimeLocalToIso(startAt),
        due_at: datetimeLocalToIso(dueAt),
      };
      if (publish) {
        // Draft insert + explicit publish update (same two-step as before).
        const newId = await createDraftAssignment(input);
        await updateAssignment(newId, { status: 'published' });
      } else {
        await createAssignment(input);
      }
      onCreated();
      onClose();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Modal labelledBy="create-assignment-title" title="New assignment" onClose={onClose}>
      <div className="assignment-sheet">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit(true);
          }}
          className="form-grid"
          style={{ marginTop: 4 }}
        >
          <div className="form-field form-span-2">
            <label htmlFor="assignment-title">Title</label>
            <input
              id="assignment-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Loops practice"
            />
          </div>
          <div className="form-field form-span-2">
            <label htmlFor="assignment-course">Course</label>
            <select
              id="assignment-course"
              value={courseId}
              onChange={(e) => changeCourse(e.target.value)}
              disabled={!hasCourses}
            >
              <option value="">Choose a course</option>
              {attached.length > 0 ? (
                <optgroup label="Kodumi courses">
                  {attached.map((row) => (
                    <option key={row.course_id} value={row.course_id}>
                      {row.course?.title ?? row.course_id}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {customAttached.length > 0 ? (
                <optgroup label="Your courses">
                  {customAttached.map((row) => (
                    <option key={row.custom_course_id} value={row.custom_course_id}>
                      {row.custom_course?.title ?? row.custom_course_id}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            {!hasCourses ? <span className="helper">Add a course first (Courses tab).</span> : null}
          </div>

          {courseId ? (
            <div className="cascade-selects form-span-2">
              <div className="form-field">
                <label htmlFor="assignment-unit">Unit</label>
                {customLoading ? (
                  <span className="helper">Loading the course outline...</span>
                ) : (
                  <select
                    id="assignment-unit"
                    value={unitId}
                    onChange={(e) => {
                      setUnitId(e.target.value);
                      setTargetChoice('');
                    }}
                  >
                    <option value="">Choose a unit</option>
                    {outline
                      ? outline.units.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.title}
                          </option>
                        ))
                      : (customDoc?.modules ?? []).map((mod) => (
                          <option key={mod.id} value={mod.id}>
                            {mod.title || mod.id}
                          </option>
                        ))}
                  </select>
                )}
              </div>
              <div className="form-field">
                <label htmlFor="assignment-target">Target</label>
                {!outline && !customDoc && !customLoading ? (
                  <span className="helper">
                    The outline for this course is not available. Choose a different course.
                  </span>
                ) : (
                  <select
                    id="assignment-target"
                    value={targetChoice}
                    onChange={(e) => setTargetChoice(e.target.value)}
                    disabled={!unitId}
                  >
                    <option value="">
                      {unitId ? 'Choose the lesson or test' : 'Choose a unit first'}
                    </option>
                    {outlineUnit ? (
                      <>
                        {outlineUnit.lessons.map((lesson) => (
                          <option key={lesson.id} value={`lesson:${lesson.id}`}>
                            {lesson.title}
                          </option>
                        ))}
                        {outlineUnit.unitTest ? (
                          <option value={`module_exam:${outlineUnit.unitTest.id}`}>
                            {outlineUnit.unitTest.title}
                          </option>
                        ) : null}
                      </>
                    ) : null}
                    {customModule && customDoc ? (
                      <>
                        {customDoc.lessons
                          .filter((lesson) => lesson.moduleId === customModule.id)
                          .map((lesson) => (
                            <option key={lesson.id} value={`lesson:${lesson.id}`}>
                              {lesson.title || lesson.id}
                            </option>
                          ))}
                        <option value={`module_exam:module:${courseId}:${customModule.id}`}>
                          {customModule.title || customModule.id} test
                        </option>
                      </>
                    ) : null}
                    {outline?.finalTest || customDoc?.hasCourseExam ? (
                      <optgroup label="Whole course">
                        {outline?.finalTest ? (
                          <option value={`course_exam:${outline.finalTest.id}`}>
                            {outline.finalTest.title}
                          </option>
                        ) : (
                          <option value={`course_exam:course:${courseId}`}>Final test</option>
                        )}
                      </optgroup>
                    ) : null}
                  </select>
                )}
              </div>
            </div>
          ) : null}

          <div className="form-field form-span-2">
            <label htmlFor="assignment-instructions">Instructions (optional)</label>
            <textarea
              id="assignment-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="What should learners do?"
            />
          </div>
          <div className="form-field form-span-2">
            <label htmlFor="assignment-due">Due date (optional)</label>
            <div className="due-presets">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDueAt(presetDueValue(1))}
              >
                Tomorrow
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDueAt(presetDueValue(7))}
              >
                In 1 week
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => dueInputRef.current?.focus()}
              >
                Pick a date
              </button>
            </div>
            <input
              id="assignment-due"
              ref={dueInputRef}
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </div>
          <div className="form-field form-span-2">
            <label htmlFor="assignment-start">Start (optional)</label>
            <input
              id="assignment-start"
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void submit(false)}
                disabled={busy}
              >
                {busy ? 'Saving...' : 'Save as draft'}
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Publishing...' : 'Publish'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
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

  // "Add a course" search: narrows the options in the select only.
  // The add handler, attachId state and candidates-based disable logic stay untouched.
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
    // add button can never add a course hidden from the picker.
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
          'Learners already have progress in this course, so deleting it is blocked. Remove it from this class instead - that keeps the learning content.',
        );
      } else {
        setActionError(describeError(err));
      }
    } finally {
      setBusyCustom(false);
    }
  }

  /** Export one custom course's content as a downloadable file. */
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
      <SectionTitle title="Courses" subtitle="Courses learners see in this class." />

      {actionError ? <ErrorState message={actionError} /> : null}
      {loading ? <LoadingState label="Loading courses..." rows={3} /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          {/* ---- Kodumi catalog courses: in the class vs available to add ---- */}
          <div className="course-zone">
            <div className="course-zone-head">
              <h3 className="course-zone-title">
                <BookOpen size={15} aria-hidden="true" />
                In this class
              </h3>
            </div>
            <div className="meta-row">
              {attached.length === 0 ? (
                <span className="faint" style={{ fontSize: 13 }}>
                  No catalog courses in this class yet.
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
                      aria-label={`Remove course ${row.course?.title ?? row.course_id}`}
                    >
                      Remove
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
                Add a course
              </h3>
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
                  aria-label="Course to add"
                  disabled={candidates.length === 0}
                >
                  <option value="">Choose a course to add</option>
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
                {busyAttach ? 'Adding...' : 'Add course'}
              </button>
            </div>

            {candidates.length === 0 ? (
              <p className="course-zone-note">
                Every available catalog course is already part of this class (planned courses cannot
                be added yet).
              </p>
            ) : filteredCandidates.length === 0 ? (
              <p className="course-zone-note">No available courses match your search.</p>
            ) : null}
          </div>

          {/* ---- Instructor-created courses ---- */}
          <div className="course-zone">
            <div className="course-zone-head">
              <h3 className="course-zone-title">
                <Sparkles size={15} aria-hidden="true" />
                Your courses
              </h3>
            </div>
            <p className="course-zone-note">
              Learning content you created with the course builder. Removing one from this class
              keeps the content; deleting is only possible while no learner progress exists.
            </p>

            <div className="meta-row">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setBuilderOpen(true)}>
                <Sparkles size={14} aria-hidden="true" />
                Create course
              </button>
            </div>

            {customAttached.length === 0 ? (
              <p className="course-zone-note">No courses here yet. Create one to add your own lessons and tests.</p>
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
                            {meta?.title ?? 'Your course'}
                          </strong>
                          <span className="faint" style={{ fontSize: 12 }}>
                            {meta?.lesson_count ?? 0} lesson{meta?.lesson_count === 1 ? '' : 's'}
                            {meta ? ` - updated ${formatDate(meta.updated_at)}` : ''}
                          </span>
                        </div>
                        <Chip label="Your course" bg="surface" />
                      </div>
                      <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditCustomId(row.custom_course_id)}
                          aria-label={`Edit ${meta?.title ?? 'your course'}`}
                        >
                          <Pencil size={14} aria-hidden="true" />
                          Edit course
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => exportCustom(row)}
                          aria-label={`Export ${meta?.title ?? 'your course'}`}
                        >
                          <Download size={14} aria-hidden="true" />
                          Export
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setConfirmDetachCustom(row)}
                          disabled={busyCustom}
                          aria-label={`Remove ${meta?.title ?? 'your course'} from this class`}
                        >
                          Remove from class
                        </button>
                        {/* Delete sits in its own separated zone (danger styling kept). */}
                        <span className="row-danger-zone">
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => setConfirmDeleteCustom(row)}
                            disabled={busyCustom}
                            aria-label={`Delete ${meta?.title ?? 'your course'} permanently`}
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
        <Suspense fallback={null}>
          <CustomCourseBuilder
            gameId={gameId}
            onClose={() => setBuilderOpen(false)}
            onSaved={() => {
              setBuilderOpen(false);
              setReloadTick((t) => t + 1);
            }}
          />
        </Suspense>
      ) : null}

      {editCustomId ? (
        <Suspense fallback={null}>
        <CustomCourseBuilder
          courseId={editCustomId}
          gameId={gameId}
          onClose={() => setEditCustomId(null)}
          onSaved={() => {
            setEditCustomId(null);
            setReloadTick((t) => t + 1);
          }}
        />
        </Suspense>
      ) : null}

      {confirmDetachCustom ? (
        <ConfirmDialog
          title="Remove this course from the class?"
          message="Learners will no longer see it in this class. The course content itself is kept - you can add it again or edit it later."
          confirmLabel="Remove from class"
          busy={busyCustom}
          onConfirm={() => confirmDetachCustom && detachCustom(confirmDetachCustom)}
          onCancel={() => setConfirmDetachCustom(null)}
        />
      ) : null}

      {confirmDeleteCustom ? (
        <ConfirmDialog
          title="Delete this course permanently?"
          message="This permanently deletes the course content. It is refused while learners still have progress in the course - remove it from the class instead."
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
// Settings tab
// ---------------------------------------------------------------------------

function SettingsTab({ game, onChanged }: { game: Game; onChanged: () => void }) {
  const [name, setName] = useState(game.name);
  const [description, setDescription] = useState(game.description ?? '');
  const [maxLearners, setMaxLearners] = useState(game.max_players === null ? '' : String(game.max_players));
  const [visibility, setVisibility] = useState<GameVisibility>(game.visibility);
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
      setError('The class needs a name.');
      return;
    }
    const trimmedCapacity = maxLearners.trim();
    let maxPlayers: number | null = null;
    if (trimmedCapacity) {
      const parsed = Number.parseInt(trimmedCapacity, 10);
      if (Number.isNaN(parsed) || parsed <= 0 || String(parsed) !== trimmedCapacity) {
        setError('Max learners must be a positive whole number.');
        return;
      }
      maxPlayers = parsed;
    }
    const patch: GamePatch = {
      name: trimmedName,
      description: description.trim(),
      max_players: maxPlayers,
      visibility,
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

  async function setStatus(next: GameStatus) {
    setBusy(true);
    setError(null);
    try {
      await updateGame(game.id, { status: next });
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
        <SectionTitle title="Settings" subtitle="Name, description and limits for this class." />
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
              placeholder="What is this class about?"
            />
          </div>
          <div className="form-field form-span-2">
            <label htmlFor="settings-capacity">Max learners</label>
            <input
              id="settings-capacity"
              type="number"
              min={1}
              step={1}
              value={maxLearners}
              onChange={(e) => setMaxLearners(e.target.value)}
              placeholder="Leave empty for no limit"
            />
            <span className="helper">Positive whole number, or empty for no limit.</span>
          </div>
          <div className="form-field form-span-2">
            <span className="faint" style={{ fontSize: 12.5, fontWeight: 700 }}>
              Who can find this class
            </span>
            <div
              className="check-grid"
              role="radiogroup"
              aria-label="Who can find this class"
              style={{ marginTop: 8 }}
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
                    disabled={busy}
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
        <SectionTitle title="Danger zone" subtitle="One-way doors live here." />
        {game.status === 'archived' ? (
          <>
            <p className="faint" style={{ fontSize: 13 }}>
              This class is archived. Restore it to open it again.
            </p>
            <div className="modal-actions" style={{ marginTop: 10, justifyContent: 'flex-start' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStatus('active')}
                disabled={busy}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {busy ? 'Restoring...' : 'Restore class'}
              </button>
            </div>
          </>
        ) : (
          <div className="danger-zone" style={{ marginTop: 12 }}>
            <span className="assignment-title">Archive this class</span>
            <p className="assignment-note">
              Archiving closes the class: assignments stop counting and new learners cannot join.
              You can restore it later.
            </p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setConfirmArchive(true)}
              disabled={busy}
              style={{ alignSelf: 'flex-start' }}
            >
              <Archive size={16} aria-hidden="true" />
              Archive class
            </button>
          </div>
        )}
      </NeoCard>

      {confirmArchive ? (
        <ConfirmDialog
          title="Archive this class?"
          message="Archiving closes the class: assignments stop counting and new learners cannot join. Learners keep their history. You can restore it later."
          confirmLabel="Archive class"
          danger
          onConfirm={() => setStatus('archived')}
          onCancel={() => setConfirmArchive(false)}
          busy={busy}
        />
      ) : null}
    </div>
  );
}
