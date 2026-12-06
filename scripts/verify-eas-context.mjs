#!/usr/bin/env node
/**
 * EAS upload-context verification for the Kodumi monorepo.
 *
 * Simulates what `eas build` uploads from the repository root:
 *   1. candidate files = `git ls-files --cached --others --exclude-standard`
 *      (tracked files plus untracked files that are not git-ignored)
 *   2. `.easignore` rules applied to that candidate set. EAS CLI uses
 *      `.easignore` INSTEAD of `.gitignore` when the file exists, so the
 *      rules must be self-contained (they mirror `.gitignore` first).
 *
 * Asserts:
 *   - teacher-web/, supabase/, docs/, scripts/, tools/, .github/, .vscode/
 *     never enter the Student APK upload context
 *   - real environment files (.env / .env.*) are excluded, .env.example stays
 *   - build-time junk (node_modules, .expo, dist, ios, android) is excluded
 *   - every Student App requirement (src, assets, data, app.json, eas.json,
 *     package.json, bun.lock, ...) stays part of the upload
 *
 * Usage:  node scripts/verify-eas-context.mjs
 * Exit code 0 = upload context correct.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// Minimal gitignore-style pattern engine (comments, negation, dir-only,
// anchored patterns, *, **, ?, [class]). Good enough for verification.
// ---------------------------------------------------------------------------
function parseIgnoreFile(text) {
  const rules = [];
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine;
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    let negate = false;
    if (line.startsWith('!')) {
      negate = true;
      line = line.slice(1);
    }
    let dirOnly = false;
    if (line.endsWith('/')) {
      dirOnly = true;
      line = line.slice(0, -1);
    }
    let anchored = false;
    if (line.startsWith('/')) {
      anchored = true;
      line = line.slice(1);
    }
    // A pattern containing an inner slash is rooted at the ignore-file dir.
    if (!anchored && line.includes('/')) anchored = true;
    rules.push({ raw: rawLine.trim(), negate, dirOnly, pattern: line, anchored });
  }
  return rules;
}

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        let j = i + 2;
        if (glob[j] === '/') j += 1;
        re += '(?:[^/]+/)*';
        i = j - 1;
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if (c === '[') {
      const end = glob.indexOf(']', i);
      if (end === -1) {
        re += '\\[';
        continue;
      }
      const cls = glob.slice(i, end + 1);
      re += cls.startsWith('!') ? '[^' + cls.slice(2) + ']' : cls;
      i = end;
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp('^' + re + '$');
}

/**
 * Gitignore semantics for a FILE path:
 *  (a) the path itself matches the pattern, or
 *  (b) any proper ancestor directory of the path matches the pattern as a
 *      directory (ignoring a directory ignores everything below it).
 * Unanchored patterns can match at any depth; anchored patterns only at the
 * repository root. The last matching rule wins (negations included).
 */
function ruleMatchesPath(rule, path) {
  const segments = path.split('/');
  const patRe = globToRegExp(rule.pattern);

  // (a) file-level match
  if (!rule.dirOnly) {
    if (rule.anchored) {
      if (patRe.test(path)) return true;
    } else {
      for (let i = 0; i < segments.length; i++) {
        if (patRe.test(segments.slice(i).join('/'))) return true;
      }
    }
  }

  // (b) ancestor-directory match
  for (let len = 1; len < segments.length; len++) {
    const dirSegs = segments.slice(0, len);
    if (rule.anchored) {
      if (patRe.test(dirSegs.join('/'))) return true;
    } else {
      for (let i = 0; i < dirSegs.length; i++) {
        if (patRe.test(dirSegs.slice(i).join('/'))) return true;
      }
    }
  }
  return false;
}

function isIgnored(rules, path) {
  let ignored = false;
  for (const rule of rules) {
    if (ruleMatchesPath(rule, path)) ignored = !rule.negate;
  }
  return ignored;
}

// ---------------------------------------------------------------------------
// Run verification
// ---------------------------------------------------------------------------
const failures = [];

function check(name, ok, detail = '') {
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}`);
  if (detail) console.log(`       ${detail}`);
  if (!ok) failures.push(name);
}

const easignorePath = join(ROOT, '.easignore');
if (!existsSync(easignorePath)) {
  console.error('FAIL: .easignore not found at repository root');
  process.exit(1);
}
const rules = parseIgnoreFile(readFileSync(easignorePath, 'utf8'));
console.log(`Loaded ${rules.length} rules from .easignore\n`);

// -- 1. Probe paths: excluded regardless of what exists on disk -------------
const mustBeExcluded = [
  'teacher-web/src/App.tsx',
  'teacher-web/package.json',
  'teacher-web/node_modules/vite/index.js',
  'supabase/migrations/00001_initial_schema.sql',
  'supabase/functions/health/index.ts',
  'supabase/seed.sql',
  'supabase/.env',
  'docs/DEPLOYMENT.md',
  'scripts/verify-monorepo.mjs',
  'tools/validate-content.mjs',
  '.github/workflows/build-apk.yml',
  '.vscode/settings.json',
  '.env',
  '.env.local',
  'node_modules/react/index.js',
  '.expo/README.md',
  'dist/index.js',
  'ios/App/AppDelegate.swift',
  'android/app/build.gradle',
  'web-build/export.json',
  'sub/dir/dev.log',
  'debug.log',
];
const wrongKept = mustBeExcluded.filter((p) => !isIgnored(rules, p));
check(
  'Monorepo folders / build junk / real env files are excluded from upload',
  wrongKept.length === 0,
  wrongKept.length === 0
    ? `${mustBeExcluded.length} probe paths ignored`
    : `NOT ignored: ${wrongKept.join(', ')}`,
);

// -- 2. Probe paths: must stay in the upload --------------------------------
const mustBeIncluded = [
  'src/App.tsx',
  'src/features/learning/registry.ts',
  'src/assets/sprites.ts',
  'assets/images/icon.png',
  'data/courses/catalog.json',
  'data/courses/python-foundations.json',
  'app.json',
  'eas.json',
  'package.json',
  'package-lock.json',
  'bun.lock',
  'tsconfig.json',
  'eslint.config.js',
  '.env.example',
];
const wrongIgnored = mustBeIncluded.filter((p) => isIgnored(rules, p));
check(
  'Student App source, assets, data and config stay part of the upload',
  wrongIgnored.length === 0,
  wrongIgnored.length === 0
    ? `${mustBeIncluded.length} probe paths kept`
    : `WRONGLY ignored: ${wrongIgnored.join(', ')}`,
);

// -- 3. Real repository content --------------------------------------------
const candidates = execFileSync(
  'git',
  ['ls-files', '--cached', '--others', '--exclude-standard'],
  { cwd: ROOT, encoding: 'utf8' },
)
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);

const kept = [];
const dropped = [];
for (const file of candidates) {
  if (isIgnored(rules, file)) dropped.push(file);
  else kept.push(file);
}
check(
  'Real upload set computed from the repository',
  candidates.length > 0,
  `${candidates.length} candidate files: ${kept.length} uploaded, ${dropped.length} dropped`,
);

const leakPrefixes = ['teacher-web/', 'supabase/', 'docs/', 'scripts/', 'tools/', '.github/', '.vscode/'];
const leaks = kept.filter((f) => leakPrefixes.some((prefix) => f.startsWith(prefix)));
check(
  'No monorepo component leaks into the actual upload set',
  leaks.length === 0,
  leaks.length === 0 ? 'clean' : `leaked: ${leaks.slice(0, 10).join(', ')}`,
);

const envLeaks = kept.filter((f) => f.split('/').pop().startsWith('.env') && f !== '.env.example');
check(
  'No real env file leaks into the actual upload set',
  envLeaks.length === 0,
  envLeaks.length === 0 ? 'clean (only .env.example, when present)' : `leaked: ${envLeaks.join(', ')}`,
);

const requiredRootFiles = [
  'app.json',
  'eas.json',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'eslint.config.js',
];
const droppedRequired = requiredRootFiles.filter((f) => candidates.includes(f) && isIgnored(rules, f));
check(
  'Required root files survive the ignore rules',
  droppedRequired.length === 0,
  droppedRequired.length === 0 ? 'all kept' : `dropped: ${droppedRequired.join(', ')}`,
);

for (const prefix of ['src/', 'assets/', 'data/']) {
  const count = kept.filter((f) => f.startsWith(prefix)).length;
  check(`Upload keeps Student App files under ${prefix}`, count > 0, `${count} files kept`);
}

console.log('\nSample of dropped files (first 12):');
for (const f of dropped.slice(0, 12)) console.log(`  - ${f}`);
console.log(`\nUpload context: ${kept.length} files would be uploaded by eas build.`);

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) FAILED`);
  process.exit(1);
}
console.log('EAS upload context OK.');
