import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { CURRENT_DB_VERSION, MIGRATIONS } from './migrations';

let instance: SQLite.SQLiteDatabase | null = null;

/**
 * Web-only open retry tuning. All retryable failure classes share ONE total
 * time budget (deadline-based, not attempt-based):
 *
 * - worker boot race ("web worker has not finished loading") is retried every
 *   100ms;
 * - OPFS access-handle race ("Access Handles cannot be created...", e.g. the
 *   previous holder from a reset/erase still releasing) is retried every 250ms;
 * - post-reset reopen race (SQLiteError code 21 / SQLITE_MISUSE, the same
 *   teardown window surfacing as a misuse error) is retried every 250ms.
 *
 * Budget: 9s. The old per-class caps (20 x 100ms / 20 x 250ms) were measured
 * to be insufficient for the Settings "Erase everything" flow on web, where
 * resetDb() closes + deletes and the reopen races the old OPFS access-handle
 * / worker teardown in flight; a fresh close->reopen can take several seconds
 * before it succeeds. Non-transient errors still fail fast.
 */
const RETRY_BUDGET_MS = 9000;
const WORKER_WAIT_MS = 100;
const ACCESS_HANDLE_WAIT_MS = 250;

function looksLikeWorkerRace(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('web worker has not finished loading');
}

/**
 * Web OPFS race: "Access Handles cannot be created if there is another open
 * Access Handle" (thrown by createSyncAccessHandle). Transient - another
 * connection still holds the handle - so it is retried with the same bounded
 * loop, just with a longer backoff.
 */
function looksLikeAccessHandleRace(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('createSyncAccessHandle') ||
    message.includes('Access Handles cannot be created')
  );
}

/**
 * Post-reset reopen race (web): after resetDb() closes + deletes while the
 * worker still tears the old connection down, the very next open surfaces as
 * SQLiteError code 21 (SQLITE_MISUSE - "bad parameter or other API misuse")
 * instead of the access-handle text. Same transient teardown window, same
 * remedy: retry within the shared budget, then give up for real errors.
 */
function looksLikeReopenMisuse(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('code 21') || message.includes('bad parameter or other API misuse');
}

/**
 * In-flight open promise (single-flight). Concurrent first-boot callers
 * (app state, audio prefs, theme, market hydration) all await ONE open
 * instead of each opening their own connection.
 *
 * Why this matters for the web reset flow: expo-sqlite's web worker caches
 * database entities per path, so N concurrent opens of 'codequest.db'
 * produce N main-thread connection ids that all alias ONE worker entity.
 * resetDb() then closes only the last id; the leaked aliases keep the
 * entity alive, and every post-reset reopen resolves to the stale (deleted
 * file) entity whose very first PRAGMA throws SQLITE_MISUSE - forever, so
 * no retry budget can recover it. Single-flight means one connection id,
 * so closeSync() fully releases the entity and the reopen is a fresh one.
 */
let openingPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Opens (and migrates) the database, awaiting it asynchronously.
 *
 * On web expo-sqlite boots its storage in a web worker; calling the sync
 * open before that worker has finished loading throws. `openDatabaseAsync`
 * resolves once the worker is ready, and a bounded retry loop guards against
 * the residual race so the very first launch never lands on the error
 * screen. Native platforms open synchronously as before.
 */
export async function ensureDbAsync(): Promise<SQLite.SQLiteDatabase> {
  if (instance) return instance;
  if (!openingPromise) {
    openingPromise = openOnce().then(
      (db) => {
        instance = db;
        openingPromise = null;
        return db;
      },
      (e: unknown) => {
        // Drop the failed attempt so a later call (error screen "Try again")
        // can start a fresh open.
        openingPromise = null;
        throw e;
      }
    );
  }
  return openingPromise;
}

/** One deadline-bounded open attempt chain (see retry docs above). */
async function openOnce(): Promise<SQLite.SQLiteDatabase> {
  const deadline = Date.now() + RETRY_BUDGET_MS;
  let lastError: unknown = null;
  for (;;) {
    try {
      const db =
        Platform.OS === 'web'
          ? await SQLite.openDatabaseAsync('codequest.db')
          : SQLite.openDatabaseSync('codequest.db');
      migrate(db);
      return db;
    } catch (e) {
      lastError = e;
      // Only the three transient web-open races are retried (worker boot,
      // access-handle release, post-reset reopen misuse); everything else
      // fails fast so real errors surface to the recoverable error screen
      // instead of hiding for 9s.
      const accessHandleRace = looksLikeAccessHandleRace(e);
      const slowRace = accessHandleRace || looksLikeReopenMisuse(e);
      if (!slowRace && !looksLikeWorkerRace(e)) break;
      if (Date.now() >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, slowRace ? ACCESS_HANDLE_WAIT_MS : WORKER_WAIT_MS));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Opens (and migrates) the app database.
 *
 * DATA-SAFETY RULE: a failed open or migration NEVER deletes or recreates the
 * database file. Player progress is irreplaceable; deleting the file as a
 * side effect of a transient error would erase it. Instead the error is
 * surfaced to the app shell, which shows a recoverable error screen. Local
 * progress is only ever erased by the explicit, user-confirmed
 * "Reset all progress" action in Settings.
 */
export function getDb(): SQLite.SQLiteDatabase {
  if (instance) return instance;
  instance = SQLite.openDatabaseSync('codequest.db');
  migrate(instance);
  return instance;
}

function migrate(db: SQLite.SQLiteDatabase): void {
  db.execSync('PRAGMA journal_mode = WAL');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
    // Each migration runs in one transaction; a failure aborts that
    // migration only and leaves earlier versions (and all data) intact.
    db.withTransactionSync(() => {
      for (const statement of migration.statements) {
        db.execSync(statement);
      }
    });
    db.execSync(`PRAGMA user_version = ${migration.version}`);
  }
  if ((db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0) !== CURRENT_DB_VERSION) {
    throw new Error('Database migration failed');
  }
}

/**
 * Explicit, user-confirmed wipe (Settings > Reset all progress). The next
 * open starts fresh. Never called automatically on errors.
 */
export function resetDb(): void {
  if (instance) {
    try {
      instance.closeSync();
    } catch {
      // Already closed; nothing to do.
    }
    instance = null;
  }
  try {
    SQLite.deleteDatabaseSync('codequest.db');
  } catch {
    // File may not exist yet; nothing to remove.
  }
}
