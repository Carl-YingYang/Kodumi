/**
 * Companion power design: every rank sets a power BUDGET and each companion
 * inside a rank spends that budget differently (some lean Inkbits, some XP,
 * some utility), so ranks feel different instead of being reskins.
 *
 * Guardrails (NOT god mode):
 * - Only the ONE equipped companion's perk applies - never stacked.
 * - Global hard caps below clamp every value (`getActivePerk`).
 * - Perks NEVER apply in Games/Duels scoring (competitive fairness).
 * - Skills are descriptive in this prototype (not functional).
 */
import {
  COMPANION_CATALOG,
  RARITY_ORDER,
  STARTER_COMPANION_ID,
  getCatalogCompanion,
  type CompanionEntry,
  type CompanionPerk,
  type CompanionSkill,
  type Rarity,
} from './catalog';

// ---------------------------------------------------------------------------
// Rank budgets (per-rank spend, enforced at dev time by validateCatalogPower)
// ---------------------------------------------------------------------------

export interface RankBudget {
  /** inkbitsPct + xpPct must land inside this total range (a companion may
   * lean fully Inkbits, fully XP or split, as long as the total fits). */
  totalPct: [number, number];
  /** Per-stat maximums. */
  inkMax: number;
  xpMax: number;
  /** Legendary/Mythic: BOTH stats must be present (no single-stat legends). */
  requireBoth: boolean;
  /** Human-readable budget line for the Rarity Guide. */
  summary: string;
}

export const RANK_BUDGETS: Record<Rarity, RankBudget> = {
  common: { totalPct: [0, 0], inkMax: 0, xpMax: 0, requireBoth: false, summary: 'No numeric perk' },
  uncommon: { totalPct: [3, 4], inkMax: 4, xpMax: 4, requireBoth: false, summary: '+3-4% total (Inkbits and/or XP)' },
  rare: { totalPct: [6, 8], inkMax: 8, xpMax: 6, requireBoth: false, summary: '+6-8% total (Inkbits and/or XP)' },
  epic: { totalPct: [10, 13], inkMax: 13, xpMax: 5, requireBoth: false, summary: '+10-13% total (Inkbits and/or XP), tax -2 pts' },
  legendary: { totalPct: [25, 30], inkMax: 18, xpMax: 12, requireBoth: true, summary: '+15-18% Inkbits, +10-12% XP, chest -5%' },
  mythic: { totalPct: [45, 45], inkMax: 25, xpMax: 20, requireBoth: true, summary: '+25% Inkbits, +20% XP, tax -4 pts, chest -10%' },
};

/** Rank-level utility allowances (tax reduction points / chest discount %). */
export const RANK_UTILITY: Record<Rarity, { taxReductionPts: number; chestDiscountPct: number }> = {
  common: { taxReductionPts: 0, chestDiscountPct: 0 },
  uncommon: { taxReductionPts: 0, chestDiscountPct: 0 },
  rare: { taxReductionPts: 0, chestDiscountPct: 0 },
  epic: { taxReductionPts: 2, chestDiscountPct: 0 },
  legendary: { taxReductionPts: 0, chestDiscountPct: 5 },
  mythic: { taxReductionPts: 4, chestDiscountPct: 10 },
};

// ---------------------------------------------------------------------------
// Global hard caps
// ---------------------------------------------------------------------------

export const PERK_CAPS = {
  /** Total Inkbits bonus can never exceed +30%. */
  inkbitsPct: 30,
  /** Total XP bonus can never exceed +25%. */
  xpPct: 25,
  /** Market tax can never be reduced below 6%. */
  taxFloorRate: 0.06,
  /** Tax reduction is capped at 4 percentage points. */
  taxReductionPts: 4,
  /** Chest discount is capped at 10%. */
  chestDiscountPct: 10,
} as const;

// ---------------------------------------------------------------------------
// Active perk
// ---------------------------------------------------------------------------

export interface ActivePerk {
  inkbitsPct: number;
  xpPct: number;
  taxReductionPts: number;
  chestDiscountPct: number;
  /** Skills of the equipped companion (descriptive in this prototype). */
  skills: CompanionSkill[];
  /** True when perks were zeroed because the context is Games/Duels. */
  fairPlayZeroed: boolean;
}

const ZERO_PERK: ActivePerk = {
  inkbitsPct: 0,
  xpPct: 0,
  taxReductionPts: 0,
  chestDiscountPct: 0,
  skills: [],
  fairPlayZeroed: false,
};

const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Math.round(value)));

/**
 * Pure function: the perk that is actually in effect for an equipped
 * companion. Enforces every global cap and the fair-play rule (perks do not
 * apply in Games/Duels). Safe for unknown/null ids (returns zero perk).
 */
export function getActivePerk(
  equippedId: string | null | undefined,
  context: { inGames?: boolean } = {},
): ActivePerk {
  const companion = equippedId ? getCatalogCompanion(equippedId) : undefined;
  if (!companion) return ZERO_PERK;
  if (context.inGames) {
    return {
      ...ZERO_PERK,
      fairPlayZeroed: true,
      // Skills remain descriptive - they never affect scoring either, but we
      // keep them for display contexts that ask for them explicitly.
      skills: companion.skills,
    };
  }
  return {
    inkbitsPct: clamp(companion.perk.inkbitsPct, PERK_CAPS.inkbitsPct),
    xpPct: clamp(companion.perk.xpPct, PERK_CAPS.xpPct),
    taxReductionPts: clamp(companion.perk.taxReductionPts, PERK_CAPS.taxReductionPts),
    chestDiscountPct: clamp(companion.perk.chestDiscountPct, PERK_CAPS.chestDiscountPct),
    skills: companion.skills,
    fairPlayZeroed: false,
  };
}

/** The perk a companion WOULD provide when equipped (display-only). */
export function displayPerk(companion: CompanionEntry): ActivePerk {
  return getActivePerk(companion.id);
}

/** Human-readable perk lines, e.g. ["+6% Inkbits", "+4% XP"]. */
export function perkLines(perk: Pick<CompanionPerk, 'inkbitsPct' | 'xpPct' | 'taxReductionPts' | 'chestDiscountPct'>): string[] {
  const parts: string[] = [];
  if (perk.inkbitsPct > 0) parts.push(`+${perk.inkbitsPct}% Inkbits`);
  if (perk.xpPct > 0) parts.push(`+${perk.xpPct}% XP`);
  if (perk.taxReductionPts > 0) parts.push(`-${perk.taxReductionPts} pts market tax`);
  if (perk.chestDiscountPct > 0) parts.push(`-${perk.chestDiscountPct}% chest prices`);
  return parts;
}

/** One-line perk summary. Unknown/empty ids resolve to the starter companion
 * (the equipped slot is never empty), so this never says "no companion". */
export function perkLine(id: string | null | undefined): string {
  const companion = (id ? getCatalogCompanion(id) : undefined) ?? getCatalogCompanion(STARTER_COMPANION_ID);
  if (!companion) return 'No perk (Common rank)';
  const lines = perkLines(companion.perk);
  return lines.length > 0 ? lines.join(', ') : 'No perk (Common rank)';
}

/**
 * Effective market tax rate after the equipped companion's reduction,
 * floored at PERK_CAPS.taxFloorRate. Computed in integer percentage points to
 * avoid float drift (0.1 - 0.04 must be exactly 0.06). Base rate passed in
 * (economy constant).
 */
export function effectiveMarketTaxRate(baseRate: number, equippedId: string | null | undefined): number {
  const perk = getActivePerk(equippedId);
  const basePts = Math.round(baseRate * 100);
  return Math.max(PERK_CAPS.taxFloorRate * 100, basePts - perk.taxReductionPts) / 100;
}

/** Chest price after the equipped companion's discount (capped). */
export function chestDiscountedPrice(price: number, equippedId: string | null | undefined): number {
  const perk = getActivePerk(equippedId);
  const discount = Math.min(PERK_CAPS.chestDiscountPct, perk.chestDiscountPct) / 100;
  return Math.max(0, Math.round(price * (1 - discount)));
}

// ---------------------------------------------------------------------------
// Rank summaries for the Rarity Guide
// ---------------------------------------------------------------------------

/** Human-readable perk budget for a rank (from the budgets). */
export function rankPerkSummary(rarity: Rarity): string {
  return RANK_BUDGETS[rarity].summary;
}

/** The skill each rank carries (prototype: descriptive only). */
export const RANK_SKILL_SUMMARY: Record<Rarity, string> = {
  common: 'Cheer Up - a basic cosmetic cheer.',
  uncommon: 'None, or one minor cosmetic skill.',
  rare: 'Hint Spark - 1 free hint per day.',
  epic: 'Second Wind - retry a failed exercise once per day.',
  legendary: 'Streak Shield - protects your streak once per week.',
  mythic: 'Streak Shield (faster) + Golden Ink - chance to double lesson Inkbits.',
};

// ---------------------------------------------------------------------------
// Dev-time validation: catalog perks must stay inside the rank budgets.
// ---------------------------------------------------------------------------

export function validateCatalogPower(): void {
  for (const entry of COMPANION_CATALOG) {
    const budget = RANK_BUDGETS[entry.rarity];
    const utility = RANK_UTILITY[entry.rarity];
    const p = entry.perk;
    if (p.inkbitsPct < 0 || p.inkbitsPct > budget.inkMax) {
      throw new Error(`${entry.id}: inkbitsPct ${p.inkbitsPct} exceeds ${entry.rarity} inkMax ${budget.inkMax}`);
    }
    if (p.xpPct < 0 || p.xpPct > budget.xpMax) {
      throw new Error(`${entry.id}: xpPct ${p.xpPct} exceeds ${entry.rarity} xpMax ${budget.xpMax}`);
    }
    const total = p.inkbitsPct + p.xpPct;
    if (total < budget.totalPct[0] || total > budget.totalPct[1]) {
      throw new Error(`${entry.id}: total perk ${total} outside ${entry.rarity} budget ${budget.totalPct[0]}-${budget.totalPct[1]}`);
    }
    if (budget.requireBoth && (p.inkbitsPct <= 0 || p.xpPct <= 0)) {
      throw new Error(`${entry.id}: ${entry.rarity} requires both Inkbits and XP perks`);
    }
    if (p.taxReductionPts > utility.taxReductionPts || p.chestDiscountPct > utility.chestDiscountPct) {
      throw new Error(`${entry.id}: utility perk exceeds ${entry.rarity} allowance`);
    }
    if (entry.rarity === 'common' && (p.inkbitsPct !== 0 || p.xpPct !== 0)) {
      throw new Error(`${entry.id}: Common companions have no numeric perk`);
    }
    if (entry.bound && entry.rarity !== 'mythic') {
      throw new Error(`${entry.id}: only the Mythic is account-bound`);
    }
  }
  // Rank counts are validated in catalog.ts (validateCatalog).
  if (RARITY_ORDER.length !== 6) throw new Error('Expected 6 rarity ranks');
}

if (__DEV__) {
  validateCatalogPower();
}
