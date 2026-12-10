/**
 * Trading helper remaining after the Companion Market removal: the
 * duplicate-chest refund. (Quick sell, market listings with the 10% tax and
 * listing price guard rails were removed with the market itself; the chest
 * duplicate refund stays because chests are still the main companion source.)
 */
import {
  getCatalogCompanion,
  type Rarity,
} from '@/features/companions/catalog';
import {
  COMPANION_BASE_VALUE,
  DUPLICATE_REFUND_RATE,
} from './constants';

/** Per-rarity base value - reads the SINGLE SOURCE in economy/constants.ts. */
function baseValue(rarity: Rarity): number {
  return COMPANION_BASE_VALUE[rarity];
}

/** Inkbits refunded when a chest rolls a companion that is already owned. */
export function duplicateRefund(companionId: string): number {
  const companion = getCatalogCompanion(companionId);
  if (!companion) return 0;
  return Math.round(baseValue(companion.rarity) * DUPLICATE_REFUND_RATE);
}
