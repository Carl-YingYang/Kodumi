import { SEED_STATEMENTS, TABLES } from './schema';

export interface Migration {
  version: number;
  statements: string[];
}

/**
 * Ordered, append-only migration list. Each migration bumps PRAGMA user_version.
 * Never edit an already-shipped migration; add a new one instead.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    statements: [
      TABLES.profile,
      TABLES.daily_progress,
      TABLES.completed_questions,
      TABLES.completed_lessons,
      TABLES.granted_bonuses,
      TABLES.achievements,
      TABLES.settings,
      ...SEED_STATEMENTS,
    ],
  },
];

export const CURRENT_DB_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
