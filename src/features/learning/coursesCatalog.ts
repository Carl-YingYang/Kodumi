import { courseCompletionPercent, getCourse } from "@/features/learning/courseRegistry";
import type { CatalogEntry, CourseProgressState } from "@/types";

/**
 * Pure catalog view-model for the Courses browse screen: derive each course's
 * status from real progress, filter by status/search, sort, and group by the
 * catalog's `category` metadata. No React, no storage - fully testable.
 */

export type CatalogStatusFilter = "all" | "in-progress" | "not-started" | "completed";
export type CatalogSortMode = "recent" | "az" | "progress";

export type CatalogStatusTone =
  | "current"
  | "in-progress"
  | "not-started"
  | "completed"
  | "planned";

export interface CatalogCardStatus {
  tone: CatalogStatusTone;
  label: string;
}

/** One catalog course resolved for display (missing data degrades to null). */
export interface CatalogCardView {
  entry: CatalogEntry;
  /** Position in the catalog data - keeps sort ties stable. */
  order: number;
  /** null when the course has no playable data or no progress yet. */
  doneLessons: number | null;
  totalLessons: number | null;
  percent: number | null;
  lastActivityAt: string | null;
  status: CatalogCardStatus;
}

export interface CatalogCategoryGroup {
  id: string;
  label: string;
  courses: CatalogCardView[];
}

const STATUS_FILTERS: CatalogStatusFilter[] = ["all", "in-progress", "not-started", "completed"];
const SORT_MODES: CatalogSortMode[] = ["recent", "az", "progress"];

export function isCatalogStatusFilter(value: unknown): value is CatalogStatusFilter {
  return typeof value === "string" && (STATUS_FILTERS as string[]).includes(value);
}

export function isCatalogSortMode(value: unknown): value is CatalogSortMode {
  return typeof value === "string" && (SORT_MODES as string[]).includes(value);
}

/** Derives the card status strictly from real data (planned -> statusNote). */
function deriveStatus(
  entry: CatalogEntry,
  percent: number | null,
  activeCourseId: string | null | undefined,
): CatalogCardStatus {
  if (!entry.available) {
    return { tone: "planned", label: entry.statusNote ?? "Coming soon" };
  }
  if (activeCourseId && activeCourseId === entry.id) {
    return { tone: "current", label: "Current" };
  }
  if (percent != null && percent >= 100) {
    return { tone: "completed", label: "Completed" };
  }
  if (percent != null && percent > 0) {
    return { tone: "in-progress", label: "In Progress" };
  }
  return { tone: "not-started", label: "Not started" };
}

/** Resolves every catalog entry into a display view from real progress. */
export function buildCatalogViews(
  catalog: CatalogEntry[],
  progressByCourse: Record<string, CourseProgressState> | undefined,
  activeCourseId: string | null | undefined,
): CatalogCardView[] {
  const views: CatalogCardView[] = [];
  for (let index = 0; index < catalog.length; index += 1) {
    const entry = catalog[index];
    const course = getCourse(entry.id);
    const progress = progressByCourse?.[entry.id];

    let doneLessons: number | null = null;
    let totalLessons: number | null = null;
    let percent: number | null = null;
    if (course) {
      totalLessons = course.lessons.length;
      if (progress) {
        // Defensive: corrupt progress rows degrade to "not started" instead
        // of crashing the catalog.
        try {
          percent = courseCompletionPercent(course, progress);
          doneLessons = Array.isArray(progress.completedLessonIds)
            ? progress.completedLessonIds.length
            : 0;
        } catch {
          percent = null;
          doneLessons = null;
        }
      }
    }

    views.push({
      entry,
      order: index,
      doneLessons,
      totalLessons,
      percent,
      lastActivityAt: progress?.lastActivityAt ?? null,
      status: deriveStatus(entry, percent, activeCourseId),
    });
  }
  return views;
}

/**
 * Applies the status filter and the search query (course title + description,
 * case-insensitive). Planned courses are catalog metadata only - they match
 * "All" and search, but never a progress filter.
 */
export function filterCatalogViews(
  views: CatalogCardView[],
  filter: CatalogStatusFilter,
  searchQuery: string,
): CatalogCardView[] {
  const query = searchQuery.trim().toLowerCase();
  return views.filter((view) => {
    if (filter === "in-progress" && view.status.tone !== "in-progress") return false;
    if (filter === "not-started" && view.status.tone !== "not-started") return false;
    if (filter === "completed" && view.status.tone !== "completed") return false;
    if (!query) return true;
    return (
      view.entry.title.toLowerCase().includes(query) ||
      view.entry.description.toLowerCase().includes(query)
    );
  });
}

/** Sorts one group's courses. Never mutates the input. */
export function sortCatalogViews(
  views: CatalogCardView[],
  sort: CatalogSortMode,
): CatalogCardView[] {
  const sorted = views.slice();
  if (sort === "az") {
    sorted.sort(
      (a, b) => a.entry.title.localeCompare(b.entry.title) || a.order - b.order,
    );
    return sorted;
  }
  if (sort === "progress") {
    sorted.sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1) || a.order - b.order);
    return sorted;
  }
  // "Recent": last opened first; never-opened courses keep catalog order last.
  const at = (view: CatalogCardView) =>
    typeof view.lastActivityAt === "string" ? view.lastActivityAt : "";
  sorted.sort((a, b) => at(b).localeCompare(at(a)) || a.order - b.order);
  return sorted;
}

/**
 * Groups views by the catalog's `category` field (missing/blank -> "Other",
 * forced last). Category order follows the catalog data, and empty categories
 * can never appear because grouping runs after filtering.
 */
export function groupCatalogByCategory(views: CatalogCardView[]): CatalogCategoryGroup[] {
  const groups = new Map<string, CatalogCategoryGroup>();
  for (const view of views) {
    const label = view.entry.category?.trim() || "Other";
    const id = `cat-${label.toLowerCase().replace(/\s+/g, "-")}`;
    const group = groups.get(id) ?? { id, label, courses: [] };
    group.courses.push(view);
    groups.set(id, group);
  }
  return Array.from(groups.values()).sort((a, b) => {
    if (a.id === "cat-other") return 1;
    if (b.id === "cat-other") return -1;
    return 0;
  });
}
