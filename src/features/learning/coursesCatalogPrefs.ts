import { getDb } from "@/database/database";
import {
  isCatalogSortMode,
  isCatalogStatusFilter,
  type CatalogSortMode,
  type CatalogStatusFilter,
} from "@/features/learning/coursesCatalog";

/**
 * Per-account Courses-catalog control preferences (status filter + sort).
 *
 * Follows the exact pattern of `activeCourse.ts`: the existing SQLite
 * `settings` key/value table, keys scoped by cloud account id (guests share
 * the stable `guest` scope) so two accounts on one device never see each
 * other's filters. Every read is defensive - corrupt or unknown values fall
 * back to the defaults instead of ever crashing the screen.
 */

const PREFS_KEY_PREFIX = "courses_catalog_prefs:";

export interface CoursesCatalogPrefs {
  filter: CatalogStatusFilter;
  sort: CatalogSortMode;
}

export const DEFAULT_CATALOG_PREFS: CoursesCatalogPrefs = {
  filter: "all",
  sort: "recent",
};

function prefsKey(scope: string): string {
  return PREFS_KEY_PREFIX + scope;
}

async function readSetting(key: string): Promise<string | null> {
  const db = getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = ?",
    [key],
  );
  return row?.value ?? null;
}

async function writeSetting(key: string, value: string): Promise<void> {
  const db = getDb();
  await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", [key, value]);
}

/**
 * Loads the stored filter/sort for an account scope. Unknown enum values or
 * corrupt JSON fall back to the defaults field-by-field.
 */
export async function loadCoursesCatalogPrefs(scope: string): Promise<CoursesCatalogPrefs> {
  try {
    const raw = await readSetting(prefsKey(scope));
    if (!raw) return { ...DEFAULT_CATALOG_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_CATALOG_PREFS };
    const record = parsed as Record<string, unknown>;
    return {
      filter: isCatalogStatusFilter(record.filter) ? record.filter : "all",
      sort: isCatalogSortMode(record.sort) ? record.sort : "recent",
    };
  } catch {
    return { ...DEFAULT_CATALOG_PREFS };
  }
}

/** Persists filter/sort immediately (called on every control change). */
export async function saveCoursesCatalogPrefs(
  scope: string,
  prefs: CoursesCatalogPrefs,
): Promise<void> {
  await writeSetting(prefsKey(scope), JSON.stringify({ filter: prefs.filter, sort: prefs.sort }));
}
