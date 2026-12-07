import { useEffect, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import {
  BookCopy,
  BookOpen,
  Dumbbell,
  Download,
  FileJson,
  Map as MapIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  attachCourse,
  attachCustomCourse,
  cached,
  deleteCustomCourse,
  describeError,
  getCustomCourse,
  listCourses,
  listGames,
  listOwnCustomCourses,
  type CustomCourseRow,
} from '../lib/api';
const CustomCourseBuilder = lazy(() => import('../components/CustomCourseBuilder'));
import { ConfirmDialog, Modal } from '../components/Modal';
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
} from '../components/ui';
import { CourseGroupHeader, groupCoursesByLanguage, iconForLanguage } from '../components/CoursePicker';
import { DIFFICULTY_LABELS } from '../lib/customCourseSchema';
import { ACCENT_CLASS, courseAccent, formatDate } from '../theme';
import type { Course, Game } from '../types';

/** Row shape of listOwnCustomCourses. */
type OwnCourseRow = {
  id: string;
  title: string;
  description?: string;
  lesson_count: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  updated_at: string;
};

type CoursesTab = 'library' | 'yours';

/** Which course the "Add to class" modal is working on. */
type AddTarget = { kind: 'catalog' | 'custom'; courseId: string; title: string };

/**
 * The single courses page: a "Library" tab with the ready-made catalog
 * (grouped by language, available courses only) and a "Your courses" tab
 * with the courses this instructor created with the builder. Adding a course
 * to a class is one shared flow (choose a class in a small modal; duplicate
 * additions surface the backend error honestly). Create/edit reuse the
 * shared CustomCourseBuilder; export and delete have exactly one
 * implementation, here.
 */
export default function CoursesPage() {
  const [tab, setTab] = useState<CoursesTab>('library');

  // Library (catalog) state.
  const [catalog, setCatalog] = useState<Course[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // "Your courses" state.
  const [own, setOwn] = useState<OwnCourseRow[]>([]);
  const [ownLoading, setOwnLoading] = useState(true);
  const [ownError, setOwnError] = useState<string | null>(null);
  const [queryInput, setQueryInput] = useState('');

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [reloadTick, setReloadTick] = useState(0);

  // Add-to-class modal state (shared by both tabs).
  const [addTarget, setAddTarget] = useState<AddTarget | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesLoaded, setGamesLoaded] = useState(false);
  const [addGameId, setAddGameId] = useState('');
  const [busyAdd, setBusyAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Builder + danger-zone state.
  const [builder, setBuilder] = useState<{ courseId?: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OwnCourseRow | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);

  const [exportingId, setExportingId] = useState<string | null>(null);

  // Catalog loads once per session through the shared cache helper; only
  // available courses are listed (unavailable ones are skipped entirely).
  useEffect(() => {
    if (tab !== 'library') return;
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);
    cached('catalog', () => listCourses())
      .then((rows) => {
        if (!cancelled) setCatalog(rows.filter((course) => course.is_available));
      })
      .catch((err) => {
        if (!cancelled) setCatalogError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, reloadTick]);

  // Owned custom courses, also through the shared cache.
  useEffect(() => {
    if (tab !== 'yours') return;
    let cancelled = false;
    setOwnLoading(true);
    setOwnError(null);
    cached('own-custom-courses', () => listOwnCustomCourses())
      .then((rows) => {
        if (!cancelled) setOwn(rows as OwnCourseRow[]);
      })
      .catch((err) => {
        if (!cancelled) setOwnError(describeError(err));
      })
      .finally(() => {
        if (!cancelled) setOwnLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, reloadTick]);

  /** Classes load lazily the first time the modal opens (cached helper). */
  function openAddToClass(target: AddTarget) {
    setAddTarget(target);
    setAddGameId('');
    setAddError(null);
    if (!gamesLoaded) {
      setGamesLoading(true);
      cached('games', () => listGames())
        .then((rows) => {
          setGames(rows);
          setGamesLoaded(true);
        })
        .catch((err) => {
          setAddError(describeError(err));
        })
        .finally(() => {
          setGamesLoading(false);
        });
    }
  }

  async function confirmAdd() {
    if (!addTarget || !addGameId) return;
    setBusyAdd(true);
    setAddError(null);
    try {
      if (addTarget.kind === 'catalog') {
        await attachCourse(addGameId, addTarget.courseId);
      } else {
        await attachCustomCourse(addGameId, addTarget.courseId);
      }
      setAddTarget(null);
    } catch (err) {
      // Duplicate additions surface the real error here; adding to any class
      // is always offered, so the backend stays the source of truth.
      setAddError(describeError(err));
    } finally {
      setBusyAdd(false);
    }
  }

  /** Export one custom course's content as a downloadable file. */
  async function exportCourse(course: OwnCourseRow) {
    setExportingId(course.id);
    try {
      const row: CustomCourseRow = await getCustomCourse(course.id);
      const blob = new Blob([JSON.stringify(row.content, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      const safeName =
        row.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'course';
      anchor.href = url;
      anchor.download = `${safeName}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (err) {
      setOwnError(describeError(err));
    } finally {
      setExportingId(null);
    }
  }

  async function deleteCourse() {
    if (!deleteTarget) return;
    setBusyDelete(true);
    try {
      await deleteCustomCourse(deleteTarget.id);
      setDeleteTarget(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setDeleteTarget(null);
      const coded = err as Error & { code?: string };
      if (coded.code === 'course_has_player_progress') {
        setOwnError(
          'Learners already have progress in this course, so deleting it is blocked. Remove it from the class instead - that keeps the learning content.',
        );
      } else {
        setOwnError(describeError(err));
      }
    } finally {
      setBusyDelete(false);
    }
  }

  function toggleGroup(groupKey: string) {
    setCollapsedGroups((current) => ({ ...current, [groupKey]: !current[groupKey] }));
  }

  // ---- rendering helpers ---------------------------------------------------

  function renderCatalogCard(course: Course) {
    const Icon = iconForLanguage(course.language);
    const accent = courseAccent(course.id);
    return (
      <article key={course.id} className={`neo-card course-card ${ACCENT_CLASS[accent]}`}>
        <div className="course-top">
          <span className="course-icon">
            <Icon size={26} aria-hidden="true" />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className="course-title">{course.title}</h2>
            <p className="course-desc">{course.description}</p>
          </div>
        </div>
        <div className="meta-row">
          <span className="lang-badge" style={{ background: 'var(--surface)' }}>
            {course.language}
          </span>
          <Chip label={course.difficulty} icon={Dumbbell} bg="surface" />
          <Chip
            label={`${course.lesson_count} lesson${course.lesson_count === 1 ? '' : 's'}`}
            icon={BookOpen}
            bg="surface"
          />
        </div>
        <div className="meta-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              openAddToClass({ kind: 'catalog', courseId: course.id, title: course.title })
            }
            aria-label={`Add ${course.title} to a class`}
          >
            <Plus size={14} aria-hidden="true" />
            Add to class
          </button>
        </div>
      </article>
    );
  }

  const ownQuery = queryInput.trim().toLowerCase();
  const showOwnSearch = own.length > 8;
  const visibleOwn =
    showOwnSearch && ownQuery
      ? own.filter((course) =>
          `${course.title} ${course.description ?? ''}`.toLowerCase().includes(ownQuery),
        )
      : own;

  return (
    <div className="stack">
      <PageHeader
        kicker="Learning content"
        title="Courses"
        subtitle="Browse the course library and manage the courses you created."
        right={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setBuilder({})}
            aria-label="Create a course"
          >
            <Plus size={16} aria-hidden="true" />
            Create course
          </button>
        }
      />

      <div className="course-tabs" role="group" aria-label="Course views">
        <button
          type="button"
          className={tab === 'library' ? 'active' : ''}
          aria-pressed={tab === 'library'}
          onClick={() => setTab('library')}
        >
          Library
        </button>
        <button
          type="button"
          className={tab === 'yours' ? 'active' : ''}
          aria-pressed={tab === 'yours'}
          onClick={() => setTab('yours')}
        >
          Your courses
        </button>
      </div>

      {tab === 'library' ? (
        <>
          {catalogLoading ? (
            <NeoCard>
              <LoadingState label="Loading courses..." rows={3} />
            </NeoCard>
          ) : null}

          {!catalogLoading && catalogError ? (
            <ErrorState message={catalogError} onRetry={() => setReloadTick((t) => t + 1)} />
          ) : null}

          {!catalogLoading && !catalogError ? (
            catalog.length === 0 ? (
              <NeoCard>
                <EmptyState
                  icon={MapIcon}
                  title="No courses are available yet."
                  note="Courses appear here as soon as they are ready for learners."
                />
              </NeoCard>
            ) : (
              <div className="course-group-list">
                {groupCoursesByLanguage(catalog).map((group) => {
                  const panelId = `library-group-${group.key.replace(/\s+/g, '-')}`;
                  const isCollapsed = collapsedGroups[group.key] ?? false;
                  return (
                    <section key={group.key} className="course-group">
                      <CourseGroupHeader
                        label={group.label}
                        count={group.items.length}
                        collapsed={isCollapsed}
                        onToggle={() => toggleGroup(group.key)}
                        controlsId={panelId}
                      />
                      {isCollapsed ? null : (
                        <div id={panelId} className="course-group-body">
                          <div className="course-grid">
                            {group.items.map((course) => renderCatalogCard(course))}
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )
          ) : null}
        </>
      ) : (
        <>
          {ownError ? <ErrorState message={ownError} /> : null}

          {ownLoading ? (
            <NeoCard>
              <LoadingState label="Loading your courses..." rows={3} />
            </NeoCard>
          ) : null}

          {!ownLoading && !ownError ? (
            own.length === 0 ? (
              <NeoCard>
                <EmptyState
                  icon={BookCopy}
                  title="Courses you create are listed here."
                  note="Use Create course to build your first course, then add it to a class from here or from the Library tab."
                />
              </NeoCard>
            ) : (
              <>
                {showOwnSearch ? (
                  <NeoCard>
                    <div className="filters-row">
                      <span className="search-wrap">
                        <Search size={15} aria-hidden="true" />
                        <input
                          type="search"
                          placeholder="Search your courses"
                          value={queryInput}
                          onChange={(e) => setQueryInput(e.target.value)}
                          aria-label="Search your courses by title or description"
                        />
                      </span>
                      <Chip
                        label={`${visibleOwn.length} of ${own.length} course${own.length === 1 ? '' : 's'}`}
                        bg="surface"
                      />
                    </div>
                  </NeoCard>
                ) : null}

                {visibleOwn.length === 0 ? (
                  <NeoCard>
                    <EmptyState
                      icon={Search}
                      title="No courses match your search."
                      note="Try a different search term."
                      centered
                    />
                  </NeoCard>
                ) : (
                  <div className="custom-course-list">
                    {visibleOwn.map((course) => (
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
                              {course.description || 'No description yet.'}
                            </p>
                          </div>
                        </div>
                        <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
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
                        </div>
                        <div className="meta-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setBuilder({ courseId: course.id })}
                            aria-label={`Edit ${course.title || 'your course'}`}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => exportCourse(course)}
                            disabled={exportingId !== null}
                            aria-label={`Export ${course.title || 'your course'}`}
                          >
                            <Download size={14} aria-hidden="true" />
                            {exportingId === course.id ? 'Exporting...' : 'Export'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              openAddToClass({
                                kind: 'custom',
                                courseId: course.id,
                                title: course.title || 'your course',
                              })
                            }
                            aria-label={`Add ${course.title || 'your course'} to a class`}
                          >
                            <Plus size={14} aria-hidden="true" />
                            Add to class
                          </button>
                          <span className="row-danger-zone">
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setDeleteTarget(course)}
                              disabled={busyDelete}
                              aria-label={`Delete ${course.title || 'your course'} permanently`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              Delete
                            </button>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )
          ) : null}
        </>
      )}

      {builder ? (
        <Suspense fallback={null}>
          <CustomCourseBuilder
            courseId={builder.courseId}
            onClose={() => setBuilder(null)}
            onSaved={() => {
              setBuilder(null);
              setReloadTick((t) => t + 1);
            }}
          />
        </Suspense>
      ) : null}

      {addTarget ? (
        <Modal
          labelledBy="add-to-class-title"
          title={`Add "${addTarget.title || 'this course'}" to a class`}
          onClose={() => setAddTarget(null)}
          small
        >
          <div className="add-to-class-modal">
            {addError ? <ErrorState message={addError} /> : null}
            {gamesLoading ? <LoadingState label="Loading classes..." rows={1} /> : null}
            {!gamesLoading && games.length === 0 ? (
              <>
                <p className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>
                  Create a class first.
                </p>
                <div style={{ marginTop: 6 }}>
                  <Link className="btn btn-secondary btn-sm" to="/games/new">
                    <Plus size={14} aria-hidden="true" />
                    Create a class
                  </Link>
                </div>
              </>
            ) : null}
            {!gamesLoading && games.length > 0 ? (
              <>
                <p className="muted" style={{ marginTop: 4, fontSize: 13.5, lineHeight: 1.5 }}>
                  Choose which class should offer this course to its learners.
                </p>
                <div className="filters-row" style={{ marginTop: 6 }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <select
                      value={addGameId}
                      onChange={(e) => setAddGameId(e.target.value)}
                      aria-label="Class to add the course to"
                    >
                      <option value="">Choose a class</option>
                      {games.map((game) => (
                        <option key={game.id} value={game.id}>
                          {game.name}
                        </option>
                      ))}
                    </select>
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={confirmAdd}
                    disabled={!addGameId || busyAdd}
                  >
                    <Plus size={14} aria-hidden="true" />
                    {busyAdd ? 'Adding...' : 'Add to class'}
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete this course permanently?"
          message="The course content will be permanently removed. Deleting is blocked while learners still have progress in the course - remove it from the class instead."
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
