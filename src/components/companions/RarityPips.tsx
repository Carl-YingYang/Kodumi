/**
 * Rarity pips: 1-6 filled stars of 6 (RARITY_PIPS from the catalog), tinted
 * with the rarity token. Never color-only on its own — the count is the
 * signal; the rarity WORD stays in the accessibility label of the parent
 * card/hero. Decorative to screen readers (aria-hidden).
 */
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { RARITY_ORDER, RARITY_PIPS, type Rarity } from '@/features/companions/catalog';

export function RarityPips({
  rarity,
  color,
  emptyColor,
  size = 10,
  gap = 2,
}: {
  rarity: Rarity;
  color: string;
  emptyColor: string;
  size?: number;
  gap?: number;
}) {
  const filled = RARITY_PIPS[rarity];
  const total = RARITY_ORDER.length;
  return (
    <View
      style={[styles.row, { gap }]}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      aria-hidden
    >
      {Array.from({ length: total }, (_, i) => (
        <Ionicons
          key={i}
          name={i < filled ? 'star' : 'star-outline'}
          size={size}
          color={i < filled ? color : emptyColor}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
