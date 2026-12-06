import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChevronRight,
  ClipboardList,
  Gamepad2,
  Search,
} from 'lucide-react';
import {
  ASSIGNMENT_STATUS_LABELS,
  TARGET_LABELS,
  countCompletedByAssignment,
  describeError,
  fetchActiveMembersByGame,
  listAssignments,
  listCourses,
  listGameSummaries,
  listOwnCustomCourses,
  type GameSummary,
} from '../lib/api';
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
} from '../components/ui';
import { formatDateTime } from '../theme';
import type { AssignmentStatus, AssignmentWithGame, Course } from '../types';

const STATUS_FILTERS: { value: 'all' | AssignmentStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
];

/**
 * Global assignments view across every owned Game (RLS scoping): filter by
 * Game, course, status or title search, see completed counts per assignment
 * ("X of Y Players", where Y is the Game's active membership) and jump
 * straight into the owning Game's Assignments tab. Custom-course titles are
 * merged into the course lookup so they never render as raw uuids.
 */
export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<AssignmentWithGame[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [completedCounts, setCompletedCounts] = useState<Map<string, number>>(new Map());
  /** game_id -> active member ids: the completion denominator per assignment. */
  const [memberCounts, setMemberCounts] = useState<Map<string, string[]>>(new Map());
  /** Custom-course id -> title, so owned custom courses never show as uuids. */
  const [customTitles, setCustomTitles] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [gameFilter, setGameFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AssignmentStatus>('all');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');

  // Debounce the title search (client-side over the loaded list).
  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [rows, gameRows, courseRows, customCourseRows] = await Promise.all([
        listAssignments(),
        listGameSummaries(),
        listCourses(),
        // Custom course titles; a failure only loses titles (raw ids show),
        // never the page.
        listOwnCustomCourses().catch(() => []),
      ]);
      const counts = await countCompletedByAssignment(rows.map((row) => row.id));

      // Active members per referenced Game give the honest "of Y" denominator.
      // A failure degrades to denominators of 0 (plain "X players" wording,
      // no Overdue/Complete chips) instead of breaking the page.
      let members = new Map<string, string[]>();
      try {
        members = await fetchActiveMembersByGame(
          Array.from(new Set(rows.map((row) => row.game_id))),
        );
      } catch {
        members = new Map();
      }

      setAssignments(rows);
      setGames(gameRows);
      setCourses(courseRows);
      setCustomTitles(
        new Map(
          (customCourseRows as { id: string; title: string }[]).map((course) => [
            course.id,
            course.title,
          ]),
        ),
      );
      setCompletedCounts(counts);
      setMemberCounts(members);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const gameNameFor = (gameId: string) =>
    games.find((game) => game.id === gameId)?.name ?? gameId;
  // Custom courses win over the catalog: their titles live in a separate
  // table, so a catalog-only lookup would render the raw uuid.
  const courseTitleFor = (courseId: string) => {
    const custom = customTitles.get(courseId);
    if (custom) return `${custom} (custom)`;
    return courses.find((course) => course.id === courseId)?.title ?? courseId;
  };

  const filtered = assignments.filter((assignment) => {
    if (gameFilter && assignment.game_id !== gameFilter) return false;
    if (courseFilter && assignment.course_id !== courseFilter) return false;
    if (statusFilter !== 'all' && assignment.status !== statusFilter) return false;
    if (query && !assignment.title.toLowerCase().includes(query)) return false;
    return true;
  });

  const courseIds = Array.from(new Set(assignments.map((assignment) => assignment.course_id))).sort();

  return (
    <div className="stack">
      <PageHeader
        kicker="Across all games"
        title="Assignments"
        subtitle="Every draft, published goal and archived assignment in your learning world."
      />

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading assignments..." rows={4} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          <NeoCard>
            <div className="filters-row">
              <span>
                <select
                  value={gameFilter}
                  onChange={(e) => setGameFilter(e.target.value)}
                  aria-label="Filter by Game"
                >
                  <option value="">All Games</option>
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </span>
              <span>
                <select
                  value={courseFilter}
                  onChange={(e) => setCourseFilter(e.target.value)}
                  aria-label="Filter by course"
                >
                  <option value="">All courses</option>
                  {courseIds.map((courseId) => (
                    <option key={courseId} value={courseId}>
                      {courseTitleFor(courseId)}
                    </option>
                  ))}
                </select>
              </span>
              <div className="meta-row" role="group" aria-label="Filter by status">
                {STATUS_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className={`chip-btn${statusFilter === filter.value ? ' active' : ''}`}
                    onClick={() => setStatusFilter(filter.value)}
                    aria-pressed={statusFilter === filter.value}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
              <span className="search-wrap">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search by title"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  aria-label="Search assignments by title"
                />
              </span>
              <Chip label={`${filtered.length} assignment${filtered.length === 1 ? '' : 's'}`} bg="surface" />
            </div>
          </NeoCard>

          {assignments.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={ClipboardList}
                mascot="/companions/nimbus.png"
                title="No assignments yet."
                note="Open a Game and create your first assignment from its Assignments tab."
              />
            </NeoCard>
          ) : filtered.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={Search}
                title="No assignments match your filters."
                note="Try another game, course, status or search term."
              />
            </NeoCard>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {filtered.map((assignment) => {
                const completed = completedCounts.get(assignment.id) ?? 0;
                const playerTotal = memberCounts.get(assignment.game_id)?.length ?? 0;
                const dueTime = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
                const overdue =
                  dueTime !== null &&
                  dueTime < Date.now() &&
                  playerTotal > 0 &&
                  completed < playerTotal;
                const allDone = playerTotal > 0 && completed >= playerTotal;
                return (
                  <div key={assignment.id} className="row-card">
                    <div className="assignment-head">
                      <span className="assignment-title">{assignment.title}</span>
                      <Chip
                        className={`status-${assignment.status}`}
                        bg="surface"
                        label={ASSIGNMENT_STATUS_LABELS[assignment.status]}
                      />
                    </div>
                    <div className="assignment-meta">
                      <Chip
                        label={assignment.game?.name ?? gameNameFor(assignment.game_id)}
                        icon={Gamepad2}
                        bg="surface"
                      />
                      <Chip
                        label={courseTitleFor(assignment.course_id)}
                        icon={BookOpen}
                        bg="surface"
                      />
                      <Chip label={TARGET_LABELS[assignment.target_type]} bg="surface" />
                      <span className="code-chip">{assignment.target_id}</span>
                    </div>
                    <div className="assignment-meta">
                      <span className="faint" style={{ fontSize: 12.5 }}>
                        Due: {assignment.due_at ? formatDateTime(assignment.due_at) : 'not set'} | Completed by{' '}
                        {playerTotal > 0
                          ? `${completed} of ${playerTotal} player${playerTotal === 1 ? '' : 's'}`
                          : `${completed} player${completed === 1 ? '' : 's'}`}
                      </span>
                      {overdue ? <Chip label="Overdue" bg="coral" /> : null}
                      {allDone ? <Chip label="Complete" bg="mint" /> : null}
                    </div>
                    <div className="assignment-actions">
                      <Link
                        className="btn btn-secondary btn-sm"
                        to={`/games/${assignment.game_id}?tab=assignments`}
                      >
                        Open game
                        <ChevronRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
