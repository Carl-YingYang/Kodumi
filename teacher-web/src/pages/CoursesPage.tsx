import { useEffect, useState } from 'react';
import {
  BookOpen,
  Braces,
  Check,
  Clock,
  Database,
  Dumbbell,
  FileCode,
  Lock,
  Map as MapIcon,
  Terminal,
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
import { ACCENT_CLASS, courseAccent, type AccentName } from '../theme';
import type { Course } from '../types';

/** Web icon per programming language (lucide equivalents of the app icons). */
function iconForLanguage(language: string) {
  switch (language.toLowerCase()) {
    case 'python':
      return FileCode;
    case 'csharp':
      return Terminal;
    case 'javascript':
      return Braces;
    case 'sql':
      return Database;
    default:
      return BookOpen;
  }
}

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

/**
 * Course catalog overview using the same card language as the Student App
 * course library: accent surfaces from data/courses/catalog.json, difficulty
 * and language chips, lesson counts and availability badges.
 * Display only - no course management actions exist in the product yet.
 */
export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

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

  const available = courses.filter((course) => course.is_available);
  const planned = courses.filter((course) => !course.is_available);

  return (
    <div className="stack">
      <PageHeader
        kicker="Learning world map"
        title="Courses"
        subtitle="The course catalog mirrored from the Student App bundle."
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
                note="Apply the backend seed first: supabase/seed.sql (see supabase/README.md). The catalog then mirrors the Student App bundle."
              />
            </NeoCard>
          ) : (
            <>
              <SectionTitle
                title="Available worlds"
                subtitle="Courses students can play right now."
                right={<Chip label={`${available.length} available`} bg="mint" />}
              />
              {available.length === 0 ? (
                <EmptyState title="No available courses seeded yet." />
              ) : (
                <div className="course-grid">
                  {available.map((course) => {
                    const Icon = iconForLanguage(course.language);
                    const accent = courseAccent(course.id);
                    return (
                      <article key={course.id} className={`neo-card course-card ${ACCENT_CLASS[accent]}`}>
                        <div className="course-top">
                          <span className="course-icon">
                            <Icon size={26} aria-hidden="true" />
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="course-title-row">
                              <h2 className="course-title">{course.title}</h2>
                              <span className="badge">
                                <Check size={12} aria-hidden="true" style={{ color: 'var(--success)' }} />
                                Available
                              </span>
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
                      </article>
                    );
                  })}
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
                    {planned.map((course) => {
                      const Icon = iconForLanguage(course.language);
                      const accent = courseAccent(course.id);
                      return (
                        <article key={course.id} className={`neo-card course-card ${ACCENT_CLASS[accent]}`}>
                          <div className="course-top">
                            <span className="course-icon">
                              <Icon size={20} aria-hidden="true" style={{ color: 'var(--text-faint)' }} />
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="course-title-row">
                                <h2 className="course-title muted">{course.title}</h2>
                                <span className="badge badge-planned">
                                  <Clock size={12} aria-hidden="true" />
                                  Planned
                                </span>
                              </div>
                              <p className="course-desc">{course.description}</p>
                            </div>
                          </div>
                          <div className="locked-bar">
                            <Lock size={14} aria-hidden="true" />
                            Not available yet
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              ) : null}

              <p className="footnote">
                Catalog metadata mirrors the Student App bundle. Run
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
