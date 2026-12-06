import * as SQLite from 'expo-sqlite';

import { CURRENT_DB_VERSION, MIGRATIONS } from './migrations';

let instance: SQLite.SQLiteDatabase | null = null;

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
  instance = openAndMigrate('codequest.db');
  return instance;
}

function openAndMigrate(name: string): SQLite.SQLiteDatabase {
  const db = SQLite.openDatabaseSync(name);
  migrate(db);
  return db;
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
