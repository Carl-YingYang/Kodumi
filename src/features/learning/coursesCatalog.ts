import {
  completedLessonCountFromProgress,
  outlineFor,
  outlineProgressSummary,
} from "@/features/learning/courseRegistry";
import type { CatalogEntry, CourseProgressState } from "@/types";

/**
 * Pure view-model for the Courses category hub: derive each course's status
 * from real progress, filter by search, and group courses into category
 * tiles. No React, no storage - fully testable.
 */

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
  /** Position in the catalog data - keeps grouping ties stable. */
  order: number;
  /** null when the course has no playable data or no progress yet. */
  doneLessons: number | null;
  totalLessons: number | null;
  percent: number | null;
  status: CatalogCardStatus;
}

/** Display metadata for one known category (icon + pastel tint). */
export interface CategoryMeta {
  id: string;
  label: string;
  /** Ionicons name for the category tile. */
  icon: string;
  /** Key into the accentBg lookup for the pastel tint. */
  accent: string;
}

/** One grouped category ready for a tile + modal (empty groups are hidden). */
export interface CategoryGroup {
  meta: CategoryMeta;
  courses: CatalogCardView[];
  /** Short name of the user's active course when it lives in this category. */
  currentCourseName: string | null;
  /** How many courses are started but not finished/active. */
  inProgressCount: number;
}

/** Stable category display order; unknown categories follow, "Other" last. */
export const CATEGORY_META: CategoryMeta[] = [
  { id: "cat-programming-languages", label: "Programming Languages", icon: "code-slash", accent: "blue" },
  { id: "cat-databases", label: "Databases", icon: "server", accent: "coral" },
  { id: "cat-ai", label: "AI", icon: "sparkles", accent: "lavender" },
  { id: "cat-business-&-entrepreneurship", label: "Business & Entrepreneurship", icon: "briefcase", accent: "coral" },
  { id: "cat-financial-literacy-&-money-skills", label: "Financial Literacy & Money Skills", icon: "wallet", accent: "yellow" },
  { id: "cat-creative-media-&-communication", label: "Creative Media & Communication", icon: "color-palette", accent: "lavender" },
];

const FALLBACK_META: CategoryMeta = {
  id: "cat-other",
  label: "Other",
  icon: "folder",
  accent: "yellow",
};

export function categoryKey(label: string): string {
  return `cat-${label.toLowerCase().replace(/\s+/g, "-")}`;
}

/** Meta for a raw category label: known categories reuse display data. */
export function metaForCategory(label: string): CategoryMeta {
  const key = categoryKey(label);
  return CATEGORY_META.find((m) => m.id === key) ?? { ...FALLBACK_META, id: key, label };
}

/** Compact course name for the "Current: X" pill (derived from data). */
export function shortCourseName(entry: CatalogEntry): string {
  return subjectLabel(entry.language) ?? entry.title.split(" ")[0]?.slice(0, 12) ?? entry.title;
}

/**
 * Human subject label for a course's `language`/subject value. Programming
 * courses keep their language short names; non-programming courses get an
 * honest subject label instead of a misleading programming-language tag.
 */
export function subjectLabel(language: string | undefined): string | null {
  if (!language) return null;
  return SUBJECT_LABELS[language] ?? null;
}

/** Subject slugs used by bundled courses -> display labels. */
export const SUBJECT_LABELS: Record<string, string> = {
  python: "Python",
  csharp: "C#",
  javascript: "JS",
  sql: "SQL",
  ai: "AI",
  entrepreneurship: "Entrepreneurship",
  marketing: "Marketing",
  "project-management": "Project Management",
  "customer-service": "Customer Service",
  freelancing: "Freelancing",
  "personal-finance": "Personal Finance",
  budgeting: "Budgeting",
  banking: "Banking",
  "credit-debt": "Credit & Debt",
  investing: "Investing",
  "graphic-design": "Graphic Design",
  photography: "Photography",
  "video-editing": "Video Editing",
  "digital-writing": "Digital Writing",
  "public-speaking": "Public Speaking",
};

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
    const progress = progressByCourse?.[entry.id];

    // Lightweight totals from catalog metadata + outlines: the catalog
    // renders WITHOUT instantiating any full course content.
    const outline = entry.available ? outlineFor(entry.id) : undefined;
    let doneLessons: number | null = null;
    let totalLessons: number | null = outline?.lessonCount ?? entry.lessonCount ?? null;
    let percent: number | null = null;
    if (outline) {
      if (progress) {
        // Defensive: corrupt progress rows degrade to "not started" instead
        // of crashing the catalog.
        try {
          const summary = outlineProgressSummary(outline, progress);
          percent = summary.percent;
          doneLessons = completedLessonCountFromProgress(progress);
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
      status: deriveStatus(entry, percent, activeCourseId),
    });
  }
  return views;
}

/** Case-insensitive search over course title + description. */
export function searchCatalogViews(views: CatalogCardView[], searchQuery: string): CatalogCardView[] {
  const query = searchQuery.trim().toLowerCase();
  if (!query) return views;
  return views.filter(
    (view) =>
      view.entry.title.toLowerCase().includes(query) ||
      view.entry.description.toLowerCase().includes(query),
  );
}

/**
 * Groups views into non-empty category models in stable display order
 * (known categories first, then unknown ones, "Other" always last).
 */
export function groupCatalogByCategory(views: CatalogCardView[]): CategoryGroup[] {
  const buckets = new Map<string, { meta: CategoryMeta; courses: CatalogCardView[]; order: number }>();
  views.forEach((view, index) => {
    const raw = view.entry.category?.trim() || FALLBACK_META.label;
    const meta = metaForCategory(raw);
    // Unknown categories keep their first-appearance order after the known ones.
    const order = CATEGORY_META.findIndex((m) => m.id === meta.id);
    const bucket = buckets.get(meta.id) ?? { meta, courses: [], order: order === -1 ? 1000 + index : order };
    bucket.courses.push(view);
    buckets.set(meta.id, bucket);
  });

  return Array.from(buckets.values())
    .sort((a, b) => a.order - b.order)
    .map(({ meta, courses }) => {
      const active = courses.find((c) => c.status.tone === "current");
      return {
        meta,
        courses,
        currentCourseName: active ? shortCourseName(active.entry) : null,
        inProgressCount: courses.filter((c) => c.status.tone === "in-progress").length,
      };
    });
}
