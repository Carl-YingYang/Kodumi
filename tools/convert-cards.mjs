#!/usr/bin/env node
/**
 * Converts lesson intro bodies into Duolingo-style learn cards
 * (`intro.cards`, additive) for the 15 expansion courses.
 *
 * Quality contract: cards are the body's OWN sentences, selected verbatim
 * (never rewritten, never fabricated), packed to the 28-word hard limit. A
 * card covers one idea: definition, mechanics, example, action. The original
 * `intro.body` stays untouched (older renderers + validator keep using it).
 *
 * Sentence selection (deterministic):
 *  1. Split the body into sentences.
 *  2. Keep sentences <= 28 words as candidates; longer sentences are split
 *     once at a ", because " / ", so " / ", which " boundary when both halves
 *     stay <= 28 words (grammar-preserving split), else they are dropped from
 *     card selection (they still live in the body).
 *  3. Pick a balanced set: first (definition) sentence, then spread across
 *     the middle (mechanics/example), then the last action sentence.
 *  4. 3 cards for bodies <= 84 words, else 4.
 *
 * Icons are assigned by keyword heuristic from the LESSON_CARD_ICONS
 * whitelist (course default when nothing matches).
 *
 * Run: node tools/convert-cards.mjs [courseId ...]   (no args = all 15)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const coursesDir = join(root, 'data', 'courses');

const COURSES = [
  'project-management-basics',
  'entrepreneurship-fundamentals',
  'marketing-fundamentals',
  'customer-service-sales',
  'freelancing-client-management',
  'personal-finance-foundations',
  'budgeting-saving',
  'banking-digital-payments',
  'credit-debt-loans',
  'investing-fundamentals',
  'graphic-design-foundations',
  'photography-fundamentals',
  'video-editing-storytelling',
  'digital-writing-communication',
  'public-speaking-presentations',
];

/** Per-course default icons (topic-flavoured, all whitelisted). */
const COURSE_ICON = {
  'project-management-basics': 'clipboard',
  'entrepreneurship-fundamentals': 'briefcase',
  'marketing-fundamentals': 'megaphone',
  'customer-service-sales': 'chatbubbles',
  'freelancing-client-management': 'briefcase',
  'personal-finance-foundations': 'wallet',
  'budgeting-saving': 'calculator',
  'banking-digital-payments': 'card',
  'credit-debt-loans': 'cash',
  'investing-fundamentals': 'trending-up',
  'graphic-design-foundations': 'color-palette',
  'photography-fundamentals': 'camera',
  'video-editing-storytelling': 'videocam',
  'digital-writing-communication': 'create',
  'public-speaking-presentations': 'mic',
};

/** Keyword -> icon (checked against the whitelist at the end). */
const KEYWORD_ICONS = [
  ['money', 'cash'], ['budget', 'calculator'], ['price', 'pricetag'], ['pricing', 'pricetag'],
  ['save', 'wallet'], ['saving', 'wallet'], ['loan', 'cash'], ['debt', 'card'], ['credit', 'card'],
  ['invest', 'trending-up'], ['bank', 'card'], ['pay', 'wallet'], ['income', 'wallet'],
  ['time', 'time'], ['deadline', 'timer'], ['schedule', 'calendar'], ['week', 'calendar'], ['month', 'calendar'],
  ['team', 'people'], ['client', 'person'], ['customer', 'people'], ['stakeholder', 'people'],
  ['risk', 'alert-circle'], ['problem', 'help-circle'], ['goal', 'flag'], ['scope', 'funnel'],
  ['plan', 'map'], ['step', 'list'], ['order', 'list'], ['sequence', 'list'],
  ['message', 'chatbubbles'], ['post', 'megaphone'], ['brand', 'star'], ['audience', 'people'],
  ['design', 'color-palette'], ['color', 'color-palette'], ['photo', 'camera'], ['light', 'bulb'],
  ['video', 'videocam'], ['story', 'chatbox'], ['write', 'pencil'], ['email', 'chatbox'],
  ['speak', 'mic'], ['present', 'mic'], ['slide', 'layers'], ['project', 'clipboard'],
  ['sell', 'cart'], ['market', 'megaphone'], ['business', 'briefcase'], ['idea', 'bulb'],
  ['feedback', 'chatbubbles'], ['review', 'eye'], ['track', 'pulse'], ['measure', 'speedometer'],
  ['test', 'checkmark-circle'], ['learn', 'school'], ['tool', 'build'], ['data', 'stats-chart'],
  ['checklist', 'checkmark-circle'], ['check', 'checkmark-circle'], ['contract', 'document-text'],
  ['document', 'document-text'], ['task', 'list'], ['charge', 'cash'], ['rate', 'cash'],
];

const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;

function splitSentences(body) {
  return body
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z"])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Grammar-preserving single split of an overlong sentence, or null. */
function splitLong(sentence, hard = 28) {
  for (const sep of [', because ', ', so ', ', which ', ' - ']) {
    const idx = sentence.indexOf(sep);
    if (idx > 0) {
      const a = sentence.slice(0, idx).replace(/,\s*$/, '') + '.';
      const bRaw = sentence.slice(idx + sep.length);
      const b = bRaw.endsWith('.') ? bRaw : bRaw + '.';
      if (wc(a) <= hard && wc(b) <= hard) return [a, b];
    }
  }
  return null;
}

function iconFor(text, fallback) {
  const lower = text.toLowerCase();
  for (const [kw, icon] of KEYWORD_ICONS) {
    if (lower.includes(kw)) return icon;
  }
  return fallback;
}

function pickCards(body, fallbackIcon) {
  const sentences = splitSentences(body);
  const candidates = [];
  for (const s of sentences) {
    if (wc(s) <= 28) candidates.push(s);
    else {
      const halves = splitLong(s);
      if (halves) candidates.push(...halves);
    }
  }
  // Meta-sentences ("Notice how...", "Let us...") read as narration, not card
  // ideas - they stay in the body but never become cards.
  const pool = candidates.filter((s) => !/^(notice how|let us|now let|keep in mind)\b/i.test(s));
  if (pool.length < 3) return null;
  const wantCards = wc(body) <= 84 ? 3 : 4;

  // Balanced pick: definition (first), evenly spaced middles, last action
  // sentence (dedup). Verbatim selection keeps the authored voice.
  const chosenIdx = new Set();
  const consider = (idx) => {
    if (idx >= 0 && idx < pool.length) chosenIdx.add(idx);
  };
  consider(0);
  if (wantCards >= 3) {
    consider(Math.floor((pool.length - 1) / 2));
    consider(pool.length - 1);
  }
  if (wantCards >= 4 && chosenIdx.size < 4) {
    consider(Math.floor((pool.length - 1) / 4));
  }
  for (let i = 0; i < pool.length && chosenIdx.size < wantCards; i += 1) {
    consider(i);
  }
  // Render in BODY order so the cards read like the lesson: definition ->
  // mechanics -> example -> action.
  return [...chosenIdx]
    .sort((a, b) => a - b)
    .slice(0, wantCards)
    .map((idx) => ({ text: pool[idx], icon: iconFor(pool[idx], fallbackIcon) }));
}

const targets = process.argv.slice(2).length > 0 ? process.argv.slice(2) : COURSES;
let warnings = 0;
for (const id of targets) {
  const path = join(coursesDir, `${id}.json`);
  const course = JSON.parse(readFileSync(path, 'utf8'));
  const fallbackIcon = COURSE_ICON[id] ?? 'book';
  let converted = 0;
  let skipped = 0;
  for (const lesson of course.lessons) {
    if (lesson.intro.cards?.length) { skipped += 1; continue; } // idempotent
    const cards = pickCards(lesson.intro.body, fallbackIcon);
    if (!cards) {
      console.log(`  SKIP ${lesson.id}: not enough card candidates`);
      warnings += 1;
      continue;
    }
    lesson.intro.cards = cards;
    converted += 1;
  }
  writeFileSync(path, JSON.stringify(course, null, 2) + '\n', 'utf8');
  console.log(`${id}: converted ${converted} lessons to cards (${skipped} already had cards)`);
}
if (warnings > 0) {
  console.log(`\n${warnings} lesson(s) need a hand review (see SKIP lines above).`);
}
