import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookCopy,
  BookOpen,
  Check,
  Clock,
  Dumbbell,
  Filter,
  Layers,
  List,
  Lock,
  Map as MapIcon,
  Search,
} from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadingState,
  NeoCard,
  PageHeader,
  SectionTitle,
} from '../components/ui';
import {
  CourseGroupHeader,
  groupCoursesByLanguage,
  iconForLanguage,
} from '../components/CoursePicker';
import { ACCENT_CLASS, courseAccent, type AccentName } from '../theme';
import type { Course } from '../types';

function accentLabel(accent: AccentName): string {
  switch (accent) {
    case 'lavender':
      return 'Lavender world';
    case 'mint':
      return 'Mint world';
    case 'yellow':
      return 'Sun world';
    case 'coral':
      return 'Coral world';
    default:
      return 'Blue world';
  }
}

type AvailabilityFilter = 'all' | 'available' | 'planned';
type CatalogView = 'groups' | 'flat';

/**
 * Course catalog overview using the same card language as the mobile app
 * course library: accent surfaces from data/courses/catalog.json, difficulty
 * and language chips, lesson counts and availability badges.
 * Display only - no course management actions exist in the product yet.
 */
export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Client-side filters (the catalog is small and read-only).
  const [queryInput, setQueryInput] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>('all');

  // Catalog layout: collapsible language groups (default, expanded) or flat list.
  const [viewMode, setViewMode] = useState<CatalogView>('groups');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabase();

    async function load() {
      try {
        setLoading(true);
        setError(null);
        const { data, error: coursesError } = await supabase
          .from('courses')
          .select('*')
          .order('title');
        if (coursesError) throw coursesError;
        if (!cancelled) setCourses((data as Course[]) ?? []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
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
  const languages = Array.from(new Set(courses.map((course) => course.language))).sort();
  const difficulties = Array.from(new Set(courses.map((course) => course.difficulty))).sort();

  const filtered = courses.filter((course) => {
    if (languageFilter && course.language !== languageFilter) return false;
    if (difficultyFilter && course.difficulty !== difficultyFilter) return false;
    if (availabilityFilter === 'available' && !course.is_available) return false;
    if (availabilityFilter === 'planned' && course.is_available) return false;
    if (query) {
      const haystack = `${course.title} ${course.description}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const available = filtered.filter((course) => course.is_available);
  const planned = filtered.filter((course) => !course.is_available);
  const filtersActive =
    query !== '' ||
    languageFilter !== '' ||
    difficultyFilter !== '' ||
    availabilityFilter !== 'all';

  /** Language groups of the filtered catalog (real metadata; "Other" sorts last). */
  const languageGroups = groupCoursesByLanguage(filtered);

  function clearFilters() {
    setQueryInput('');
    setLanguageFilter('');
    setDifficultyFilter('');
    setAvailabilityFilter('all');
  }

  function toggleGroup(groupKey: string) {
    setCollapsedGroups((current) => ({ ...current, [groupKey]: !current[groupKey] }));
  }

  function renderCourseCard(course: Course, isAvailableCourse: boolean) {
    const Icon = iconForLanguage(course.language);
    const accent = courseAccent(course.id);
    return (
      <article key={course.id} className={`neo-card course-card ${ACCENT_CLASS[accent]}`}>
        <div className="course-top">
          <span className="course-icon">
            <Icon size={isAvailableCourse ? 26 : 20} aria-hidden="true" style={isAvailableCourse ? undefined : { color: 'var(--text-faint)' }} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="course-title-row">
              <h2 className={`course-title${isAvailableCourse ? '' : ' muted'}`}>{course.title}</h2>
              {isAvailableCourse ? (
                <span className="badge">
                  <Check size={12} aria-hidden="true" style={{ color: 'var(--success)' }} />
                  Available
                </span>
              ) : (
                <span className="badge badge-planned">
                  <Clock size={12} aria-hidden="true" />
                  Planned
                </span>
              )}
            </div>
            <p className="course-desc">{course.description}</p>
          </div>
        </div>
        <div className="meta-row">
          <span className="lang-badge" style={{ background: 'var(--surface)' }}>
            {course.language}
          </span>
          <Chip label={course.difficulty} icon={Dumbbell} bg="surface" />
          <Chip label={`${course.lesson_count} lessons`} icon={BookOpen} bg="surface" />
          <Chip label={accentLabel(accent)} bg="surface" />
        </div>
        {isAvailableCourse ? null : (
          <div className="locked-bar">
            <Lock size={14} aria-hidden="true" />
            Not available yet
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        kicker="Learning world map"
        title="Courses"
        subtitle="The course catalog mirrored from the mobile app bundle."
        right={
          <Link className="btn btn-secondary btn-sm" to="/my-courses">
            <BookCopy size={14} aria-hidden="true" />
            My custom courses
          </Link>
        }
      />

      {loading ? (
        <NeoCard>
          <LoadingState label="Loading course catalog..." rows={3} />
        </NeoCard>
      ) : null}

      {!loading && error ? <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {!loading && !error ? (
        <>
          {courses.length === 0 ? (
            <NeoCard>
              <EmptyState
                icon={MapIcon}
                title="No courses in the database yet."
                note="Apply the backend seed first: supabase/seed.sql (see supabase/README.md). The catalog then mirrors the mobile app bundle."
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
                      onChange={(e) => setQueryInput(e.target.value)}
                      aria-label="Search courses by title or description"
                    />
                  </span>
                  <span>
                    <select
                      value={languageFilter}
                      onChange={(e) => setLanguageFilter(e.target.value)}
                      aria-label="Filter by language"
                    >
                      <option value="">All languages</option>
                      {languages.map((language) => (
                        <option key={language} value={language}>
                          {language}
                        </option>
                      ))}
                    </select>
                  </span>
                  <span>
                    <select
                      value={difficultyFilter}
                      onChange={(e) => setDifficultyFilter(e.target.value)}
                      aria-label="Filter by difficulty"
                    >
                      <option value="">All difficulties</option>
                      {difficulties.map((difficulty) => (
                        <option key={difficulty} value={difficulty}>
                          {difficulty}
                        </option>
                      ))}
                    </select>
                  </span>
                  <span>
                    <select
                      value={availabilityFilter}
                      onChange={(e) => setAvailabilityFilter(e.target.value as AvailabilityFilter)}
                      aria-label="Filter by availability"
                    >
                      <option value="all">All courses</option>
                      <option value="available">Available</option>
                      <option value="planned">Planned</option>
                    </select>
                  </span>
                  <Chip label={`${filtered.length} of ${courses.length} course${courses.length === 1 ? '' : 's'}`} icon={Filter} bg="surface" />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters} disabled={!filtersActive}>
                    Clear filters
                  </button>
                  <span className="filters-row" role="group" aria-label="Catalog layout">
                    <button
                      type="button"
                      className={`chip-btn${viewMode === 'groups' ? ' active' : ''}`}
                      aria-pressed={viewMode === 'groups'}
                      onClick={() => setViewMode('groups')}
                    >
                      <Layers size={14} aria-hidden="true" />
                      By language
                    </button>
                    <button
                      type="button"
                      className={`chip-btn${viewMode === 'flat' ? ' active' : ''}`}
                      aria-pressed={viewMode === 'flat'}
                      onClick={() => setViewMode('flat')}
                    >
                      <List size={14} aria-hidden="true" />
                      All courses
                    </button>
                  </span>
                </div>
              </NeoCard>

              {filtered.length === 0 ? (
                <NeoCard>
                  <EmptyState
                    icon={Filter}
                    title="No courses match your filters."
                    note="Try a different search term or clear the filters."
                    centered
                  />
                </NeoCard>
              ) : viewMode === 'groups' ? (
                <>
                  <div className="meta-row">
                    <Chip label={`${available.length} available`} bg="mint" />
                    {planned.length > 0 ? (
                      <Chip label={`${planned.length} planned`} bg="surface" />
                    ) : null}
                  </div>
                  <div className="course-group-list">
                    {languageGroups.map((group) => {
                      const panelId = `catalog-group-${group.key.replace(/\s+/g, '-')}`;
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
                                {group.items.map((course) => renderCourseCard(course, course.is_available))}
                              </div>
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <SectionTitle
                    title="Available worlds"
                    subtitle="Courses Players can play right now."
                    right={<Chip label={`${available.length} available`} bg="mint" />}
                  />
                  {available.length === 0 ? (
                    <EmptyState title="No available courses match the current filters." />
                  ) : (
                    <div className="course-grid">
                      {available.map((course) => renderCourseCard(course, true))}
                    </div>
                  )}

                  {planned.length > 0 ? (
                    <>
                      <SectionTitle
                        title="Coming soon"
                        subtitle="New worlds are on the way."
                        right={<Chip label={`${planned.length} planned`} bg="surface" />}
                      />
                      <div className="course-grid">
                        {planned.map((course) => renderCourseCard(course, false))}
                      </div>
                    </>
                  ) : null}
                </>
              )}

              <p className="footnote">
                Catalog metadata mirrors the mobile app bundle. Run
                <code> supabase/seed.sql </code>
                to populate or refresh these rows - the dashboard never edits courses.
              </p>
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
