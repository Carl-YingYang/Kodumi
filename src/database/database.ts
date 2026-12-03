import * as SQLite from 'expo-sqlite';

import { CURRENT_DB_VERSION, MIGRATIONS } from './migrations';

let instance: SQLite.SQLiteDatabase | null = null;

/**
 * Opens (and migrates) the app database. If the local file is missing or
 * corrupted beyond repair it is recreated from scratch so first-time users
 * and damaged installs always end up with a working database.
 */
export function getDb(): SQLite.SQLiteDatabase {
  if (instance) return instance;
  instance = openAndMigrate('codequest.db');
  return instance;
}

function openAndMigrate(name: string): SQLite.SQLiteDatabase {
  try {
    const db = SQLite.openDatabaseSync(name);
    migrate(db);
    return db;
  } catch {
    // The database file may be corrupted; recreate it from scratch.
    try {
      SQLite.deleteDatabaseSync(name);
    } catch {
      // Nothing to delete; continue with a fresh file.
    }
    const db = SQLite.openDatabaseSync(name);
    migrate(db);
    return db;
  }
}

function migrate(db: SQLite.SQLiteDatabase): void {
  db.execSync('PRAGMA journal_mode = WAL');
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (const migration of MIGRATIONS) {
    if (migration.version <= current) continue;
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

/** Test/dev helper: wipes the local database so the next open starts fresh. */
export function resetDb(): void {
  if (instance) {
    instance.closeSync();
    instance = null;
  }
  try {
    SQLite.deleteDatabaseSync('codequest.db');
  } catch {
    // File may not exist yet; nothing to remove.
  }
}
