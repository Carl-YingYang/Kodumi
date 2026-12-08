/**
 * Transparent drop-rate table for ONE rarity across the chests that carry it:
 * per-chest rarity odds, the per-companion share (rarity odds divided by the
 * number of companions in that rank) and the chest price. Every figure is
 * computed from the economy constants and the shared catalog - no fake numbers.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { CHESTS } from '@/features/market/mock/chests';
import { companionsOfRarity, RARITY_LABELS, type Rarity } from '@/features/companions/catalog';
import { formatInkbits } from '@/features/market/economy/currency';

export function DropRateTable({ rarity }: { rarity: Rarity }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const rankCount = companionsOfRarity(rarity).length;

  const rows = useMemo(() => {
    return CHESTS.map((chest) => {
      const rate = chest.rates.find((r) => r.rarity === rarity);
      return rate ? { chest, percent: rate.percent, share: rate.percent / rankCount } : null;
    }).filter((r): r is { chest: (typeof CHESTS)[number]; percent: number; share: number } => r !== null);
  }, [rarity, rankCount]);

  return (
    <View style={[styles.table, { borderColor: C.outline }]}>
      <View style={styles.headRow}>
        <Text style={[styles.headCell, { color: C.textMuted }]}>Chest</Text>
        <Text style={[styles.headCell, { color: C.textMuted }]}>Rarity</Text>
        <Text style={[styles.headCell, { color: C.textMuted }]}>This friend</Text>
      </View>
      {rows.map(({ chest, percent, share }) => (
        <View key={chest.id} style={styles.row}>
          <View style={styles.chestCell}>
            <Text style={[styles.chestName, { color: C.navy }]} numberOfLines={1}>
              {chest.name}
            </Text>
            <View style={styles.priceInline}>
              <CurrencyIcon size={16} />
              <Text style={[styles.priceText, { color: C.textMuted }]}>{formatInkbits(chest.price)}</Text>
            </View>
          </View>
          <Text style={[styles.cell, { color: C.navy }]}>{percent}%</Text>
          <Text style={[styles.cell, { color: C.navy }]}>{share.toFixed(1)}%</Text>
        </View>
      ))}
      <Text style={[styles.note, { color: C.textFaint }]}>
        {RARITY_LABELS[rarity]} has {rankCount} friend{rankCount === 1 ? '' : 's'}; the rarity odds are shared
        evenly between them.
      </Text>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    table: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 6,
      backgroundColor: C.surface,
    },
    headRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    headCell: {
      fontFamily: FONT.bold,
      fontSize: 11,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      flex: 1,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    chestCell: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    chestName: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      flexShrink: 1,
    },
    priceInline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    priceText: {
      fontFamily: FONT.semibold,
      fontSize: 10.5,
    },
    cell: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
      flex: 1,
      textAlign: 'right',
    },
    note: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
    },
  });
