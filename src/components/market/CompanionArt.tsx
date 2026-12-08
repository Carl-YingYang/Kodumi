import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { rarityColor, raritySoftColor } from './rarityTokens';
import { PixelCompanion } from '@/components/companions/PixelCompanion';

import type { Rarity } from '@/features/companions/catalog';

export interface CompanionArtProps {
  /** Catalog companion id (art is looked up in the sprite grids). */
  companionId: string;
  rarity: Rarity;
  /** Frame box size in px (art fills ~78% of it). */
  size?: number;
  /** Shows a small "Equipped" star chip in the corner. */
  equipped?: boolean;
  /** Locked state: the black silhouette (no face, no flair). */
  silhouette?: boolean;
}

/**
 * A companion's portrait: the authored pixel sprite inside a rarity-styled
 * frame. Rarity is expressed with THREE channels so it is never color-only:
 * frame style (dashed/solid/double-thick/glow), a rank accessory overlay for
 * Epic+ ranks, and the RarityBadge's pips/text used alongside this art.
 * Locked companions render the black silhouette.
 */
export function CompanionArt({ companionId, rarity, size = 64, equipped = false, silhouette = false }: CompanionArtProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C, rarity), [C, rarity]);

  const color = rarityColor(C, rarity);
  const artPx = Math.round(size * 0.78);
  const isLegendary = rarity === 'legendary';
  const isEpic = rarity === 'epic';
  const isMythic = rarity === 'mythic';

  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size },
        (isLegendary || isMythic) && { shadowColor: color, ...neoShadow(3, color) },
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <PixelCompanion
        companionId={companionId}
        size={artPx}
        silhouette={silhouette}
        expression={silhouette ? 'neutral' : 'happy'}
        flair={!silhouette && (isEpic || isLegendary || isMythic)}
      />

      {/* Accessory overlay: rarity beyond color */}
      {silhouette ? null : isMythic ? (
        <View style={[styles.accessory, { backgroundColor: C.rarityMythicSoft, borderColor: C.rarityMythic }]}>
          <Ionicons name="planet" size={10} color={C.navy} />
        </View>
      ) : isLegendary ? (
        <View style={[styles.accessory, { backgroundColor: C.gold, borderColor: C.outline }]}>
          <Ionicons name="ribbon" size={10} color={C.navy} />
        </View>
      ) : isEpic ? (
        <View style={[styles.accessory, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="sparkles" size={10} color={C.navy} />
        </View>
      ) : null}

      {equipped ? (
        <View style={[styles.accessory, styles.equippedChip, { backgroundColor: C.primary, borderColor: C.outline }]}>
          <Ionicons name="checkmark" size={10} color={C.onFill} />
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette, rarity: Rarity) => {
  const color = rarityColor(C, rarity);
  return StyleSheet.create({
    frame: {
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: RADIUS.md,
      borderWidth: 2.5,
      // Rarity frame styles (one channel of the non-color-only rule):
      // dashed = Common, solid = Uncommon, double-thick = Rare/Epic,
      // thick + rarity glow shadow = Legendary/Mythic.
      borderStyle: rarity === 'common' ? 'dashed' : 'solid',
      borderColor: rarity === 'common' ? C.textFaint : color,
      backgroundColor: raritySoftColor(C, rarity),
    },
    accessory: {
      position: 'absolute',
      top: -6,
      right: -6,
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    equippedChip: {
      top: -6,
      left: -6,
    },
  });
};
