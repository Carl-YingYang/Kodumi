import { SEED_STATEMENTS, TABLES, V2_STATEMENTS, V3_STATEMENTS, V4_STATEMENTS, V5_STATEMENTS, V6_STATEMENTS, V7_STATEMENTS } from './schema';

export interface Migration {
  version: number;
  statements: string[];
}

/**
 * Ordered, append-only migration list. Each migration bumps PRAGMA user_version
 * and runs inside a single transaction. Never edit an already-shipped
 * migration; add a new one instead.
 *
 * v1: original Kodumi (CodeQuest) schema - profile, daily progress, completed
 *     questions/lessons, bonuses, achievements, settings.
 * v2: multi-course upgrade - course-scoped columns, lesson attempts, exam
 *     attempts, test-out records, active session persistence and audio
 *     preferences. All v1 rows are preserved and backfilled to the permanent
 *     `python-foundations` course id.
 * v3: cloud sync groundwork - stable client event ids on lesson/exam attempts
 *     (idempotency keys) and the durable sync_outbox queue. Existing progress
 *     rows are untouched; new columns stay NULL until an attempt is submitted.
 * v4: Game Master custom courses - course-scoped primary keys on completed
 *     lessons/questions (rebuild, every row preserved) and the offline
 *     custom_courses_cache table.
 * v5: Market prototype - separate market_state table (wallet, inventory,
 *     listings, unlocked courses) keyed by account scope. Existing rows are
 *     untouched and nothing here is synced to the cloud.
 * v6: Companion care system - separate care_state table (needs, growth,
 *     daily routine, care streak) keyed by account scope. Additive only;
 *     existing tables and rows are untouched and nothing here is synced.
 * v7: Leitner review queue (Practice) - one review_items row per missed
 *     exercise, keyed by account scope + course + exercise. Additive only;
 *     existing tables and rows are untouched and nothing here is synced.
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
  {
    version: 2,
    statements: V2_STATEMENTS,
  },
  {
    version: 3,
    statements: V3_STATEMENTS,
  },
  {
    version: 4,
    statements: V4_STATEMENTS,
  },
  {
    version: 5,
    statements: V5_STATEMENTS,
  },
  {
    version: 6,
    statements: V6_STATEMENTS,
  },
  {
    version: 7,
    statements: V7_STATEMENTS,
  },
];

export const CURRENT_DB_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;
