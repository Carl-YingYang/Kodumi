import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { rarityColor, raritySoftColor } from './rarityTokens';
import { RARITY_LABELS, RARITY_PIPS, RARITY_ORDER, type Rarity } from '@/features/market/mock/companions';

type Tone = 'solid' | 'outline';

export interface RarityBadgeProps {
  rarity: Rarity;
  /** Outline = soft background + colored text; solid = rarity-colored fill. */
  tone?: Tone;
}

const rarityToken = (C: Palette, rarity: Rarity): string => rarityColor(C, rarity);
const raritySoftToken = (C: Palette, rarity: Rarity): string => raritySoftColor(C, rarity);

/**
 * Rarity pill: pip stars (1-5) + text label + rarity-colored frame. Rarity is
 * NEVER communicated by color alone - the pip count and the label carry the
 * information, and screen readers announce "Rare, 3 of 5".
 */
export function RarityBadge({ rarity, tone = 'outline' }: RarityBadgeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const color = rarityToken(C, rarity);
  const soft = raritySoftToken(C, rarity);
  const pips = RARITY_PIPS[rarity];
  const rank = RARITY_ORDER.indexOf(rarity) + 1;
  const label = RARITY_LABELS[rarity];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: tone === 'solid' ? color : soft,
          borderColor: tone === 'solid' ? C.outline : color,
        },
      ]}
      accessibilityLabel={`${label}, ${rank} of ${RARITY_ORDER.length}`}
    >
      {Array.from({ length: pips }).map((_, i) => (
        <Ionicons
          key={i}
          name="star"
          size={9}
          color={tone === 'solid' ? C.onFill : color}
        />
      ))}
      <Text
        style={[
          styles.label,
          { color: tone === 'solid' ? C.onFill : color },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

/** Plain-text rarity label for compact rows (color + text, announced fully). */
export function RarityText({ rarity }: { rarity: Rarity }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const rank = RARITY_ORDER.indexOf(rarity) + 1;
  return (
    <Text
      style={[styles.text, { color: rarityToken(C, rarity) }]}
      accessibilityLabel={`${RARITY_LABELS[rarity]}, ${rank} of ${RARITY_ORDER.length}`}
    >
      {RARITY_LABELS[rarity]}
    </Text>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      alignSelf: 'flex-start',
    },
    label: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    text: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
  });
