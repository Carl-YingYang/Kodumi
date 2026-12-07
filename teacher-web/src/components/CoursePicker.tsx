import { useId, useMemo, useState } from 'react';
import {
  BookOpen,
  Braces,
  ChevronDown,
  Database,
  FileCode,
  Search,
  Shapes,
  Terminal,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { Chip, EmptyState } from './ui';

/**
 * Shared course-selection UI for the Game Master Dashboard.
 *
 * Grouping rule (course-related pages): courses are grouped by their real
 * `language` metadata only - never by invented categories. Courses with an
 * empty language land in the "Other" group, which always sorts last.
 *
 * `CoursePicker` renders a search field plus collapsible per-language groups
 * of checkbox rows. Selection state stays owned by the calling page: the
 * component receives the caller's `selectedIds` set and forwards every toggle
 * to the caller's existing `onToggle` handler, so no selection logic lives here.
 */

export interface PickerCourse {
  id: string;
  title: string;
  language: string;
  lesson_count: number;
  difficulty?: string;
}

/** Group key for courses whose language is empty/unknown (real metadata only). */
export const OTHER_LANGUAGE_GROUP_KEY = 'other';
export const OTHER_LANGUAGE_LABEL = 'Other';

/** Web icon per programming language (lucide equivalents of the app icons). */
export function iconForLanguage(language: string): LucideIcon {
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

/** Icon for the "Other" language group (unknown/empty language metadata). */
export function iconForLanguageGroup(label: string): LucideIcon {
  return label === OTHER_LANGUAGE_LABEL ? Shapes : iconForLanguage(label);
}

export interface CourseLanguageGroup<T> {
  /** Stable key: the trimmed language, or 'other' for empty/unknown languages. */
  key: string;
  /** Display label: the raw language value, or "Other". */
  label: string;
  items: T[];
}

/**
 * Groups courses by their real `language` metadata. Groups sort A->Z by label
 * (case-insensitive); the "Other" group always sorts last. Items keep their
 * incoming order (pages already load courses ordered by title).
 */
export function groupCoursesByLanguage<T extends { language: string }>(
  courses: T[],
): CourseLanguageGroup<T>[] {
  const byKey = new Map<string, CourseLanguageGroup<T>>();
  for (const course of courses) {
    const label = course.language.trim();
    const key = label === '' ? OTHER_LANGUAGE_GROUP_KEY : label;
    const group = byKey.get(key) ?? {
      key,
      label: label === '' ? OTHER_LANGUAGE_LABEL : label,
      items: [],
    };
    group.items.push(course);
    byKey.set(key, group);
  }
  return Array.from(byKey.values()).sort((a, b) => {
    if (a.key === OTHER_LANGUAGE_GROUP_KEY) return 1;
    if (b.key === OTHER_LANGUAGE_GROUP_KEY) return -1;
    return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
  });
}

// ---------------------------------------------------------------------------
// Collapsible group header (accordion trigger with aria-expanded)
// ---------------------------------------------------------------------------

export interface CourseGroupHeaderProps {
  label: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  /** id of the collapsible panel this header controls. */
  controlsId: string;
  selectedCount?: number;
}

export function CourseGroupHeader({
  label,
  count,
  collapsed,
  onToggle,
  controlsId,
  selectedCount = 0,
}: CourseGroupHeaderProps) {
  const GroupIcon = iconForLanguageGroup(label);
  return (
    <button
      type="button"
      className="course-group-head"
      aria-expanded={!collapsed}
      aria-controls={controlsId}
      onClick={onToggle}
    >
      <span className="course-group-icon">
        <GroupIcon size={16} aria-hidden="true" />
      </span>
      <span className="course-group-title">{label}</span>
      <Chip label={`${count} course${count === 1 ? '' : 's'}`} bg="surface" />
      {selectedCount > 0 ? <Chip label={`${selectedCount} selected`} bg="mint" /> : null}
      <ChevronDown
        size={16}
        aria-hidden="true"
        className={`course-group-chevron${collapsed ? ' collapsed' : ''}`}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------
// CoursePicker (search + collapsible language groups + checkbox rows)
// ---------------------------------------------------------------------------

export interface CoursePickerProps {
  /** Courses offered for selection (already availability-filtered by the caller). */
  courses: PickerCourse[];
  /** The caller's selection state (same Set the page keeps in useState). */
  selectedIds: ReadonlySet<string>;
  /** The caller's existing toggle handler - no selection logic is duplicated here. */
  onToggle: (courseId: string) => void;
  searchPlaceholder?: string;
  /** Optional extra per-row meta text (e.g. a localized difficulty label). */
  describeCourse?: (course: PickerCourse) => string | undefined;
  emptyNote?: string;
}

export function CoursePicker({
  courses,
  selectedIds,
  onToggle,
  searchPlaceholder = 'Search courses by title',
  describeCourse,
  emptyNote = 'No courses to pick from yet.',
}: CoursePickerProps) {
  const [queryInput, setQueryInput] = useState('');
  /** Collapsed group keys; every group starts expanded so nothing hides data. */
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const pickerId = useId();

  const query = queryInput.trim().toLowerCase();

  const groups = useMemo(() => {
    const filtered = query
      ? courses.filter((course) =>
          `${course.title} ${course.language}`.toLowerCase().includes(query),
        )
      : courses;
    return groupCoursesByLanguage(filtered);
  }, [courses, query]);

  function toggleGroup(key: string) {
    setCollapsed((current) => ({ ...current, [key]: !current[key] }));
  }

  if (courses.length === 0) {
    return <EmptyState title="No courses to pick from." note={emptyNote} />;
  }

  return (
    <div className="course-picker">
      <div className="filters-row">
        <span className="search-wrap">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            placeholder={searchPlaceholder}
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            aria-label={searchPlaceholder}
          />
        </span>
        <Chip label={`${selectedIds.size} selected`} bg="mint" />
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No courses match your search."
          note="Try a different term or clear the search field."
          centered
        />
      ) : (
        <div className="course-group-list">
          {groups.map((group) => {
            const panelId = `${pickerId}-group-${group.key.replace(/\s+/g, '-')}`;
            // While searching, matches stay visible: ignore manual collapse.
            const isCollapsed = query ? false : collapsed[group.key] ?? false;
            const selectedInGroup = group.items.filter((item) => selectedIds.has(item.id)).length;
            return (
              <section key={group.key} className="course-group">
                <CourseGroupHeader
                  label={group.label}
                  count={group.items.length}
                  collapsed={isCollapsed}
                  onToggle={() => toggleGroup(group.key)}
                  controlsId={panelId}
                  selectedCount={selectedInGroup}
                />
                {isCollapsed ? null : (
                  <div id={panelId} className="course-group-body">
                    <div className="check-grid">
                      {group.items.map((course) => {
                        const meta = describeCourse ? describeCourse(course) : undefined;
                        return (
                          <label
                            key={course.id}
                            className={`check-tile${selectedIds.has(course.id) ? ' checked' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.has(course.id)}
                              onChange={() => onToggle(course.id)}
                            />
                            <span>
                              {course.title}
                              <span className="faint" style={{ display: 'block', fontSize: 11.5 }}>
                                {course.lesson_count} lessons
                                {meta ? ` - ${meta}` : ''}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
