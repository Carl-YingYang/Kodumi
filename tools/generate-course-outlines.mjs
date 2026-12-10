#!/usr/bin/env node
/**
 * Generates data/courses/courseOutlines.json from the bundled course JSON
 * files. The outlines are the lightweight, eagerly-loaded mirror used by the
 * registry for metadata-only progress math (no full course content needed at
 * startup). Run after adding or editing any course JSON:
 *
 *   node tools/generate-course-outlines.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');
const outFile = join(coursesDir, 'courseOutlines.json');

const outlines = {};
for (const name of readdirSync(coursesDir).sort()) {
  if (!name.endsWith('.json') || name === 'catalog.json' || name === 'courseOutlines.json') continue;
  const course = JSON.parse(readFileSync(join(coursesDir, name), 'utf8'));
  if (!course.id || !Array.isArray(course.modules) || !Array.isArray(course.lessons)) continue;
  outlines[course.id] = {
    lessonCount: course.lessons.length,
    modules: course.modules.map((m) => ({ id: m.id, lessons: [...m.lessons] })),
  };
}

writeFileSync(outFile, JSON.stringify(outlines, null, 2) + '\n', 'utf8');
console.log(`Wrote ${Object.keys(outlines).length} course outlines -> ${outFile}`);
for (const [id, o] of Object.entries(outlines)) {
  console.log(`  ${id}: ${o.lessonCount} lessons, ${o.modules.length} modules`);
}
