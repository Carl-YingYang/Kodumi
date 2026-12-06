# Kodumi Database Migration (v1 to v2)

This document records the database changes introduced by the redesign, how existing user data is mapped forward, how the migration was tested, and which risks remain. The migration ships with the app and runs automatically on first launch - there is nothing for users to do.

The database filename is deliberately kept as `codequest.db` from the original project. Renaming the file would orphan all existing local progress for upgrading users, defeating the purpose of a non-destructive migration. The old name is a documented, deliberate compatibility decision, not an oversight.

## 1. Migration mechanism

- Migrations live in `src/database/migrations.ts` as an ordered, append-only list. Each entry has a version number and a list of SQL statements.
- On open, `src/database/database.ts` reads `PRAGMA user_version` and applies every migration with a version greater than the current value. Each migration runs inside a single transaction; the version is bumped only after its transaction commits.
- Shipped migrations are never edited. Future schema changes must be new entries (version 3 and so on).
- If the database file is damaged beyond repair, the open helper deletes and recreates it from scratch so the app always starts with a working database.
- A fresh install runs v1 (base tables + seed) then v2 (multi-course upgrade) in sequence and ends at version 2.

## 2. Previous structure: version 1

The original single-course schema created these tables:

| Table | Columns (v1) |
| ----- | ------------ |
| `profile` | `id` (always 1), `total_xp`, `streak`, `last_learn_date`, `selected_companion`, `daily_goal_xp`, `created_at` |
| `daily_progress` | `date` (PK), `xp`, `lessons_done` |
| `completed_questions` | `question_id` (PK), `lesson_id`, `completed_at` |
| `completed_lessons` | `lesson_id` (PK), `module_id`, `xp_earned`, `correct_count`, `total_questions`, `completed_at` |
| `granted_bonuses` | `bonus_id` (PK), `granted_at` |
| `achievements` | `achievement_id` (PK), `unlocked_at` |
| `settings` | `key` (PK), `value` |

Everything was implicitly Python-course data: there was no `course_id` anywhere, bonus ids were course-less (`lesson:l01-...`, `module:m1`), and "continue learning" did not exist.

## 3. New structure: version 2

The v2 migration (`V2_STATEMENTS` in `src/database/schema.ts`) performs, in order:

### 3.1 Column additions (ALTER TABLE - preserves every existing row)

| Change | Purpose |
| ------ | ------- |
| `profile` + `last_course_id TEXT` | Continue-first Home: last active course |
| `profile` + `last_lesson_id TEXT` | Continue-first Home: last active lesson |
| `completed_lessons` + `course_id TEXT NOT NULL DEFAULT ''` | Course-scoped lesson completions |
| `completed_questions` + `course_id TEXT NOT NULL DEFAULT ''` | Course-scoped question completions |

### 3.2 New tables

| Table | Columns | Purpose |
| ----- | ------- | ------- |
| `course_progress` | `course_id` (PK), `xp`, `time_spent_sec`, `last_activity_at` | Per-course XP, active time and recency |
| `lesson_attempts` | `id` (PK autoincrement), `course_id`, `lesson_id`, `started_at`, `finished_at`, `duration_sec`, `submitted`, `first_correct`, `total`, `accuracy`, `xp_earned`, `mistakes_json`, `corrected` | Full lesson attempt history, including mistakes and later corrections |
| `exam_attempts` | `id` (PK autoincrement), `course_id`, `exam_id`, `kind`, `seed`, `question_ids`, `started_at`, `finished_at`, `duration_sec`, `answers`, `score`, `passed`, `submitted` | Every exam attempt with its randomized form and result |
| `test_out_records` | composite PK (`course_id`, `scope_type`, `scope_id`), `score`, `created_at` | Modules/lessons passed via Jump Ahead diagnostics |
| `active_sessions` | `key` (PK), `payload`, `updated_at` | Resumable lesson, fix-mistakes and exam session payloads (JSON) |

### 3.3 Data backfills

| Statement | Effect |
| --------- | ------ |
| `UPDATE completed_lessons SET course_id = 'python-foundations' WHERE course_id = ''` | Existing lesson completions become Python Foundations completions |
| `UPDATE completed_questions SET course_id = 'python-foundations' WHERE course_id = ''` | Existing question completions become Python Foundations completions |
| `INSERT INTO course_progress SELECT 'python-foundations', COALESCE(SUM(xp_earned), 0), MAX(completed_at) FROM completed_lessons` | Seeds per-course XP from lesson XP records |
| `UPDATE granted_bonuses ... 'lesson:python-foundations:' ...` / `... 'module:python-foundations:' ...` | Re-scopes legacy one-time bonus ids to the new course-scoped format so bonuses cannot be re-granted |
| `UPDATE profile SET last_course_id = 'python-foundations', last_lesson_id = (SELECT lesson_id FROM completed_lessons ORDER BY completed_at DESC LIMIT 1)` | Points "continue learning" at the most recent completed lesson |
| 5 x `INSERT OR IGNORE INTO settings ... audio_*` | Adds audio preference defaults (BGM on / 0.15, SFX on / 0.6, master mute off) |

## 4. Migration version

| Version | Contents |
| ------- | -------- |
| 1 | Base tables + profile seed row (`INSERT OR IGNORE INTO profile (id) VALUES (1)`) |
| 2 | Multi-course upgrade (section 3) |

`CURRENT_DB_VERSION` is derived from the last entry in `MIGRATIONS`, so adding version 3 later requires no changes to the runner.

## 5. Existing Python data mapping

For a user upgrading from version 1 with existing progress:

| v1 artifact | v2 representation |
| ----------- | ----------------- |
| Course id (implicit) | `python-foundations` - the permanent course id (the old id was `python-basics`; question and lesson ids such as `l01-what-is-python`, `l01-q1` were kept stable, so all v1 completions match the new content) |
| `completed_questions` rows | Same rows, `course_id` backfilled to `python-foundations`; remain the anti-farming ledger |
| `completed_lessons` rows | Same rows, `course_id` backfilled; still drive module/course completion |
| `granted_bonuses` (`lesson:l01-...`, `module:m1`) | Rewritten to `lesson:python-foundations:l01-...`, `module:python-foundations:m1` - one-time bonuses stay one-time under the new composite key format |
| `course_progress.xp` | Seeded from `SUM(completed_lessons.xp_earned)`. This is an **approximation**: v1 recorded per-lesson XP (in the tested scenario 40 XP from one lesson), not per-question XP plus bonuses, so the seeded course XP can differ slightly from the user's true total. The global `profile.total_xp` is untouched and remains exact. This approximation is documented deliberately rather than hidden |
| `profile.total_xp`, streak, daily goal, companion, daily progress, achievements | Preserved as-is |
| "Continue" | `last_course_id = 'python-foundations'`; `last_lesson_id` = most recent completed lesson (or the next incomplete lesson if none exists) |
| Audio settings | Defaults inserted only if absent (`INSERT OR IGNORE`) |

Data preservation strategy in one line: **append-only**. No v1 table is dropped, no v1 row is deleted or overwritten (bonus ids are rewritten in place to keep the ledger semantics), and every new column has a default so old rows remain valid.

## 6. Migration test results

`bun tools/check-db.mjs` verifies the migration end to end using an in-memory SQLite database (`bun:sqlite`). It executes the actual statements extracted from `src/database/schema.ts`, so the test always exercises the real source of truth:

1. **Phase 1 - simulated v1 database**: creates the v1 tables, sets `user_version = 1`, and inserts realistic legacy user data (a lesson with `xp_earned = 40`, one completed question, legacy-format bonuses `lesson:l01-what-is-python` and `module:m1`, one achievement, streak 3, total XP 62).
2. **Phase 2 - v2 migration**: runs the v2 ALTER/CREATE/UPDATE/INSERT statements and sets `user_version = 2`.
3. **Phase 3 - verification**: asserts that
   - profile XP (62), streak (3) and achievements are preserved;
   - `last_course_id` = `python-foundations` and `last_lesson_id` = `l01-what-is-python` are backfilled;
   - `completed_lessons.course_id` and `completed_questions.course_id` are backfilled;
   - bonuses are re-scoped (`lesson:python-foundations:l01-what-is-python`, `module:python-foundations:m1`) with no stale legacy ids remaining;
   - `course_progress` for `python-foundations` is seeded with 40 XP from `SUM(xp_earned)`;
   - the five audio settings defaults exist.
4. **Phase 4 - repository-shaped queries**: inserts and reads rows in `lesson_attempts`, `exam_attempts`, `test_out_records` (including the composite-key upsert) and `active_sessions` (including the upsert), mirroring the queries the repository issues at runtime.

Result: **OK - v1 data preserved, v2 backfills correct, new tables and repository-shaped queries all execute cleanly.** The script exits non-zero on any failure.

## 7. Unresolved risks

- **On-device migration not yet observed.** The migration was verified with an in-memory SQLite engine, not against a real `codequest.db` produced by a v1 build on an Android device. The first launch on an existing install should be watched (progress intact, Home shows the continue card).
- **`course_progress` XP approximation.** The seeded per-course XP comes from lesson-level records only; question XP that was awarded without a lesson completion record, or rounding differences, can make it drift from `profile.total_xp`. It self-corrects going forward because all new XP writes update both totals.
- **One-way path.** Version 2 has no down-migration. A user who upgrades cannot be rolled back to a v1 build without losing the new tables (v1 data itself remains intact, since nothing was dropped).
- ** ALTER TABLE limitations.** SQLite cannot drop or modify columns in place; the migration therefore only adds columns. Any future column removal or type change will require a table-rebuild migration (create new, copy, drop old) - keep this in mind for version 3.
- **Damaged-database recreation.** The corrupt-file fallback recreates the database from scratch, which means a corrupted v2 file loses progress by design. This trade-off predates the redesign and is kept deliberately so the app never hard-crashes at startup.
- **Content-id dependency.** The backfills assume v1 question/lesson ids match the current content (they do, by design: ids were kept stable through the content migration). Any future id rename would need its own mapping migration.
