import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, Plus, Search, Users } from 'lucide-react';

import {
  cached,
  describeError,
  fetchActiveMembersByGame,
  listGameSummaries,
} from '../lib/api';
import { Chip, EmptyState, ErrorState, NeoCard, PageHeader } from '../components/ui';
import type { GameStatus } from '../types';
import type { GameSummary } from '../lib/api';

/**
 * Class status wording for the Home and Classes pages. 'active' classes are
 * simply open, so no badge is rendered for them; the other states explain
 * themselves.
 */
export const CLASS_STATUS_LABELS: Record<GameStatus, string> = {
  active: 'Open',
  paused: 'Joining closed',
  draft: 'Draft',
  archived: 'Archived',
};

export type LearnersByClass = {
  /** Distinct learners with an active class membership (any class). */
  total: number;
  /** Active learner count per class id. */
  byGame: Map<string, number>;
};

/**
 * One bulk members query shared by the Home and Classes pages: it produces
 * both the per-class learner counts and the distinct total (the same number
 * countDistinctActivePlayers computes).
 */
export async function loadLearnersByClass(): Promise<LearnersByClass> {
  const summaries = await cached('summaries', listGameSummaries);
  const map = await fetchActiveMembersByGame(summaries.map((game) => game.id));
  const seen = new Set<string>();
  for (const list of map.values()) {
    for (const learnerId of list) seen.add(learnerId);
  }
  const byGame = new Map<string, number>();
  for (const [gameId, list] of map) byGame.set(gameId, list.length);
  return { total: seen.size, byGame };
}

/** Compact class card used on Home and on the Classes page. */
export function ClassCard({ cls, learners }: { cls: GameSummary; learners: number }) {
  return (
    <article className="neo-card class-card">
      <div className="class-card-head">
        <span className="class-card-icon" aria-hidden="true">
          <Gamepad2 size={18} />
        </span>
        <h3 className="class-card-name">{cls.name}</h3>
        {cls.status !== 'active' ? (
          <Chip className={`status-${cls.status}`} bg="surface" label={CLASS_STATUS_LABELS[cls.status]} />
        ) : null}
      </div>
      <div className="meta-row" style={{ justifyContent: 'space-between' }}>
        <span className="class-card-meta">
          <Users size={13} aria-hidden="true" />
          {learners} learner{learners === 1 ? '' : 's'}
        </span>
        <Link className="btn btn-secondary btn-sm" to={`/games/${cls.id}`}>
          Open
        </Link>
      </div>
    </article>
  );
}

/**
 * Classes: every class this instructor owns (RLS scoping), rendered as a
 * compact card grid. The list loads through the session cache so revisits
 * are instant; the search box only appears once there are enough classes
 * for filtering to matter.
 */
export default function GamesPage() {
  const [summaries, setSummaries] = useState<GameSummary[]>([]);
  const [learnersByClass, setLearnersByClass] = useState<Map<string, number>>(new Map());
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Debounce the search box (client-side filter; the owned list is small).
  useEffect(() => {
    const timer = setTimeout(() => setQuery(queryInput.trim().toLowerCase()), 250);
    return () => clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const rows = await cached('summaries', listGameSummaries);
        const learners = await cached('learners-by-class', loadLearnersByClass);
        if (cancelled) return;
        setSummaries(rows);
        setLearnersByClass(learners.byGame);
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
  }, [reloadTick]);

  const filtered = useMemo(
    () =>
      query
        ? summaries.filter((cls) => cls.name.toLowerCase().includes(query))
        : summaries,
    [summaries, query],
  );

  return (
    <div className="stack">
      <PageHeader
        title="Classes"
        right={
          <Link to="/games/new" className="btn btn-primary">
            <Plus size={16} aria-hidden="true" />
            New class
          </Link>
        }
      />

      {loading ? (
        <div className="class-grid" aria-hidden="true">
          <div className="skeleton-tile" />
          <div className="skeleton-tile" />
          <div className="skeleton-tile" />
        </div>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error && summaries.length === 0 ? (
        <NeoCard>
          <EmptyState
            icon={Gamepad2}
            title="No classes yet."
            note="Create a class, add courses to it, then share the join code with your learners."
          />
          <div className="meta-row" style={{ marginTop: 12 }}>
            <Link to="/games/new" className="btn btn-primary btn-sm">
              <Plus size={14} aria-hidden="true" />
              New class
            </Link>
          </div>
        </NeoCard>
      ) : null}

      {!loading && !error && summaries.length > 0 ? (
        <>
          {summaries.length > 8 ? (
            <NeoCard>
              <div className="filters-row">
                <span className="search-wrap">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Search classes by name"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    aria-label="Search classes by name"
                  />
                </span>
              </div>
            </NeoCard>
          ) : null}

          {filtered.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={Search}
                title="No classes match your search."
                note="Try a different name."
              />
            </NeoCard>
          ) : (
            <div className="class-grid">
              {filtered.map((cls) => (
                <ClassCard key={cls.id} cls={cls} learners={learnersByClass.get(cls.id) ?? 0} />
              ))}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
