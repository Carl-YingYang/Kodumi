import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  EyeOff,
  Gamepad2,
  Globe,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import {
  describeError,
  fetchActiveMembersByGame,
  listGameCoursesBulk,
  listGames,
  GAME_STATUS_LABELS,
} from '../lib/api';
import { Chip, EmptyState, ErrorState, LoadingState, NeoCard, PageHeader } from '../components/ui';
import { formatDate } from '../theme';
import type { Game, GameCourseRow, GameStatus } from '../types';

const STATUS_FILTERS: { value: 'all' | GameStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
];

/** Public games are listed in Player discovery while active; private need the join code. */
function VisibilityChip({ visibility }: { visibility: Game['visibility'] }) {
  const isPublic = visibility === 'public';
  return (
    <Chip
      label={isPublic ? 'Public' : 'Private'}
      icon={isPublic ? Globe : EyeOff}
      bg={isPublic ? 'mint' : 'lavender'}
    />
  );
}

/**
 * Games list: every Game this Game Master owns (RLS scoping), with live member
 * counts and attached course chips. Create opens the multi-step wizard page
 * (/games/new) which supports existing catalog courses AND custom JSON
 * courses in any combination.
 */
export default function GamesPage() {
  const navigate = useNavigate();
  const [games, setGames] = useState<Game[]>([]);
  const [memberCounts, setMemberCounts] = useState<Map<string, number>>(new Map());
  const [gameCourses, setGameCourses] = useState<GameCourseRow[]>([]);
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GameStatus>('all');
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
      const [memberMap, courseRows] = await Promise.all([
        fetchActiveMembersByGame(ids),
        listGameCoursesBulk(ids),
      ]);
      setGames(rows);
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
          <button type="button" className="btn btn-primary" onClick={() => navigate('/games/new')}>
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
                      <VisibilityChip visibility={game.visibility} />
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
    </div>
  );
}
