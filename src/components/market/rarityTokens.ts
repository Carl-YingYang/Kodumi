import type { Palette } from '@/constants/theme';
import type { Rarity } from '@/features/companions/catalog';

/** Typed access to the rarity theme tokens (no dynamic key indexing). */
export function rarityColor(C: Palette, rarity: Rarity): string {
  switch (rarity) {
    case 'common':
      return C.rarityCommon;
    case 'uncommon':
      return C.rarityUncommon;
    case 'rare':
      return C.rarityRare;
    case 'epic':
      return C.rarityEpic;
    case 'legendary':
      return C.rarityLegendary;
    case 'mythic':
      return C.rarityMythic;
  }
}

/** Soft background variant of the rarity tokens. */
export function raritySoftColor(C: Palette, rarity: Rarity): string {
  switch (rarity) {
    case 'common':
      return C.rarityCommonSoft;
    case 'uncommon':
      return C.rarityUncommonSoft;
    case 'rare':
      return C.rarityRareSoft;
    case 'epic':
      return C.rarityEpicSoft;
    case 'legendary':
      return C.rarityLegendarySoft;
    case 'mythic':
      return C.rarityMythicSoft;
  }
}
