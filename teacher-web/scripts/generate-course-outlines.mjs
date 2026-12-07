#!/usr/bin/env node
/**
 * Generates teacher-web/src/lib/courseOutlines.ts from the bundled course
 * JSON files in /data/courses so the instructor web can offer real
 * unit/lesson pickers when creating assignments - without importing mobile
 * sources (the repo isolation rule).
 *
 * Run manually from the repo root:
 *   node teacher-web/scripts/generate-course-outlines.mjs
 *
 * The generated file is committed. Re-run this script whenever bundled
 * course content changes.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..', '..');
const dataDir = join(repoRoot, 'data', 'courses');
const outFile = resolve(__dirname, '..', 'src', 'lib', 'courseOutlines.ts');

const catalogPath = join(dataDir, 'catalog.json');
if (!existsSync(catalogPath)) {
  console.error(`catalog not found: ${catalogPath}`);
  process.exit(1);
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));

const outlines = [];
for (const entry of catalog) {
  if (!entry.available) continue;
  const coursePath = join(dataDir, `${entry.id}.json`);
  if (!existsSync(coursePath)) {
    console.warn(`skip (no content file): ${entry.id}`);
    continue;
  }
  const course = JSON.parse(readFileSync(coursePath, 'utf8'));
  outlines.push({
    id: course.id,
    title: course.title,
    language: course.language,
    units: course.modules.map((mod) => ({
      id: mod.id,
      title: mod.title,
      lessons: mod.lessons.map((lessonId) => {
        const lesson = course.lessons.find((l) => l.id === lessonId);
        return {
          id: lessonId,
          title: lesson?.title ?? lessonId,
          questionCount: lesson?.questions?.length ?? 0,
        };
      }),
      unitTest: mod.exam
        ? { id: `module:${course.id}:${mod.id}`, title: `${mod.title} test`, questionCount: mod.exam.questionCount }
        : null,
    })),
    finalTest: course.courseExam
      ? { id: `course:${course.id}`, title: `${course.title} final test`, questionCount: course.courseExam.questionCount }
      : null,
  });
}

const banner = `/**
 * GENERATED FILE - do not edit by hand.
 * Source of truth: /data/courses/*.json
 * Regenerate: node teacher-web/scripts/generate-course-outlines.mjs
 *
 * Unit/lesson outlines of the bundled catalog courses so the instructor web
 * can build assignment pickers with real titles (never typed internal ids).
 */
`;

const body = `${banner}
export interface OutlineLesson {
  id: string;
  title: string;
  questionCount: number;
}

export interface OutlineUnit {
  id: string;
  title: string;
  lessons: OutlineLesson[];
  /** Unit test target (already formatted as an exam id). */
  unitTest: { id: string; title: string; questionCount: number } | null;
}

export interface CourseOutline {
  id: string;
  title: string;
  language: string;
  units: OutlineUnit[];
  /** Final test target (already formatted as an exam id). */
  finalTest: { id: string; title: string; questionCount: number } | null;
}

export const COURSE_OUTLINES: CourseOutline[] = ${JSON.stringify(outlines, null, 2)};

export function courseOutlineFor(courseId: string): CourseOutline | undefined {
  return COURSE_OUTLINES.find((c) => c.id === courseId);
}
`;

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, body, 'utf8');
console.log(`Wrote ${outFile} (${outlines.length} course outlines)`);
