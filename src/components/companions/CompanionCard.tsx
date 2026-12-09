/** Uniform 2-column grid card for one companion (sprite or silhouette). */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CompanionArt } from './CompanionArt';
import { RarityBadge } from '@/components/market/RarityBadge';
import { RARITY_LABELS, RARITY_ORDER, type CompanionEntry } from '@/features/companions/catalog';

export type CompanionCardStatus = 'equipped' | 'owned' | 'ready' | 'locked';

const STATUS_LABELS: Record<CompanionCardStatus, string> = {
  equipped: 'Equipped',
  owned: 'Owned',
  ready: 'Reward ready',
  locked: 'Locked',
};

export function CompanionCard({
  companion,
  status,
  width,
  onPress,
}: {
  companion: CompanionEntry;
  status: CompanionCardStatus;
  width: number;
  onPress: () => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const locked = status === 'locked';
  const rank = RARITY_ORDER.indexOf(companion.rarity) + 1;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${locked ? 'Locked companion' : companion.name}, ${RARITY_LABELS[companion.rarity]}, ${rank} of ${RARITY_ORDER.length} pips, ${STATUS_LABELS[status]}, view details`}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
        { width, backgroundColor: C.surface, borderColor: locked ? C.textFaint : C.outline },
      ]}
    >
      <View style={styles.spriteBox}>
        {/* PNG-art companions render one static frame (no timers); the other
            14 keep the code-drawn renderer through the CompanionArt adapter. */}
        <CompanionArt
          companionId={companion.id}
          size={64}
          animate={false}
          state={status === 'equipped' ? 'happy' : 'idle'}
          silhouette={locked}
        />
      </View>
      <Text style={[styles.name, { color: locked ? C.textFaint : C.navy }]} numberOfLines={1}>
        {companion.name}
      </Text>
      <RarityBadge rarity={companion.rarity} />
      <View style={styles.statusRow}>
        {status === 'equipped' ? (
          <View style={[styles.statusChip, { backgroundColor: C.primary, borderColor: C.outline }]}>
            <Ionicons name="checkmark" size={9} color={C.onFill} />
            <Text style={[styles.statusText, { color: C.onFill }]}>Equipped</Text>
          </View>
        ) : status === 'ready' ? (
          <View style={[styles.statusChip, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="gift" size={9} color={C.navy} />
            <Text style={[styles.statusText, { color: C.navy }]}>Reward ready</Text>
          </View>
        ) : status === 'owned' ? (
          <View style={[styles.statusChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
            <Ionicons name="heart" size={9} color={C.navy} />
            <Text style={[styles.statusText, { color: C.navy }]}>Owned</Text>
          </View>
        ) : (
          <View style={[styles.statusChip, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="lock-closed" size={9} color={C.textFaint} />
            <Text style={[styles.statusText, { color: C.textFaint }]}>Locked</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      paddingVertical: 12,
      paddingHorizontal: 10,
      minHeight: 172,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.94,
    },
    spriteBox: {
      height: 68,
      alignItems: 'center',
      justifyContent: 'center',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      maxWidth: '100%',
    },
    statusRow: {
      minHeight: 20,
      alignItems: 'center',
    },
    statusChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    statusText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
  });
