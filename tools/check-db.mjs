#!/usr/bin/env node
/**
 * Verifies the Kodumi SQLite migrations (v1 + v2) by executing them with
 * bun:sqlite against an in-memory database, backfilling simulated v1 user
 * data, and exercising the same queries the repository uses at runtime.
 * This is the migration test referenced by DATABASE_MIGRATION.md.
 * Run: bun tools/check-db.mjs
 */
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

// Extract every backtick SQL block from the schema source of truth, in order.
const schemaSrc = readFileSync(join(root, 'src/database/schema.ts'), 'utf8');
const blocks = [...schemaSrc.matchAll(/`(\s*(?:CREATE TABLE IF NOT EXISTS|ALTER TABLE|UPDATE|INSERT)[\s\S]*?)`/g)].map(
  (m) => m[1].trim()
);

const V1_TABLE_NAMES = ['profile', 'daily_progress', 'completed_questions', 'completed_lessons', 'granted_bonuses', 'achievements', 'settings'];
const createBlocks = blocks.filter((b) => b.startsWith('CREATE TABLE IF NOT EXISTS'));
if (createBlocks.length < 12) {
  errors.push(`expected 12 tables in schema.ts, found ${createBlocks.length}`);
}
const v1Blocks = createBlocks.filter((b) => {
  const name = b.match(/CREATE TABLE IF NOT EXISTS (\w+)/)?.[1];
  return V1_TABLE_NAMES.includes(name);
});
// v2 = everything else, in source order (ALTERs, new tables, backfills).
const v2Blocks = blocks.filter((b) => !v1Blocks.includes(b));

const db = new Database(':memory:');

// ---- Phase 1: simulate a version-1 database with existing user progress ----
for (const statement of v1Blocks) {
  try {
    db.exec(statement);
  } catch (e) {
    errors.push(`v1 DDL failed: ${e.message}`);
  }
}
db.exec("PRAGMA user_version = 1");

// Existing v1 user data (old ids, old bonus format, no course columns).
db.exec("INSERT OR IGNORE INTO profile (id) VALUES (1)");
db.exec("INSERT INTO daily_progress (date, xp) VALUES ('2026-01-01', 12) ON CONFLICT(date) DO UPDATE SET xp = xp + excluded.xp");
db.exec("INSERT OR IGNORE INTO completed_questions (question_id, lesson_id) VALUES ('l01-q1', 'l01-what-is-python')");
db.exec("INSERT INTO completed_lessons (lesson_id, module_id, xp_earned, correct_count, total_questions) VALUES ('l01-what-is-python', 'm1', 40, 5, 5)");
db.exec("INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES ('lesson:l01-what-is-python')");
db.exec("INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES ('module:m1')");
db.exec("INSERT OR IGNORE INTO achievements (achievement_id) VALUES ('first_lesson')");
db.exec("UPDATE profile SET streak = 3, last_learn_date = '2026-01-01', total_xp = total_xp + 62 WHERE id = 1");

// ---- Phase 2: run the v2 migration (ALTERs + new tables + backfills) ----
for (const statement of v2Blocks) {
  try {
    db.exec(statement);
  } catch (e) {
    errors.push(`v2 migration failed: ${e.message} :: ${statement.slice(0, 50)}...`);
  }
}
db.exec("PRAGMA user_version = 2");

// ---- Phase 3: verify preserved + backfilled data ----
try {
  const profile = db
    .query(
      'SELECT total_xp, streak, last_learn_date, selected_companion, daily_goal_xp, last_course_id, last_lesson_id FROM profile WHERE id = 1'
    )
    .get();
  if (!profile || profile.total_xp !== 62) errors.push(`profile XP not preserved (got ${profile?.total_xp}, want 62)`);
  if (profile.streak !== 3) errors.push('profile streak not preserved');
  if (profile.last_course_id !== 'python-foundations') errors.push('profile last_course_id not backfilled');
  if (profile.last_lesson_id !== 'l01-what-is-python') errors.push('profile last_lesson_id not backfilled');

  const lessons = db.query("SELECT course_id FROM completed_lessons WHERE lesson_id = 'l01-what-is-python'").get();
  if (!lessons || lessons.course_id !== 'python-foundations') errors.push('completed_lessons.course_id backfill failed');

  const questions = db.query("SELECT course_id FROM completed_questions WHERE question_id = 'l01-q1'").get();
  if (!questions || questions.course_id !== 'python-foundations') errors.push('completed_questions.course_id backfill failed');

  const bonuses = db.query("SELECT bonus_id FROM granted_bonuses ORDER BY bonus_id").all();
  const ids = bonuses.map((b) => b.bonus_id);
  if (!ids.includes('lesson:python-foundations:l01-what-is-python')) errors.push('lesson bonus not re-scoped');
  if (!ids.includes('module:python-foundations:m1')) errors.push('module bonus not re-scoped');
  if (ids.some((id) => !id.startsWith('lesson:python-foundations') && !id.startsWith('module:python-foundations'))) {
    errors.push('stale legacy bonus ids remain');
  }

  const courseProgress = db
    .query("SELECT xp FROM course_progress WHERE course_id = 'python-foundations'")
    .get();
  if (!courseProgress || courseProgress.xp !== 40) {
    errors.push(`course_progress seed wrong (got ${courseProgress?.xp}, want 40 from xp_earned)`);
  }

  const ach = db.query("SELECT achievement_id FROM achievements WHERE achievement_id = 'first_lesson'").get();
  if (!ach) errors.push('achievements not preserved');

  const audio = db.query("SELECT key, value FROM settings WHERE key LIKE 'audio_%'").all();
  if (audio.length !== 5) errors.push(`audio defaults missing (found ${audio.length})`);

  // ---- Phase 4: exercise new-table writes (repository-shaped) ----
  db.exec(
    "INSERT INTO lesson_attempts (course_id, lesson_id, started_at, finished_at, duration_sec, submitted, first_correct, total, accuracy, xp_earned, mistakes_json, corrected) VALUES ('python-foundations', 'l02-using-print', '2026-01-02T10:00:00Z', '2026-01-02T10:05:00Z', 300, 10, 8, 10, 80, 90, '[{\"questionId\":\"l02-q2\"}]', 1)"
  );
  const attempt = db.query('SELECT accuracy, corrected FROM lesson_attempts').get();
  if (!attempt || attempt.accuracy !== 80) errors.push('lesson_attempts insert/query failed');

  db.exec(
    "INSERT INTO exam_attempts (course_id, exam_id, kind, seed, question_ids, started_at, finished_at, duration_sec, answers, score, passed, submitted) VALUES ('python-foundations', 'module:python-foundations:m1', 'module', '123', '[]', '2026-01-02T11:00:00Z', '2026-01-02T11:09:00Z', 540, '{}', 90, 1, 1)"
  );
  const exam = db.query('SELECT score, passed FROM exam_attempts WHERE submitted = 1').get();
  if (!exam || exam.score !== 90 || exam.passed !== 1) errors.push('exam_attempts insert/query failed');

  db.exec(
    "INSERT INTO test_out_records (course_id, scope_type, scope_id, score) VALUES ('python-foundations', 'module', 'm2', 100) ON CONFLICT(course_id, scope_type, scope_id) DO NOTHING"
  );
  const testOut = db.query("SELECT scope_id FROM test_out_records WHERE scope_type = 'module'").get();
  if (!testOut || testOut.scope_id !== 'm2') errors.push('test_out_records insert/query failed');

  db.exec(
    "INSERT INTO active_sessions (key, payload) VALUES ('lesson:python-foundations:l01-what-is-python', '{}') ON CONFLICT(key) DO UPDATE SET payload = excluded.payload"
  );
  const session = db.query("SELECT payload FROM active_sessions WHERE key = 'lesson:python-foundations:l01-what-is-python'").get();
  if (!session) errors.push('active_sessions upsert failed');
} catch (e) {
  errors.push(`runtime SQL failed: ${e.message}`);
}

if (errors.length) {
  console.error(`DB CHECK FAILED (${errors.length}):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('OK: v1 data preserved, v2 backfills correct, new tables and repository-shaped queries all execute cleanly.');
