#!/usr/bin/env node
/**
 * Verifies the SQLite migration SQL by executing it with bun:sqlite against
 * an in-memory database and exercising the same statements the repository
 * uses at runtime. Run: bun tools/check-db.mjs
 */
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

// Pull the table DDL from the actual schema source of truth.
const schemaSrc = readFileSync(join(root, 'src/database/schema.ts'), 'utf8');
const ddl = [...schemaSrc.matchAll(/`(\s*CREATE TABLE IF NOT EXISTS[\s\S]*?)`/g)].map((m) => m[1]);
if (ddl.length < 7) errors.push(`expected 7 tables in schema.ts, found ${ddl.length}`);

const db = new Database(':memory:');
for (const statement of ddl) {
  try {
    db.exec(statement);
  } catch (e) {
    errors.push(`DDL failed: ${e.message} :: ${statement.slice(0, 60)}...`);
  }
}

// Seed + runtime-shaped queries used by the repository.
try {
  db.exec("INSERT OR IGNORE INTO profile (id) VALUES (1)");
  db.exec("INSERT INTO daily_progress (date, xp) VALUES ('2026-01-01', 12) ON CONFLICT(date) DO UPDATE SET xp = xp + excluded.xp");
  db.exec("INSERT OR IGNORE INTO completed_questions (question_id, lesson_id) VALUES ('q1', 'l1')");
  db.exec("INSERT INTO completed_lessons (lesson_id, module_id, xp_earned, correct_count, total_questions) VALUES ('l1', 'm1', 40, 5, 5)");
  db.exec("INSERT OR IGNORE INTO granted_bonuses (bonus_id) VALUES ('lesson:l1')");
  db.exec("INSERT OR IGNORE INTO achievements (achievement_id) VALUES ('first_lesson')");
  db.exec("UPDATE profile SET streak = 3, last_learn_date = '2026-01-01', total_xp = total_xp + 12 WHERE id = 1");
  db.exec("UPDATE daily_progress SET lessons_done = lessons_done + 1 WHERE date = '2026-01-01'");

  const profile = db.query('SELECT total_xp, streak, last_learn_date, selected_companion, daily_goal_xp FROM profile WHERE id = 1').get();
  if (!profile || profile.total_xp !== 12 || profile.streak !== 3) errors.push('profile runtime query mismatch');
  if (profile.selected_companion !== 'nimbus' || profile.daily_goal_xp !== 30) errors.push('profile defaults wrong');

  const week = db.query("SELECT date, xp FROM daily_progress WHERE date >= '2025-12-26' ORDER BY date ASC").all();
  if (week.length !== 1 || week[0].xp !== 12) errors.push('daily_progress upsert query failed');

  const lessons = db.query('SELECT lesson_id FROM completed_lessons').all();
  if (lessons.length !== 1) errors.push('completed_lessons insert failed');
} catch (e) {
  errors.push(`runtime SQL failed: ${e.message}`);
}

if (errors.length) {
  console.error(`DB CHECK FAILED (${errors.length}):`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('OK: schema DDL, seeds and repository-shaped queries all execute cleanly.');
