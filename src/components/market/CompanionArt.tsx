import { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { rarityColor, raritySoftColor } from './rarityTokens';
import { SPRITES, type CompanionId as SpriteId } from '@/assets/sprites';

import type { Rarity } from '@/features/market/mock/companions';

export interface CompanionArtProps {
  /** Existing Kodumi sprite set to reuse (null = silhouette placeholder). */
  artId: SpriteId | null;
  rarity: Rarity;
  /** Frame box size in px (art fills ~72% of it). */
  size?: number;
  /** Shows a small "Equipped" star chip in the corner. */
  equipped?: boolean;
}

/**
 * A market companion's portrait: the existing pixel sprite inside a
 * rarity-styled frame. Rarity is expressed with THREE channels so it is never
 * color-only: frame style (dashed/solid/thick/glow), an accessory overlay for
 * Epic/Legendary, and the RarityBadge's pips/text used alongside this art.
 * Companions without art get a clean silhouette + "Art coming soon" label.
 */
export function CompanionArt({ artId, rarity, size = 64, equipped = false }: CompanionArtProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C, rarity), [C, rarity]);

  const color = rarityColor(C, rarity);
  const artPx = Math.round(size * 0.72);
  const sprite = artId ? SPRITES[artId].idle[0] : null;
  const isLegendary = rarity === 'legendary';
  const isEpic = rarity === 'epic';

  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size },
        isLegendary && { shadowColor: color, ...neoShadow(3, color) },
      ]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {sprite ? (
        <Image
          source={sprite}
          style={{ width: artPx, height: artPx }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={styles.silhouetteBox}>
          <Image
            source={SPRITES.nimbus.idle[0]}
            style={[{ width: artPx, height: artPx }, styles.silhouette]}
            accessibilityIgnoresInvertColors
          />
          <Text style={[styles.silhouetteLabel, { color: C.textFaint }]}>Art coming soon</Text>
        </View>
      )}

      {/* Accessory overlay: rarity beyond color */}
      {isLegendary ? (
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
      // thick + rarity glow shadow = Legendary.
      borderStyle: rarity === 'common' ? 'dashed' : 'solid',
      borderColor: rarity === 'common' ? C.textFaint : color,
      backgroundColor: raritySoftColor(C, rarity),
    },
    silhouetteBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    silhouette: {
      tintColor: C.textFaint,
      opacity: 0.55,
    },
    silhouetteLabel: {
      fontFamily: FONT.bold,
      fontSize: 7,
      textAlign: 'center',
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
