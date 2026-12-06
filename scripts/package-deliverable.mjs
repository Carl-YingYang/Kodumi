#!/usr/bin/env node
/**
 * Kodumi deliverable packager.
 *
 * Produces ONE complete ZIP containing all three independent components
 * (Student App at root, Teacher Web, Supabase backend) plus docs and scripts,
 * while excluding local-only artifacts:
 *   .git, node_modules, generated native folders, build outputs, real .env files
 *
 * Usage:  node scripts/package-deliverable.mjs [output.zip]
 * Default output: kodumi-monorepo-deliverable.zip next to this repository.
 *
 * Uses `git archive` so the ZIP matches exactly the committed repository
 * content (tracked files only) - uncommitted local experiments are excluded
 * by design.
 */

import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const output = process.argv[2] || join(dirname(ROOT), 'kodumi-monorepo-deliverable.zip');

// Sanity: never package with uncommitted changes silently included.
const status = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf8' }).trim();
if (status) {
  console.warn('Warning: working tree has uncommitted changes; they will NOT be in the ZIP.');
  console.warn(status.split('\n').slice(0, 10).join('\n'));
}

execSync(`git archive --format=zip --output="${output}" HEAD`, { cwd: ROOT, stdio: 'inherit' });
console.log(`Deliverable written to: ${output}`);
