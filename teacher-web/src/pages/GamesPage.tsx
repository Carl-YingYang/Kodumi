import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Gamepad2,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  createGame,
  describeError,
  fetchActiveMembersByGame,
  listCourses,
  listGameCoursesBulk,
  listGames,
  GAME_STATUS_LABELS,
} from '../lib/api';
import { Modal } from '../components/Modal';
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
} from '../components/ui';
import { formatDate } from '../theme';
import type { Course, Game, GameCourseRow, GameStatus } from '../types';

const STATUS_FILTERS: { value: 'all' | GameStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
];

/** Create-game modal form. Available courses only, per the catalog contract. */
function CreateGameForm({ courses, onClose }: { courses: Course[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'active'>('draft');
  const [capacity, setCapacity] = useState('');
  const [selectedCourses, setSelectedCourses] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const availableCourses = courses.filter((course) => course.is_available);

  function toggleCourse(courseId: string) {
    setSelectedCourses((current) => {
      const next = new Set(current);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Give your Game a name.');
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

    setBusy(true);
    try {
      const newId = await createGame({
        name: trimmedName,
        description: description.trim(),
        status,
        courseIds: Array.from(selectedCourses),
        maxPlayers,
      });
      onClose();
      navigate(`/games/${newId}`);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  }

  return (
    <Modal labelledBy="create-game-title" title="Create game" onClose={onClose}>
      <form onSubmit={onSubmit} className="form-grid" style={{ marginTop: 4 }}>
        <div className="form-field form-span-2">
          <label htmlFor="game-name">Name</label>
          <input
            id="game-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Spring Coding League"
          />
        </div>
        <div className="form-field form-span-2">
          <label htmlFor="game-description">Description</label>
          <textarea
            id="game-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this Game about?"
          />
        </div>
        <div className="form-field">
          <label htmlFor="game-status">Initial status</label>
          <select
            id="game-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'active')}
          >
            <option value="draft">Draft (prepares, Players cannot join yet)</option>
            <option value="active">Active (ready for Players)</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="game-capacity">Player capacity (optional)</label>
          <input
            id="game-capacity"
            type="number"
            min={1}
            step={1}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="Leave empty for no limit"
          />
        </div>
        <div className="form-field form-span-2">
          <label>Courses</label>
          {availableCourses.length === 0 ? (
            <span className="helper">
              No available courses in the catalog yet. You can attach courses later from the
              Game's Courses tab.
            </span>
          ) : (
            <div className="check-grid">
              {availableCourses.map((course) => (
                <label
                  key={course.id}
                  className={`check-tile${selectedCourses.has(course.id) ? ' checked' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={selectedCourses.has(course.id)}
                    onChange={() => toggleCourse(course.id)}
                  />
                  <span>
                    {course.title}
                    <span className="faint" style={{ display: 'block', fontSize: 11.5 }}>
                      {course.lesson_count} lessons
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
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
              {busy ? 'Creating...' : 'Create game'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Games list: every Game this Game Master owns (RLS scoping), with live member
 * counts and attached course chips. Create opens a modal that calls the
 * create_game RPC and navigates to the new Game detail page.
 */
export default function GamesPage() {
  const [games, setGames] = useState<Game[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [memberCounts, setMemberCounts] = useState<Map<string, number>>(new Map());
  const [gameCourses, setGameCourses] = useState<GameCourseRow[]>([]);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GameStatus>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Debounce the search box (client-side filter; the owned list is small).
  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const rows = await listGames();
      const ids = rows.map((game) => game.id);
      const [memberMap, courseRows, courseList] = await Promise.all([
        fetchActiveMembersByGame(ids),
        listGameCoursesBulk(ids),
        listCourses(),
      ]);
      setGames(rows);
      setCourses(courseList);
      setMemberCounts(new Map(Array.from(memberMap.entries()).map(([id, list]) => [id, list.length])));
      setGameCourses(courseRows);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const filtered = games.filter((game) => {
    if (statusFilter !== 'all' && game.status !== statusFilter) return false;
    if (query && !game.name.toLowerCase().includes(query)) return false;
    return true;
  });

  return (
    <div className="stack">
      <PageHeader
        kicker="Game management"
        title="Games"
        subtitle="Your Games, their rosters and the courses each one opens for Players."
        right={
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={16} aria-hidden="true" />
            Create game
          </button>
        }
      />

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading your games..." rows={4} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          <NeoCard>
            <div className="filters-row">
              <span className="search-wrap">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search by game name"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  aria-label="Search games by name"
                />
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
              <Chip label={`${filtered.length} game${filtered.length === 1 ? '' : 's'}`} bg="surface" />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setReloadTick((t) => t + 1)}
                disabled={loading}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Refresh
              </button>
            </div>
          </NeoCard>

          {games.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={Gamepad2}
                mascot="/companions/ember.png"
                title="No games yet - create your first Game to open your learning world to Players."
                note="A Game bundles courses, a roster and assignments behind one join code."
              />
            </NeoCard>
          ) : filtered.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={Search}
                title="No games match your filters."
                note="Try another name or status filter."
              />
            </NeoCard>
          ) : (
            <div className="course-grid">
              {filtered.map((game) => {
                const attached = gameCourses.filter((row) => row.game_id === game.id);
                const memberCount = memberCounts.get(game.id) ?? 0;
                return (
                  <article key={game.id} className="neo-card game-card accent-blue">
                    <div className="game-title-row">
                      <span className="course-icon" style={{ width: 44, height: 44, borderRadius: 14 }}>
                        <Gamepad2 size={20} aria-hidden="true" />
                      </span>
                      <h2 className="game-title">{game.name}</h2>
                      <Chip
                        className={`status-${game.status}`}
                        bg="surface"
                        label={GAME_STATUS_LABELS[game.status]}
                      />
                    </div>
                    <p className="game-desc">
                      {game.description ? game.description : 'No description yet.'}
                    </p>
                    <div className="meta-row">
                      <Chip
                        label={`${memberCount} player${memberCount === 1 ? '' : 's'}`}
                        icon={Users}
                        bg="surface"
                      />
                      {game.max_players !== null ? (
                        <Chip label={`Capacity ${game.max_players}`} bg="surface" />
                      ) : null}
                    </div>
                    <div className="meta-row">
                      {attached.length === 0 ? (
                        <span className="faint" style={{ fontSize: 12.5 }}>
                          No courses attached yet.
                        </span>
                      ) : (
                        attached.map((row) => (
                          <Chip
                            key={`${row.game_id}-${row.course_id}`}
                            label={row.course?.title ?? row.course_id}
                            icon={BookOpen}
                            bg="surface"
                          />
                        ))
                      )}
                    </div>
                    <div className="meta-row" style={{ justifyContent: 'space-between' }}>
                      <span className="faint" style={{ fontSize: 12 }}>
                        Created {formatDate(game.created_at)}
                      </span>
                      <Link className="btn btn-secondary btn-sm" to={`/games/${game.id}`}>
                        Open
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : null}

      {showCreate ? (
        <CreateGameForm
          courses={courses}
          onClose={() => {
            setShowCreate(false);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}
    </div>
  );
}
