import { ensureDbAsync, getDb } from "@/database/database";
import { isBundledCourseId } from "@/features/learning/courseRegistry";
import { isCustomCourseId } from "@/features/learning/customCourses";

/**
 * Per-account Home state persistence (active course + enrolled course list).
 *
 * Storage: the existing SQLite `settings` key/value table (no schema change).
 * Keys are scoped by cloud account id so two accounts on one device keep
 * separate Home state; guests share the stable `guest` scope. Writes are
 * local-first (the cloud already receives lesson/exam attempts per student;
 * there is no backend field for "last active course", so this pointer stays
 * device-local - see the feature summary).
 *
 * Every read is defensive: missing/corrupt values fall back to `null`/`[]`
 * instead of ever crashing the Home screen.
 */

const ACTIVE_KEY_PREFIX = "home_active_course:";
const ENROLLED_KEY_PREFIX = "home_enrolled:";
export const GUEST_SCOPE = "guest";

/** Account scope used to key Home persistence (cloud uid or `guest`). */
export function scopeForUser(userId: string | null | undefined): string {
  return userId ? userId : GUEST_SCOPE;
}

function activeKey(scope: string): string {
  return ACTIVE_KEY_PREFIX + scope;
}

function enrolledKey(scope: string): string {
  return ENROLLED_KEY_PREFIX + scope;
}

async function readSetting(key: string): Promise<string | null> {
  // Web-safe: the SQLite worker may still be booting on first launch.
  const db = await ensureDbAsync();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM settings WHERE key = ?",
    [key],
  );
  return row?.value ?? null;
}

async function writeSetting(key: string, value: string): Promise<void> {
  const db = getDb();
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
    [key, value],
  );
}

/**
 * Resolves the persisted active course id for an account scope.
 * `null` means nothing sensible is stored (fresh account or corrupt value) -
 * the caller falls back to derived defaults.
 */
export async function loadActiveCourseId(scope: string): Promise<string | null> {
  try {
    const raw = await readSetting(activeKey(scope));
    if (!raw || typeof raw !== "string") return null;
    const id = raw.trim();
    if (!id || id.length > 200) return null;
    // Bundled courses must exist in the registry (metadata check - no
    // content loading); custom ids are uuid-shaped.
    if (!isBundledCourseId(id) && !isCustomCourseId(id)) return null;
    return id;
  } catch {
    return null;
  }
}

/** Persists the active course id immediately (called on every switch). */
export async function saveActiveCourseId(scope: string, courseId: string): Promise<void> {
  if (!courseId) return;
  await writeSetting(activeKey(scope), courseId);
}

/**
 * The explicitly enrolled course list for this account scope. Catalog courses
 * the learner already started are derived from progress rows separately; this
 * list additionally captures courses chosen before their first lesson.
 */
export async function loadEnrolledCourseIds(scope: string): Promise<string[]> {
  try {
    const raw = await readSetting(enrolledKey(scope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 200)
      .slice(0, 100);
  } catch {
    return [];
  }
}

export async function saveEnrolledCourseIds(scope: string, courseIds: string[]): Promise<void> {
  const unique = Array.from(new Set(courseIds.filter((id) => typeof id === "string" && id))).slice(0, 100);
  await writeSetting(enrolledKey(scope), JSON.stringify(unique));
}

/** Adds one course to the enrolled list (idempotent, merge-safe). */
export async function addEnrolledCourse(scope: string, courseId: string): Promise<void> {
  const current = await loadEnrolledCourseIds(scope);
  if (current.includes(courseId)) return;
  await saveEnrolledCourseIds(scope, [...current, courseId]);
}
