// PROTOTYPE DATA, replace with backend later.
//
// Single source of truth for ALL 20 Kodumi companions (the Companion tab,
// Chests, Companion Market and Collection all read from here - no duplicate
// catalogs). Pixel art (grids + palettes) lives in `sprites.ts`, keyed by
// companion id; the shared face library lives in `expressions.ts`.
//
// Ranks: Common 6 / Uncommon 5 / Rare 4 / Epic 2 / Legendary 2 / Mythic 1.
// Perk numbers per companion are validated against the rank budgets and the
// global caps in `power.ts` at dev time (see `validateCatalog`).
import { COMPANION_BASE_VALUE, type ChestId } from '@/features/market/economy/constants';
import { COMPANION_VOICES } from '@/features/companions/sound/voices';

// ---------------------------------------------------------------------------
// Rarity
// ---------------------------------------------------------------------------

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

/** 1-6 star pips per rarity (accessibility: rarity is never color-only). */
export const RARITY_PIPS: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
  mythic: 6,
};

/** Ranks that may appear as milestone unlocks (never Legendary/Mythic). */
export const MILESTONE_RARITIES: Rarity[] = ['common', 'uncommon', 'rare', 'epic'];

// ---------------------------------------------------------------------------
// Perks & skills
// ---------------------------------------------------------------------------

/**
 * Power perk of one companion. Only the ONE equipped companion's perk applies
 * (no stacking) and every value is clamped by the caps in `power.ts`.
 */
export interface CompanionPerk {
  /** Bonus % to lesson Inkbits. */
  inkbitsPct: number;
  /** Bonus % to lesson XP. */
  xpPct: number;
  /** Market tax reduced by this many percentage points (floor applies). */
  taxReductionPts: number;
  /** Chest price discount % (capped globally). */
  chestDiscountPct: number;
}

/** Skill card. Prototype: descriptive only, not functional. */
export interface CompanionSkill {
  name: string;
  description: string;
  /** Human readable cooldown ("always", "1 per day", "1 per week", ...). */
  cooldown: string;
}

// ---------------------------------------------------------------------------
// How a companion is obtained
// ---------------------------------------------------------------------------

export type ObtainSource =
  /** Owned from the very start (Kodumi). */
  | { type: 'starter' }
  /** Reachable by playing: claim from the Companion tab when progress suffices. */
  | { type: 'milestone'; milestoneId: string; hint: string }
  /** Drops from chests (odds live in the economy constants). */
  | { type: 'chest'; chests: ChestId[] };

// ---------------------------------------------------------------------------
// Catalog entry
// ---------------------------------------------------------------------------

export interface CompanionEntry {
  id: string;
  name: string;
  /** Short species label ("Squid", "Kitten", ...). */
  species: string;
  rarity: Rarity;
  /** One short personality line. */
  blurb: string;
  /** Key into the sprite palettes/grids in `sprites.ts` (same as `id`). */
  spriteKey: string;
  /** Top-left of the shared 12x8 face overlay on the 32x32 body grid. */
  faceAnchor: { x: number; y: number };
  /** Shared face library eye variant so faces are not identical. */
  eyeStyle: 'round' | 'tall';
  /** Small charm described on the detail view (visual charm is in the art). */
  accessory: string;
  /** Key into COMPANION_VOICES (sound/voices.ts) - this species' cry. */
  voice: string;
  perk: CompanionPerk;
  skills: CompanionSkill[];
  obtain: ObtainSource[];
  /** Mythic: account-bound, cannot be listed or quick-sold. */
  bound: boolean;
}

// ---------------------------------------------------------------------------
// The roster (20)
// ---------------------------------------------------------------------------

const NO_PERK: CompanionPerk = { inkbitsPct: 0, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 };

export const COMPANION_CATALOG: CompanionEntry[] = [
  // ---------------- Common (6) - no numeric perk, one cosmetic skill --------
  {
    id: 'kodumi',
    name: 'Kodumi',
    species: 'Squid',
    rarity: 'common',
    blurb: 'The original ink squire. Curious, friendly and a little goofy.',
    spriteKey: 'kodumi',
    faceAnchor: { x: 10, y: 14 },
    eyeStyle: 'tall',
    accessory: 'Wizard hat',
    voice: 'kodumi',
    perk: NO_PERK,
    skills: [{ name: 'Ink Splash Cheer', description: 'A little ink-splash cheer during lessons.', cooldown: 'always' }],
    obtain: [{ type: 'starter' }, { type: 'chest', chests: ['wooden', 'silver', 'golden'] }],
    bound: false,
  },
  {
    id: 'bytecat',
    name: 'Bytecat',
    species: 'Kitten',
    rarity: 'common',
    blurb: 'Purrs in 8-bit and naps in buffers.',
    spriteKey: 'bytecat',
    faceAnchor: { x: 10, y: 15 },
    eyeStyle: 'round',
    accessory: 'Notched pixel ear',
    voice: 'bytecat',
    perk: NO_PERK,
    skills: [{ name: 'Purr Applause', description: 'A cozy purring round of applause.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'lessons-1', hint: 'Complete 1 lesson' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'loopy',
    name: 'Loopy',
    species: 'Snail',
    rarity: 'common',
    blurb: 'Never in a rush, always on schedule.',
    spriteKey: 'loopy',
    faceAnchor: { x: 7, y: 21 },
    eyeStyle: 'round',
    accessory: 'Spiral shell',
    voice: 'loopy',
    perk: NO_PERK,
    skills: [{ name: 'Slow Clap', description: 'An encouraging, very slow clap.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'lessons-5', hint: 'Complete 5 lessons' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'nibble',
    name: 'Nibble',
    species: 'Mouse',
    rarity: 'common',
    blurb: 'Snacks on spare semicolons.',
    spriteKey: 'nibble',
    faceAnchor: { x: 11, y: 14 },
    eyeStyle: 'round',
    accessory: 'Cursor-arrow tail',
    voice: 'nibble',
    perk: NO_PERK,
    skills: [{ name: 'Squeak Cheer', description: 'One loud, tiny squeak of support.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'streak-3', hint: 'Reach a 3-day streak' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'pip',
    name: 'Pip',
    species: 'Chick',
    rarity: 'common',
    blurb: 'Hatched from an egg labeled {} - it just fits.',
    spriteKey: 'pip',
    faceAnchor: { x: 10, y: 11 },
    eyeStyle: 'round',
    accessory: '{} eggshell',
    voice: 'pip',
    perk: NO_PERK,
    skills: [{ name: 'Peep Chorus', description: 'A cheerful chorus of tiny peeps.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'units-1', hint: 'Finish any first unit' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'bugsy',
    name: 'Bugsy',
    species: 'Ladybug',
    rarity: 'common',
    blurb: 'Finds every bug before it finds you.',
    spriteKey: 'bugsy',
    faceAnchor: { x: 10, y: 13 },
    eyeStyle: 'round',
    accessory: 'Antenna bow',
    voice: 'bugsy',
    perk: NO_PERK,
    skills: [{ name: 'Ladybug Wave', description: 'A friendly antennae wiggle hello.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'lessons-10', hint: 'Complete 10 lessons' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },

  // ---------------- Uncommon (5) - 3-4% budget -----------------------------
  {
    id: 'syntax-fox',
    name: 'Syntax Fox',
    species: 'Fox',
    rarity: 'uncommon',
    blurb: 'Tail always curled like a well-formed bracket.',
    spriteKey: 'syntax-fox',
    faceAnchor: { x: 10, y: 13 },
    eyeStyle: 'tall',
    accessory: 'Bracket tail tip',
    voice: 'syntax-fox',
    perk: { inkbitsPct: 3, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Comment Cheer', description: 'A quiet, well-formatted cheer.', cooldown: 'always' }],
    obtain: [
      { type: 'milestone', milestoneId: 'python-m2', hint: 'Finish Python Foundations Unit 2' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'stack-turtle',
    name: 'Stack Turtle',
    species: 'Turtle',
    rarity: 'uncommon',
    blurb: 'Carries a neatly stacked shell. No overflow yet.',
    spriteKey: 'stack-turtle',
    faceAnchor: { x: 4, y: 19 },
    eyeStyle: 'round',
    accessory: 'Stacked-block shell',
    voice: 'stack-turtle',
    perk: { inkbitsPct: 2, xpPct: 2, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [],
    obtain: [
      { type: 'milestone', milestoneId: 'streak-7', hint: 'Reach a 7-day streak' },
      { type: 'chest', chests: ['wooden', 'silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'cache-hedgehog',
    name: 'Cache Hedgehog',
    species: 'Hedgehog',
    rarity: 'uncommon',
    blurb: 'Stores tiny glowing bits in its spikes, just in case.',
    spriteKey: 'cache-hedgehog',
    faceAnchor: { x: 11, y: 16 },
    eyeStyle: 'round',
    accessory: 'Glowing spike bits',
    voice: 'cache-hedgehog',
    perk: { inkbitsPct: 4, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [],
    obtain: [
      { type: 'milestone', milestoneId: 'lessons-25', hint: 'Complete 25 lessons' },
      { type: 'chest', chests: ['silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'boolean-bat',
    name: 'Boolean Bat',
    species: 'Bat',
    rarity: 'uncommon',
    blurb: 'One wing light, one wing dark - true and false in flight.',
    spriteKey: 'boolean-bat',
    faceAnchor: { x: 10, y: 13 },
    eyeStyle: 'round',
    accessory: 'True/false wings',
    voice: 'boolean-bat',
    perk: { inkbitsPct: 0, xpPct: 4, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [],
    obtain: [
      { type: 'milestone', milestoneId: 'units-2', hint: 'Finish any 2 units' },
      { type: 'chest', chests: ['silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'array-axolotl',
    name: 'Array Axolotl',
    species: 'Axolotl',
    rarity: 'uncommon',
    blurb: 'Three gill segments, indexed from zero.',
    spriteKey: 'array-axolotl',
    faceAnchor: { x: 11, y: 15 },
    eyeStyle: 'round',
    accessory: 'Three gill fronds',
    voice: 'array-axolotl',
    perk: { inkbitsPct: 3, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [],
    obtain: [
      { type: 'milestone', milestoneId: 'start-ai', hint: 'Start an AI course' },
      { type: 'chest', chests: ['silver', 'golden'] },
    ],
    bound: false,
  },

  // ---------------- Rare (4) - 6-8% budget + one skill ---------------------
  {
    id: 'debug-panda',
    name: 'Debug Panda',
    species: 'Panda',
    rarity: 'rare',
    blurb: 'Inspecting the world one magnified bug at a time.',
    spriteKey: 'debug-panda',
    faceAnchor: { x: 10, y: 14 },
    eyeStyle: 'round',
    accessory: 'Magnifying glass',
    voice: 'debug-panda',
    perk: { inkbitsPct: 6, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Hint Spark', description: 'One free hint per day, gently sparked.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'python-course', hint: 'Finish Python Foundations' },
      { type: 'chest', chests: ['silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'recursion-owl',
    name: 'Recursion Owl',
    species: 'Owl',
    rarity: 'rare',
    blurb: 'A wise owl with a smaller owl on its belly. And so on.',
    spriteKey: 'recursion-owl',
    faceAnchor: { x: 11, y: 11 },
    eyeStyle: 'tall',
    accessory: 'Nested owl belly',
    voice: 'recursion-owl',
    perk: { inkbitsPct: 4, xpPct: 4, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Hint Spark', description: 'One free hint per day, hooted softly.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'lessons-50', hint: 'Complete 50 lessons' },
      { type: 'chest', chests: ['golden'] },
    ],
    bound: false,
  },
  {
    id: 'cloud-whale',
    name: 'Cloud Whale',
    species: 'Whale',
    rarity: 'rare',
    blurb: 'Spouts tiny clouds and floats through big ideas.',
    spriteKey: 'cloud-whale',
    faceAnchor: { x: 10, y: 17 },
    eyeStyle: 'round',
    accessory: 'Cloud spout',
    voice: 'cloud-whale',
    perk: { inkbitsPct: 8, xpPct: 0, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Hint Spark', description: 'One free hint per day, blown ashore.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'ai-unit', hint: 'Finish an AI Foundations unit' },
      { type: 'chest', chests: ['silver', 'golden'] },
    ],
    bound: false,
  },
  {
    id: 'regex-raccoon',
    name: 'Regex Raccoon',
    species: 'Raccoon',
    rarity: 'rare',
    blurb: 'Matches anything. Wearing a hoodie with a * charm.',
    spriteKey: 'regex-raccoon',
    faceAnchor: { x: 11, y: 14 },
    eyeStyle: 'round',
    accessory: 'Hoodie + * charm',
    voice: 'regex-raccoon',
    perk: { inkbitsPct: 2, xpPct: 6, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Hint Spark', description: 'One free hint per day, pattern-matched.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'streak-14', hint: 'Reach a 14-day streak' },
      { type: 'chest', chests: ['golden'] },
    ],
    bound: false,
  },

  // ---------------- Epic (2) - 10-13% + one strong skill -------------------
  {
    id: 'compile-dragon',
    name: 'Compile Dragon',
    species: 'Dragon',
    rarity: 'epic',
    blurb: 'Breathes little flame brackets that always close.',
    spriteKey: 'compile-dragon',
    faceAnchor: { x: 10, y: 12 },
    eyeStyle: 'tall',
    accessory: 'Flame brackets',
    voice: 'compile-dragon',
    perk: { inkbitsPct: 10, xpPct: 3, taxReductionPts: 0, chestDiscountPct: 0 },
    skills: [{ name: 'Second Wind', description: 'Retry a failed exercise once per day.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'courses-2', hint: 'Finish 2 full courses' },
      { type: 'chest', chests: ['golden'] },
    ],
    bound: false,
  },
  {
    id: 'kernel-kitsune',
    name: 'Kernel Kitsune',
    species: 'Fox spirit',
    rarity: 'epic',
    blurb: 'Two tails, floating code orbs, zero kernel panics.',
    spriteKey: 'kernel-kitsune',
    faceAnchor: { x: 10, y: 15 },
    eyeStyle: 'tall',
    accessory: 'Floating code orbs',
    voice: 'kernel-kitsune',
    perk: { inkbitsPct: 8, xpPct: 5, taxReductionPts: 2, chestDiscountPct: 0 },
    skills: [{ name: 'Second Wind', description: 'Retry a failed exercise once per day.', cooldown: '1 per day' }],
    obtain: [
      { type: 'milestone', milestoneId: 'streak-30', hint: 'Reach a 30-day streak' },
      { type: 'chest', chests: ['golden'] },
    ],
    bound: false,
  },

  // ---------------- Legendary (2) - 15-18% + utility -----------------------
  {
    id: 'commit-phoenix',
    name: 'Commit Phoenix',
    species: 'Phoenix',
    rarity: 'legendary',
    blurb: 'Every push is a fresh hatch. Ember sparkles included.',
    spriteKey: 'commit-phoenix',
    faceAnchor: { x: 10, y: 13 },
    eyeStyle: 'tall',
    accessory: 'Rebirth feathers',
    voice: 'commit-phoenix',
    perk: { inkbitsPct: 15, xpPct: 12, taxReductionPts: 0, chestDiscountPct: 5 },
    skills: [{ name: 'Streak Shield', description: 'Protects your streak once per week.', cooldown: '1 per week' }],
    obtain: [{ type: 'chest', chests: ['golden', 'legendary'] }],
    bound: false,
  },
  {
    id: 'root-stag',
    name: 'Root Stag',
    species: 'Stag',
    rarity: 'legendary',
    blurb: 'A celestial stag crowned with branching star-trees.',
    spriteKey: 'root-stag',
    faceAnchor: { x: 11, y: 17 },
    eyeStyle: 'round',
    accessory: 'Branching antlers',
    voice: 'root-stag',
    perk: { inkbitsPct: 18, xpPct: 10, taxReductionPts: 0, chestDiscountPct: 5 },
    skills: [{ name: 'Streak Shield', description: 'Protects your streak once per week.', cooldown: '1 per week' }],
    obtain: [{ type: 'chest', chests: ['golden', 'legendary'] }],
    bound: false,
  },

  // ---------------- Mythic (1) - strongest, account-bound ------------------
  {
    id: 'nebulumi',
    name: 'Nebulumi',
    species: 'Cosmic Squid',
    rarity: 'mythic',
    blurb: "Kodumi's cosmic evolution: constellation hat, starry ink, orbiting stars.",
    spriteKey: 'nebulumi',
    faceAnchor: { x: 10, y: 15 },
    eyeStyle: 'tall',
    accessory: 'Constellation hat',
    voice: 'nebulumi',
    perk: { inkbitsPct: 25, xpPct: 20, taxReductionPts: 4, chestDiscountPct: 10 },
    skills: [
      { name: 'Streak Shield', description: 'Protects your streak - recharges faster for Nebulumi.', cooldown: '1 per 3 days' },
      { name: 'Golden Ink', description: 'A small chance to double a lesson\u2019s Inkbits reward.', cooldown: '1 per day' },
    ],
    obtain: [{ type: 'chest', chests: ['legendary'] }],
    bound: true,
  },
];

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

/** The starter companion every account owns by default. */
export const STARTER_COMPANION_ID = 'kodumi';

export function getCatalogCompanion(id: string): CompanionEntry | undefined {
  return COMPANION_CATALOG.find((c) => c.id === id);
}

export function companionsOfRarity(rarity: Rarity): CompanionEntry[] {
  return COMPANION_CATALOG.filter((c) => c.rarity === rarity);
}

export function companionBaseValue(id: string): number {
  const companion = getCatalogCompanion(id);
  return companion ? COMPANION_BASE_VALUE[companion.rarity] : 0;
}

/**
 * Base market value per rank - kept beside the catalog for convenience, but
 * the SINGLE SOURCE is `COMPANION_BASE_VALUE` in economy/constants.ts (this
 * is a re-export so every consumer stays on one set of numbers).
 */
export { COMPANION_BASE_VALUE as COMPANION_BASE_VALUE_BY_RARITY } from '@/features/market/economy/constants';

// ---------------------------------------------------------------------------
// Dev-time validation (counts, unique ids, milestone refs). Throws in dev so
// art/data mistakes surface immediately; skipped in production builds.
// ---------------------------------------------------------------------------

export function validateCatalog(): void {
  const ids = new Set<string>();
  for (const entry of COMPANION_CATALOG) {
    if (ids.has(entry.id)) throw new Error(`Duplicate companion id: ${entry.id}`);
    ids.add(entry.id);
  }
  const counts = COMPANION_CATALOG.reduce<Record<string, number>>((acc, c) => {
    acc[c.rarity] = (acc[c.rarity] ?? 0) + 1;
    return acc;
  }, {});
  const expected: Record<Rarity, number> = {
    common: 6,
    uncommon: 5,
    rare: 4,
    epic: 2,
    legendary: 2,
    mythic: 1,
  };
  for (const rarity of RARITY_ORDER) {
    if (counts[rarity] !== expected[rarity]) {
      throw new Error(`Catalog count mismatch for ${rarity}: ${counts[rarity]} != ${expected[rarity]}`);
    }
  }
  if (COMPANION_CATALOG.length !== 20) throw new Error('Catalog must have exactly 20 companions');
  for (const entry of COMPANION_CATALOG) {
    if (!COMPANION_VOICES[entry.voice]) {
      throw new Error(`Companion ${entry.id} references undefined voice: ${entry.voice}`);
    }
  }
}

if (__DEV__) {
  validateCatalog();
}
