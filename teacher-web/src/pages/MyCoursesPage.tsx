import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookCopy,
  BookOpen,
  Dumbbell,
  Download,
  FileJson,
  Gamepad2,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';

import {
  attachCustomCourse,
  deleteCustomCourse,
  describeError,
  getCustomCourse,
  listGameCustomCourses,
  listGames,
  listOwnCustomCourses,
} from '../lib/api';
import type { CustomCourseRow, GameCustomCourseRow } from '../lib/api';
import CustomCourseBuilder from '../components/CustomCourseBuilder';
import { ConfirmDialog, Modal } from '../components/Modal';
import { Chip, EmptyState, ErrorState, LoadingState, NeoCard, PageHeader } from '../components/ui';
import { DIFFICULTY_LABELS } from '../lib/customCourseSchema';
import { formatDate } from '../theme';
import type { Game } from '../types';

/** Row shape of listOwnCustomCourses (description merged from attach embeds). */
type OwnCourseRow = {
  id: string;
  title: string;
  description?: string;
  lesson_count: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  updated_at: string;
};

const PAGE_SIZE = 24;
/** Attach-state lookups run in parallel for at most this many Games. */
const ATTACH_GAME_CAP = 20;

/**
 * "My custom courses" management page: every course this Game Master owns,
 * whether or not it is attached to a Game (fixes the orphaned-course gap -
 * the builder used to be reachable only through a Game's Courses tab).
 * Edit reuses the shared CustomCourseBuilder; attach/export/delete mirror the
 * GameDetailPage CoursesTab flows.
 */
export default function MyCoursesPage() {
  const [courses, setCourses] = useState<OwnCourseRow[]>([]);
  const [games, setGames] = useState<Game[]>([]);
  /** gameId -> attached custom course ids (known for the first ATTACH_GAME_CAP games). */
  const [attachIdsByGame, setAttachIdsByGame] = useState<Record<string, string[]>>({});
  /** courseId -> description harvested from game_custom_courses embeds. */
  const [descriptionById, setDescriptionById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [queryInput, setQueryInput] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [editId, setEditId] = useState<string | null>(null);
  const [attachTarget, setAttachTarget] = useState<OwnCourseRow | null>(null);
  const [attachGameId, setAttachGameId] = useState('');
  const [busyAttach, setBusyAttach] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OwnCourseRow | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const [ownRows, gameRows] = await Promise.all([listOwnCustomCourses(), listGames()]);
        if (cancelled) return;
        const cappedGames = gameRows.slice(0, ATTACH_GAME_CAP);
        // Parallel attach lookups; one failing Game must not kill the page.
        const attachLists = await Promise.all(
          cappedGames.map((game) =>
            listGameCustomCourses(game.id).catch(() => [] as GameCustomCourseRow[]),
          ),
        );
        if (cancelled) return;
        const attachMap: Record<string, string[]> = {};
        const descMap: Record<string, string> = {};
        cappedGames.forEach((game, index) => {
          const rows = attachLists[index] ?? [];
          attachMap[game.id] = rows.map((row) => row.custom_course_id);
          rows.forEach((row) => {
            if (row.custom_course?.description) {
              descMap[row.custom_course_id] = row.custom_course.description;
            }
          });
        });
        setGames(gameRows);
        setAttachIdsByGame(attachMap);
        setDescriptionById(descMap);
        setCourses(ownRows);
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

  const query = queryInput.trim().toLowerCase();

  function descriptionFor(course: OwnCourseRow): string {
    return course.description ?? descriptionById[course.id] ?? '';
  }

  const filtered = courses.filter((course) => {
    if (!query) return true;
    return `${course.title} ${descriptionFor(course)}`.toLowerCase().includes(query);
  });
  const visible = filtered.slice(0, visibleCount);

  /** gameId -> course ids is easier consumed the other way round for chips. */
  const gameNamesByCourse = useMemo(() => {
    const map = new Map<string, string[]>();
    games.slice(0, ATTACH_GAME_CAP).forEach((game) => {
      for (const courseId of attachIdsByGame[game.id] ?? []) {
        const names = map.get(courseId) ?? [];
        names.push(game.name);
        map.set(courseId, names);
      }
    });
    return map;
  }, [games, attachIdsByGame]);

  const attachCandidates = attachTarget
    ? games
        .slice(0, ATTACH_GAME_CAP)
        .filter((game) => !(attachIdsByGame[game.id] ?? []).includes(attachTarget.id))
    : [];

  /** Export one custom course's JSON (same pattern as GameDetailPage CoursesTab). */
  async function exportCourse(course: OwnCourseRow) {
    setActionError(null);
    setExportingId(course.id);
    try {
      const row: CustomCourseRow = await getCustomCourse(course.id);
      const blob = new Blob([JSON.stringify(row.content, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const safeName =
        row.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'custom-course';
      anchor.href = url;
      anchor.download = `${safeName}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setExportingId(null);
    }
  }

  async function attachToGame() {
    if (!attachTarget || !attachGameId) return;
    setBusyAttach(true);
    setActionError(null);
    try {
      await attachCustomCourse(attachGameId, attachTarget.id);
      setAttachTarget(null);
      setAttachGameId('');
      setReloadTick((t) => t + 1);
    } catch (err) {
      setActionError(describeError(err));
    } finally {
      setBusyAttach(false);
    }
  }

  async function deleteCourse() {
    if (!deleteTarget) return;
    setBusyDelete(true);
    setActionError(null);
    try {
      await deleteCustomCourse(deleteTarget.id);
      setDeleteTarget(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setDeleteTarget(null);
      const coded = err as Error & { code?: string };
      if (coded.code === 'course_has_player_progress') {
        setActionError(
          'Players already have progress in this course, so deleting it is blocked. Remove it from this Game instead - that keeps the learning content.',
        );
      } else {
        setActionError(describeError(err));
      }
    } finally {
      setBusyDelete(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        kicker="Your learning content"
        title="My custom courses"
        subtitle="Every course you created with the builder - attached to a Game or not."
        right={
          <Link className="btn btn-secondary btn-sm" to="/courses">
            <BookOpen size={14} aria-hidden="true" />
            Browse catalog courses
          </Link>
        }
      />

      {actionError ? <ErrorState message={actionError} /> : null}

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading your custom courses..." rows={3} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          {courses.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={BookCopy}
                title="Courses you create are listed here."
                note="Create one from a game's Courses tab or attach one below."
              />
            </NeoCard>
          ) : (
            <>
              <NeoCard>
                <div className="filters-row">
                  <span className="search-wrap">
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      placeholder="Search by title or description"
                      value={queryInput}
                      onChange={(e) => {
                        setQueryInput(e.target.value);
                        setVisibleCount(PAGE_SIZE);
                      }}
                      aria-label="Search custom courses by title or description"
                    />
                  </span>
                  <Chip
                    label={`${filtered.length} of ${courses.length} course${courses.length === 1 ? '' : 's'}`}
                    bg="surface"
                  />
                </div>
              </NeoCard>

              {filtered.length === 0 ? (
                <NeoCard>
                  <EmptyState
                    icon={Search}
                    title="No custom courses match your search."
                    note="Try a different search term."
                    centered
                  />
                </NeoCard>
              ) : (
                <div className="custom-course-list">
                  {visible.map((course) => {
                    const attachedNames = gameNamesByCourse.get(course.id) ?? [];
                    return (
                      <div key={course.id} className="neo-card custom-course-item">
                        <div className="custom-course-head">
                          <span className="course-icon" style={{ width: 38, height: 38, borderRadius: 12 }}>
                            <FileJson size={17} aria-hidden="true" />
                          </span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>
                              {course.title || 'Untitled course'}
                            </strong>
                            <p
                              className="course-desc"
                              style={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {descriptionFor(course) || 'No description yet.'}
                            </p>
                          </div>
                        </div>
                        <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                          <Chip label="Custom" icon={FileJson} bg="lavender" />
                          <Chip
                            label={DIFFICULTY_LABELS[course.difficulty] ?? course.difficulty}
                            icon={Dumbbell}
                            bg="surface"
                          />
                          <Chip
                            label={`${course.lesson_count} lesson${course.lesson_count === 1 ? '' : 's'}`}
                            icon={BookOpen}
                            bg="surface"
                          />
                          <Chip label={`Updated ${formatDate(course.updated_at)}`} bg="surface" />
                          {attachedNames.map((name) => (
                            <Chip key={name} label={name} icon={Gamepad2} bg="surface" />
                          ))}
                        </div>
                        <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              setActionError(null);
                              setEditId(course.id);
                            }}
                            aria-label={`Edit ${course.title || 'custom course'}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => exportCourse(course)}
                            disabled={exportingId !== null}
                            aria-label={`Export ${course.title || 'custom course'} as JSON`}
                          >
                            <Download size={14} aria-hidden="true" />
                            {exportingId === course.id ? 'Exporting...' : 'Export JSON'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setActionError(null);
                              setAttachGameId('');
                              setAttachTarget(course);
                            }}
                            aria-label={`Attach ${course.title || 'custom course'} to a game`}
                          >
                            <Link2 size={14} aria-hidden="true" />
                            Attach to game
                          </button>
                          {/* Delete sits in its own separated zone (danger styling kept). */}
                          <span className="row-danger-zone">
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                setActionError(null);
                                setDeleteTarget(course);
                              }}
                              disabled={busyDelete}
                              aria-label={`Delete ${course.title || 'custom course'} permanently`}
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

              {filtered.length > visibleCount ? (
                <div className="meta-row" style={{ justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                  >
                    <Plus size={14} aria-hidden="true" />
                    Load more ({visibleCount} of {filtered.length} shown)
                  </button>
                </div>
              ) : null}
            </>
          )}
        </>
      ) : null}

      {editId ? (
        <CustomCourseBuilder
          courseId={editId}
          onClose={() => setEditId(null)}
          onSaved={() => {
            setEditId(null);
            setReloadTick((t) => t + 1);
          }}
        />
      ) : null}

      {attachTarget ? (
        <Modal
          labelledBy="attach-custom-course-title"
          title={`Attach "${attachTarget.title || 'custom course'}"`}
          onClose={() => setAttachTarget(null)}
        >
          <p className="muted" style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5 }}>
            Pick which Game should offer this course to its Players. Games that already include it are
            skipped.
          </p>
          {games.length === 0 ? (
            <EmptyState
              icon={Gamepad2}
              title="No games yet."
              note="Create a Game first, then attach this course from here or from the game's Courses tab."
            />
          ) : attachCandidates.length === 0 ? (
            <EmptyState
              icon={Link2}
              title="Already attached everywhere."
              note={`This course is attached to every Game checked here (up to ${ATTACH_GAME_CAP}).`}
            />
          ) : (
            <div className="filters-row" style={{ marginTop: 10 }}>
              <span>
                <select
                  value={attachGameId}
                  onChange={(e) => setAttachGameId(e.target.value)}
                  aria-label="Game to attach to"
                >
                  <option value="">Choose a game</option>
                  {attachCandidates.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}
                    </option>
                  ))}
                </select>
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={attachToGame}
                disabled={!attachGameId || busyAttach}
              >
                <Link2 size={14} aria-hidden="true" />
                {busyAttach ? 'Attaching...' : 'Attach course'}
              </button>
            </div>
          )}
        </Modal>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete this custom course permanently?"
          message="The JSON content will be permanently removed. This is refused while Players still have progress in the course - remove it from the Game instead."
          confirmLabel="Delete permanently"
          danger
          busy={busyDelete}
          onConfirm={deleteCourse}
          onCancel={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
