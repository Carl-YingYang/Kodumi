import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, Users } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import {
  describeError,
  fetchActiveMemberIds,
  gmPlayerRollups,
  listGameSummaries,
  type GameSummary,
  type PlayerRollup,
} from '../lib/api';
import {
  AvatarTile,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
} from '../components/ui';
import { formatDate } from '../theme';
import type { Profile } from '../types';

type Row = Profile & { lesson_runs: number; exam_runs: number };

type PlayerSortKey = 'name' | 'last_activity' | 'xp';

const PAGE_SIZE = 10;

/**
 * Game roster / Player management interface. Search runs server-side
 * (PostgREST ilike under RLS) with debounce; attempt volumes are counted for
 * the current page only, so the roster stays fast as it grows. A Game filter
 * narrows the list to active members of that Game (member ids are fetched
 * first, then the profiles query is scoped with `.in('id', ids)`).
 * Lifetime XP / lessons-done / last-activity come from the gm_player_rollups
 * RPC for exactly the Players on the current page; when that RPC fails the
 * columns degrade to "--" with a small inline note and the roster stays usable.
 * The sort dropdown re-orders the current page client-side only.
 */
export default function PlayersPage() {
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [gameFilter, setGameFilter] = useState('');
  const [games, setGames] = useState<GameSummary[]>([]);
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  /** player_id -> lifetime rollup for the current page's Players. */
  const [rollups, setRollups] = useState<Map<string, PlayerRollup>>(new Map());
  const [rollupsError, setRollupsError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<PlayerSortKey>('name');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Debounce the search box: commit the query 300ms after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(queryInput);
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  // Owned games for the filter select (RLS returns owned rows only).
  useEffect(() => {
    let cancelled = false;
    listGameSummaries()
      .then((rows_) => {
        if (!cancelled) setGames(rows_);
      })
      .catch(() => {
        // The filter select simply stays empty; the roster itself still works.
        if (!cancelled) setGames([]);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  // Switching the Game filter restarts at page 0.
  useEffect(() => {
    setPage(0);
  }, [gameFilter]);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const trimmed = query.trim();
    const pattern = trimmed ? `%${trimmed}%` : null;

    try {
      setLoading(true);
      setError(null);

      // Game filter: member ids first, then scope profiles with .in().
      let memberIds: string[] | null = null;
      if (gameFilter) {
        memberIds = await fetchActiveMemberIds(gameFilter);
        if (memberIds.length === 0) {
          setTotal(0);
          setRows([]);
          setLoading(false);
          return;
        }
      }

      let countQuery = supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student');
      let pageQuery = supabase
        .from('profiles')
        .select('*')
        .eq('role', 'student')
        .order('display_name', { ascending: true });
      if (memberIds) {
        countQuery = countQuery.in('id', memberIds);
        pageQuery = pageQuery.in('id', memberIds);
      }
      if (pattern) {
        countQuery = countQuery.ilike('display_name', pattern);
        pageQuery = pageQuery.ilike('display_name', pattern);
      }

      const from = page * PAGE_SIZE;
      const [{ count }, { data: profiles, error: profilesError }] = await Promise.all([
        countQuery,
        pageQuery.range(from, from + PAGE_SIZE - 1),
      ]);
      if (profilesError) throw profilesError;

      // Per-Player attempt volumes for exactly this page's Players.
      const lessonCounts = new Map<string, number>();
      const examCounts = new Map<string, number>();
      const ids = (profiles ?? []).map((profile) => profile.id);
      if (ids.length > 0) {
        const [{ data: lessonRows }, { data: examRows }] = await Promise.all([
          supabase.from('lesson_attempts').select('student_id').in('student_id', ids),
          supabase.from('exam_attempts').select('student_id').in('student_id', ids),
        ]);
        for (const row of lessonRows ?? []) {
          lessonCounts.set(row.student_id, (lessonCounts.get(row.student_id) ?? 0) + 1);
        }
        for (const row of examRows ?? []) {
          examCounts.set(row.student_id, (examCounts.get(row.student_id) ?? 0) + 1);
        }
      }

      // Lifetime rollups (XP, distinct lessons completed, last activity) for
      // exactly this page's Players. Cleared first so cells read "--" while
      // loading; a failure only degrades these columns, never the roster.
      setRollups(new Map());
      setRollupsError(null);
      if (ids.length > 0) {
        try {
          const rollupRows = await gmPlayerRollups(ids);
          setRollups(new Map(rollupRows.map((rollup) => [rollup.player_id, rollup])));
        } catch (rollupErr) {
          setRollups(new Map());
          setRollupsError(describeError(rollupErr));
        }
      }

      setTotal(count ?? 0);
      setRows(
        (profiles ?? []).map((profile) => ({
          ...profile,
          lesson_runs: lessonCounts.get(profile.id) ?? 0,
          exam_runs: examCounts.get(profile.id) ?? 0,
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [page, query, gameFilter]);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const trimmed = query.trim();
  const filterName = games.find((game) => game.id === gameFilter)?.name ?? null;
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Client-side sort of the current page's rows. Players without a rollup
  // (no synced activity, or not an active member of one of your Games) sort
  // last and display "--".
  const lastActivityTs = (playerId: string): number => {
    const value = rollups.get(playerId)?.last_activity;
    if (!value) return 0;
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
  };
  const sortedRows = [...rows].sort((a, b) => {
    if (sortKey === 'xp') {
      return (rollups.get(b.id)?.xp_from_runs ?? -1) - (rollups.get(a.id)?.xp_from_runs ?? -1);
    }
    if (sortKey === 'last_activity') return lastActivityTs(b.id) - lastActivityTs(a.id);
    return a.display_name.localeCompare(b.display_name);
  });

  return (
    <div className="stack">
      <PageHeader
        kicker="Game roster"
        title="Players"
        subtitle="Every Player in your learning world, with their activity at a glance."
      />

      <NeoCard>
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <span className="search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by player name"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              aria-label="Search players by name"
            />
          </span>
          <span>
            <select
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              aria-label="Filter Players by Game"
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
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as PlayerSortKey)}
              aria-label="Sort Players"
            >
              <option value="name">Name</option>
              <option value="last_activity">Last activity</option>
              <option value="xp">XP</option>
            </select>
          </span>
          <span className="muted" style={{ fontSize: 13 }}>
            {total} player{total === 1 ? '' : 's'}
            {filterName ? ` in ${filterName}` : ''}
            {trimmed ? ` matching "${trimmed}"` : ''}
          </span>
        </div>

        {loading && rows.length === 0 ? <LoadingState label="Loading roster..." rows={4} /> : null}

        {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

        {!loading && !error ? (
          <>
            {rollupsError ? (
              <p className="faint" style={{ fontSize: 12.5 }} role="note">
                XP, lessons-done and last-activity could not be loaded: {rollupsError}
              </p>
            ) : null}

            {rows.length === 0 ? (
              <EmptyState
                icon={Users}
                mascot={trimmed || gameFilter ? undefined : '/companions/moss.png'}
                title={
                  trimmed || gameFilter
                    ? 'No Players match your filters.'
                    : 'No Players have joined yet.'
                }
                note={
                  trimmed || gameFilter
                    ? 'Try a different name or Game; matching is case-insensitive.'
                    : 'Player accounts are created in the mobile app. Share a join code from one of your Games to bring Players in.'
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table-cards">
                    <thead>
                      <tr>
                        <th scope="col">Player</th>
                        <th scope="col">Joined</th>
                        <th scope="col">Lesson runs</th>
                        <th scope="col">Exam attempts</th>
                        <th scope="col">Lessons done</th>
                        <th scope="col">XP (synced runs)</th>
                        <th scope="col">Last activity</th>
                        <th scope="col" aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRows.map((row) => {
                        const rollup = rollups.get(row.id);
                        return (
                          <tr key={row.id}>
                            <td data-label="Player">
                              <span className="cell-name">
                                <AvatarTile name={row.display_name} />
                                <span className="cell-name-text">{row.display_name}</span>
                              </span>
                            </td>
                            <td data-label="Joined">{formatDate(row.created_at)}</td>
                            <td data-label="Lesson runs">{row.lesson_runs}</td>
                            <td data-label="Exam attempts">{row.exam_runs}</td>
                            <td data-label="Lessons done">
                              {rollup ? rollup.lessons_completed : '--'}
                            </td>
                            <td data-label="XP (synced runs)">
                              {rollup ? rollup.xp_from_runs : '--'}
                            </td>
                            <td data-label="Last activity">
                              {rollup?.last_activity ? formatDate(rollup.last_activity) : '--'}
                            </td>
                            <td data-label="" className="no-label cell-actions">
                              <Link className="btn btn-secondary btn-sm" to={`/players/${row.id}`}>
                                View
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="faint" style={{ fontSize: 12 }}>
                  Sorting applies to the Players on this page only. "--" marks Players with no
                  synced submitted runs yet (or who are not active in one of your Games).
                </p>

                <div className="pagination">
                  <span className="muted" style={{ fontSize: 13 }}>
                    Showing {from}-{to} of {total} - page {page + 1} of {totalPages}
                  </span>
                  <div className="meta-row">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0 || loading}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPage((p) => (p + 1 < totalPages ? p + 1 : p))}
                      disabled={page + 1 >= totalPages || loading}
                    >
                      Next
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        ) : null}
      </NeoCard>
    </div>
  );
}
