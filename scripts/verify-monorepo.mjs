#!/usr/bin/env node
/**
 * Kodumi monorepo verification.
 *
 * Implements the "Required Verification" checklist from the monorepo
 * requirements. Run with:  node scripts/verify-monorepo.mjs
 *
 * Exits with code 0 when every structural isolation check passes.
 * Build independence is verified separately:
 *   - Student App: EAS/GitHub Actions build from the repository root
 *   - Teacher Web: cd teacher-web && npm install && npm run build
 */

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
}

function readJson(path) {
  return JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
}

function walk(dir, extensions, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.expo') continue;
      out.push(...walk(full, extensions, base));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Required repository structure
// ---------------------------------------------------------------------------
const requiredPaths = [
  'src',
  'assets',
  'data',
  'app.json',
  'eas.json',
  'package.json',
  'package-lock.json',
  'teacher-web/src',
  'teacher-web/public',
  'teacher-web/package.json',
  'teacher-web/package-lock.json',
  'teacher-web/vite.config.ts',
  'supabase/migrations',
  'supabase/functions',
  'supabase/seed.sql',
  'supabase/config.toml',
  'scripts',
  'docs',
  '.easignore',
  '.env.example',
];
check(
  'Required repository structure present',
  requiredPaths.every((p) => existsSync(join(ROOT, p))),
  requiredPaths.filter((p) => !existsSync(join(ROOT, p))).join(', ') || 'all present',
);

// 1b. Expo Student App stays at the repository root (not moved)
check(
  'Expo Student App preserved at repository root',
  existsSync(join(ROOT, 'src/app')) && existsSync(join(ROOT, 'app.json')),
);

// ---------------------------------------------------------------------------
// 2. Strict project isolation
// ---------------------------------------------------------------------------
const studentApp = readJson('package.json');
const teacherWeb = readJson('teacher-web/package.json');

const studentHasWebDeps = Object.keys(studentApp.dependencies ?? {}).some((dep) =>
  ['vite', 'react-router-dom', 'antd', '@vitejs/plugin-react'].includes(dep),
);
check(
  'Student App has no Teacher Web dependencies',
  !studentHasWebDeps,
  studentHasWebDeps ? 'found web-only deps in root package.json' : 'clean',
);

const teacherHasExpoDeps = Object.keys(teacherWeb.dependencies ?? {})
  .concat(Object.keys(teacherWeb.devDependencies ?? {}))
  .some((dep) => dep.startsWith('expo') || dep === 'react-native');
check(
  'Teacher Web has no Expo dependencies',
  !teacherHasExpoDeps,
  teacherHasExpoDeps ? 'found expo deps in teacher-web/package.json' : 'clean',
);

// Cross-import scan: student app source must not touch the other components.
// npm client SDK packages such as `@supabase/supabase-js` are allowed; what is
// banned is importing source files from the teacher-web or supabase directories.
function extractSpecifiers(text) {
  const specifiers = [];
  const re = /(?:from|import)\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = re.exec(text))) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

function isCrossComponentImport(specifier) {
  if (specifier.startsWith('teacher-web/') || specifier.startsWith('supabase/')) return true;
  if (specifier.startsWith('.') && /(^|\.\.|\/)(teacher-web|supabase)\//.test(specifier)) return true;
  return false;
}

const studentFiles = walk(join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx']);
const badStudentImports = [];
for (const file of studentFiles) {
  const text = readFileSync(file, 'utf8');
  if (extractSpecifiers(text).some(isCrossComponentImport)) {
    badStudentImports.push(file.replace(ROOT + '/', ''));
  }
}
check(
  'No Teacher Web or Supabase source imports inside Student App source',
  badStudentImports.length === 0,
  badStudentImports.join(', ') || 'clean',
);

// Cross-import scan: teacher web must not import the Expo app source.
const teacherFiles = walk(join(ROOT, 'teacher-web', 'src'), ['.ts', '.tsx']);
const badTeacherImports = [];
for (const file of teacherFiles) {
  const text = readFileSync(file, 'utf8');
  const bad = extractSpecifiers(text).some(
    (spec) =>
      spec === 'expo' ||
      spec.startsWith('expo/') ||
      spec === 'react-native' ||
      (spec.startsWith('.') && /\.\.\/\.\.\/(src|app)(\/|$)/.test(spec)),
  );
  if (bad) {
    badTeacherImports.push(file.replace(ROOT + '/', ''));
  }
}
check(
  'No Student App or Expo imports inside Teacher Web source',
  badTeacherImports.length === 0,
  badTeacherImports.join(', ') || 'clean',
);

// Backend dev dependencies stay out of the Student App runtime.
const studentDeps = Object.keys(studentApp.dependencies ?? {});
check(
  'No Supabase CLI / backend dev dependencies in Student App runtime',
  !studentDeps.includes('supabase'),
  studentDeps.includes('@supabase/supabase-js')
    ? 'optional client lib @supabase/supabase-js allowed (client SDK, not CLI)'
    : 'no supabase client lib present',
);

// ---------------------------------------------------------------------------
// 3. EAS build isolation (.easignore)
// ---------------------------------------------------------------------------
const easignore = existsSync(join(ROOT, '.easignore'))
  ? readFileSync(join(ROOT, '.easignore'), 'utf8')
  : '';
const ignoresTeacherWeb = /^\/?teacher-web\b/m.test(easignore);
const ignoresSupabase = /^\/?supabase\b/m.test(easignore);
check('.easignore excludes /teacher-web', ignoresTeacherWeb);
check('.easignore excludes /supabase', ignoresSupabase);

// .easignore REPLACES .gitignore for EAS uploads - it must therefore be
// self-contained and carry the dependency rules (node_modules, .expo, ...).
const selfContained = /(^|\n)\s*node_modules\/?\s*(\r?\n|$)/.test(easignore);
check(
  '.easignore is self-contained (node_modules rule present)',
  selfContained,
  selfContained
    ? 'EAS CLI uses .easignore instead of .gitignore when present'
    : 'missing node_modules rule - EAS would upload dependencies',
);

// Critical Student App paths must NOT be excluded.
const criticalPaths = ['src', 'assets', 'data', 'app.json', 'eas.json', 'package.json'];
const wronglyIgnored = [];
for (const line of easignore.split('\n')) {
  const rule = line.trim().replace(/\/$/, '');
  if (!rule || rule.startsWith('#') || rule.startsWith('!')) continue;
  const bare = rule.replace(/^\//, '');
  if (criticalPaths.includes(bare)) wronglyIgnored.push(rule);
}
check(
  '.easignore does not exclude required Student App files',
  wronglyIgnored.length === 0,
  wronglyIgnored.join(', ') || 'clean',
);

// ---------------------------------------------------------------------------
// 4. Independent environment configuration
// ---------------------------------------------------------------------------
const rootEnv = existsSync(join(ROOT, '.env.example'))
  ? readFileSync(join(ROOT, '.env.example'), 'utf8')
  : '';
const webEnv = existsSync(join(ROOT, 'teacher-web', '.env.example'))
  ? readFileSync(join(ROOT, 'teacher-web', '.env.example'), 'utf8')
  : '';
const backendEnv = existsSync(join(ROOT, 'supabase', '.env.example'))
  ? readFileSync(join(ROOT, 'supabase', '.env.example'), 'utf8')
  : '';

check('Expo Student App .env.example exists', rootEnv.length > 0);
check('Teacher Web .env.example exists', webEnv.length > 0);
check('Supabase developer .env.example exists', backendEnv.length > 0);

const clientEnvHasSecret = [rootEnv, webEnv].some((env) =>
  /SERVICE_ROLE|SERVICE_ROLE_KEY|SECRET/i.test(env.replace(/^#[^\n]*$/gm, '')),
);
check(
  'Client env examples contain no secret keys',
  !clientEnvHasSecret,
  clientEnvHasSecret ? 'secret-like variable found in client env example' : 'public keys only',
);

const sameProjectRef =
  rootEnv.includes('EXPO_PUBLIC_SUPABASE_URL') && webEnv.includes('VITE_SUPABASE_URL');
check(
  'Both clients reference the same Supabase project via env config',
  sameProjectRef,
);

// ---------------------------------------------------------------------------
// 5. Documentation and per-component instructions
// ---------------------------------------------------------------------------
const docPaths = [
  'README.md',
  'docs/ARCHITECTURE.md',
  'docs/DEPLOYMENT.md',
  'docs/VERSIONING.md',
  'teacher-web/README.md',
  'supabase/README.md',
];
check(
  'Monorepo docs and per-component setup guides present',
  docPaths.every((p) => existsSync(join(ROOT, p))),
  docPaths.filter((p) => !existsSync(join(ROOT, p))).join(', ') || 'all present',
);

// ---------------------------------------------------------------------------
// 6. Independent versioning inputs
// ---------------------------------------------------------------------------
const appJson = readJson('app.json');
check(
  'Student App version source (app.json) present',
  Boolean(appJson?.expo?.version) && Boolean(appJson?.expo?.android?.package),
  `expo version ${appJson?.expo?.version ?? 'missing'}`,
);
check(
  'Teacher Web own version present',
  Boolean(teacherWeb?.version),
  `teacher-web version ${teacherWeb?.version ?? 'missing'}`,
);
const migrations = existsSync(join(ROOT, 'supabase', 'migrations'))
  ? readdirSync(join(ROOT, 'supabase', 'migrations')).filter((f) => f.endsWith('.sql'))
  : [];
check(
  'Supabase ordered migrations present',
  migrations.length > 0,
  migrations.join(', '),
);

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------
let failed = 0;
console.log('Kodumi monorepo verification');
console.log('='.repeat(60));
for (const result of results) {
  console.log(`[${result.ok ? 'PASS' : 'FAIL'}] ${result.name}`);
  if (result.detail) console.log(`       ${result.detail}`);
  if (!result.ok) failed += 1;
}
console.log('='.repeat(60));
console.log(`${results.length - failed}/${results.length} checks passed`);
if (failed > 0) {
  process.exit(1);
}
