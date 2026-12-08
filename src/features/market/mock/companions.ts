// PROTOTYPE DATA, replace with backend later.
//
// Mock market companions: 2-3 per rarity rank. No new pixel-art assets were
// created - every companion reuses one of the five existing Kodumi companion
// sprites (artId -> SPRITES key) and rarity variants are produced with tinted
// frames / pips / accessory overlays via theme tokens (see CompanionArt).
import { COMPANION_BASE_VALUE, PERK_INKBITS_PERCENT, PERK_XP_PERCENT } from '../economy/constants';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const RARITY_LABELS: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};

/** 1-5 star pips per rarity (accessibility: rarity is never color-only). */
export const RARITY_PIPS: Record<Rarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
};

export interface RarityPerk {
  /** "none" when the rank has no perk. */
  inkbitsPercent: number;
  xpPercent: number;
}

/** One perk + one skill per rank, defined here in one data file. */
export const RARITY_PERKS: Record<Rarity, RarityPerk> = {
  common: { inkbitsPercent: PERK_INKBITS_PERCENT.common, xpPercent: PERK_XP_PERCENT.common },
  uncommon: { inkbitsPercent: PERK_INKBITS_PERCENT.uncommon, xpPercent: PERK_XP_PERCENT.uncommon },
  rare: { inkbitsPercent: PERK_INKBITS_PERCENT.rare, xpPercent: PERK_XP_PERCENT.rare },
  epic: { inkbitsPercent: PERK_INKBITS_PERCENT.epic, xpPercent: PERK_XP_PERCENT.epic },
  legendary: { inkbitsPercent: PERK_INKBITS_PERCENT.legendary, xpPercent: PERK_XP_PERCENT.legendary },
};

/** Skill descriptions per rank (prototype: text only, not functional). */
export const RARITY_SKILLS: Record<Rarity, string> = {
  common: 'Cheer Up - a basic cheer during lessons.',
  uncommon: 'Encore - an extra encouraging cheer.',
  rare: 'Hint Spark - 1 free hint per day.',
  epic: 'Second Wind - retry a failed exercise once per day.',
  legendary: 'Streak Shield - protects your streak once per week.',
};

export interface MarketCompanion {
  id: string;
  name: string;
  rarity: Rarity;
  /** Which existing Kodumi sprite set the art comes from (null = no art yet). */
  artId: 'nimbus' | 'mochi' | 'ember' | 'moss' | 'orbit' | null;
  /** One-line flavor text. */
  blurb: string;
}

export const MARKET_COMPANIONS: MarketCompanion[] = [
  // Common (1 pip)
  { id: 'speck', name: 'Speck', rarity: 'common', artId: 'nimbus', blurb: 'A tiny droplet of ink with big dreams.' },
  { id: 'puddle', name: 'Puddle', rarity: 'common', artId: 'moss', blurb: 'Chill, round and always slightly damp.' },
  { id: 'nibble', name: 'Nibble', rarity: 'common', artId: 'mochi', blurb: 'Snacks on spare semicolons.' },
  // Uncommon (2 pips)
  { id: 'quill', name: 'Quill', rarity: 'uncommon', artId: 'nimbus', blurb: 'Writes tidy comments in the margins.' },
  { id: 'splat', name: 'Splat', rarity: 'uncommon', artId: 'ember', blurb: 'Loud, spiky and surprisingly helpful.' },
  { id: 'mossling', name: 'Mossling', rarity: 'uncommon', artId: 'moss', blurb: 'Grows a little every time you compile.' },
  // Rare (3 pips)
  { id: 'inkling', name: 'Inkling', rarity: 'rare', artId: 'orbit', blurb: 'A curious blob that loves hard problems.' },
  { id: 'emberling', name: 'Emberling', rarity: 'rare', artId: 'ember', blurb: 'Small spark, big energy.' },
  // Epic (4 pips)
  { id: 'nebby', name: 'Nebby', rarity: 'epic', artId: 'orbit', blurb: 'Drifts through code like a tiny nebula.' },
  { id: 'squiddly', name: 'Squiddly', rarity: 'epic', artId: 'nimbus', blurb: 'Eight arms, zero typos.' },
  // Legendary (5 pips)
  { id: 'squidbert', name: 'Squidbert', rarity: 'legendary', artId: 'orbit', blurb: 'The great ink scribe of the deep code sea.' },
  { id: 'nocturne', name: 'Nocturne', rarity: 'legendary', artId: 'mochi', blurb: 'Glints brightest when the streak is at risk.' },
];

export function getMarketCompanion(id: string): MarketCompanion | undefined {
  return MARKET_COMPANIONS.find((c) => c.id === id);
}

export function companionsOfRarity(rarity: Rarity): MarketCompanion[] {
  return MARKET_COMPANIONS.filter((c) => c.rarity === rarity);
}

/** Base value in Inkbits for a mock companion (from economy constants). */
export function companionBaseValue(id: string): number {
  const companion = getMarketCompanion(id);
  return companion ? COMPANION_BASE_VALUE[companion.rarity] : 0;
}

export function companionPerkLine(id: string): string {
  const companion = getMarketCompanion(id);
  if (!companion) return '';
  const perk = RARITY_PERKS[companion.rarity];
  const parts: string[] = [];
  if (perk.inkbitsPercent > 0) parts.push(`+${perk.inkbitsPercent}% Inkbits from lessons`);
  if (perk.xpPercent > 0) parts.push(`+${perk.xpPercent}% XP`);
  return parts.length > 0 ? parts.join(', ') : 'No perk (Common rank)';
}
