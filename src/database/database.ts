import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { CURRENT_DB_VERSION, MIGRATIONS } from './migrations';

let instance: SQLite.SQLiteDatabase | null = null;

/**
 * How long we are willing to wait for the SQLite web worker to boot before
 * giving up (web only). 20 attempts x 100ms = 2s, far above a normal load.
 */
const WORKER_WAIT_ATTEMPTS = 20;
const WORKER_WAIT_MS = 100;
/**
 * OPFS access handles recover slower than the worker boot (the previous
 * holder must fully release), so this retryable class backs off longer:
 * 20 attempts x 250ms = 5s.
 */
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
  let lastError: unknown = null;
  for (let attempt = 0; attempt < WORKER_WAIT_ATTEMPTS; attempt += 1) {
    try {
      const db =
        Platform.OS === 'web'
          ? await SQLite.openDatabaseAsync('codequest.db')
          : SQLite.openDatabaseSync('codequest.db');
      migrate(db);
      instance = db;
      return db;
    } catch (e) {
      lastError = e;
      // Access-handle races need a longer backoff than the plain worker boot.
      if (looksLikeAccessHandleRace(e)) {
        await new Promise((resolve) => setTimeout(resolve, ACCESS_HANDLE_WAIT_MS));
        continue;
      }
      if (!looksLikeWorkerRace(e)) break;
      await new Promise((resolve) => setTimeout(resolve, WORKER_WAIT_MS));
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
