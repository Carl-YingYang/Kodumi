import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Search, Users } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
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

const PAGE_SIZE = 10;

/**
 * Game roster / player management interface. Search runs server-side
 * (PostgREST ilike under RLS) with debounce; attempt volumes are counted for
 * the current page only, so the roster stays fast as it grows.
 */
export default function StudentsPage() {
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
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

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const trimmed = query.trim();
    const pattern = trimmed ? `%${trimmed}%` : null;

    try {
      setLoading(true);
      setError(null);

      let countQuery = supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student');
      let pageQuery = supabase
        .from('profiles')
        .select('*')
        .eq('role', 'student')
        .order('display_name', { ascending: true });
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

      // Per-student attempt volumes for exactly this page's students.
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
  }, [page, query]);

  useEffect(() => {
    let cancelled = false;
    void load().then(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [load, reloadTick]);

  const trimmed = query.trim();
  const from = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="stack">
      <PageHeader
        kicker="Game roster"
        title="Students"
        subtitle="Every player in your learning world, with their activity at a glance."
      />

      <NeoCard>
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <span className="search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by student name"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              aria-label="Search students by name"
            />
          </span>
          <span className="muted" style={{ fontSize: 13 }}>
            {total} student{total === 1 ? '' : 's'}
            {trimmed ? ` matching "${trimmed}"` : ''}
          </span>
        </div>

        {loading && rows.length === 0 ? <LoadingState label="Loading roster..." rows={4} /> : null}

        {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

        {!loading && !error ? (
          <>
            {rows.length === 0 ? (
              <EmptyState
                icon={Users}
                mascot={trimmed ? undefined : '/companions/moss.png'}
                title={trimmed ? `No students match "${trimmed}".` : 'No students have joined yet.'}
                note={
                  trimmed
                    ? 'Try a different name; matching is case-insensitive.'
                    : 'Accounts created in the Student App appear here automatically. Make sure the app has the Supabase environment configured.'
                }
              />
            ) : (
              <>
                <div className="table-wrap">
                  <table className="table-cards">
                    <thead>
                      <tr>
                        <th scope="col">Student</th>
                        <th scope="col">Joined</th>
                        <th scope="col">Lesson runs</th>
                        <th scope="col">Exam attempts</th>
                        <th scope="col" aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.id}>
                          <td data-label="Student">
                            <span className="cell-name">
                              <AvatarTile name={row.display_name} />
                              <span className="cell-name-text">{row.display_name}</span>
                            </span>
                          </td>
                          <td data-label="Joined">{formatDate(row.created_at)}</td>
                          <td data-label="Lesson runs">{row.lesson_runs}</td>
                          <td data-label="Exam attempts">{row.exam_runs}</td>
                          <td data-label="" className="no-label cell-actions">
                            <Link className="btn btn-secondary btn-sm" to={`/students/${row.id}`}>
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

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
