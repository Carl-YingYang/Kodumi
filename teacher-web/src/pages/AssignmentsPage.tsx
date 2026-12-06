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
  listAssignments,
  listCourses,
  listGameSummaries,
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
 * and jump straight into the owning Game's Assignments tab.
 */
export default function AssignmentsPage() {
  const [assignments, setAssignments] = useState<AssignmentWithGame[]>([]);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [completedCounts, setCompletedCounts] = useState<Map<string, number>>(new Map());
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
      const [rows, gameRows, courseRows] = await Promise.all([
        listAssignments(),
        listGameSummaries(),
        listCourses(),
      ]);
      const counts = await countCompletedByAssignment(rows.map((row) => row.id));
      setAssignments(rows);
      setGames(gameRows);
      setCourses(courseRows);
      setCompletedCounts(counts);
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
  const courseTitleFor = (courseId: string) =>
    courses.find((course) => course.id === courseId)?.title ?? courseId;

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
                        {completed} player{completed === 1 ? '' : 's'}
                      </span>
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
