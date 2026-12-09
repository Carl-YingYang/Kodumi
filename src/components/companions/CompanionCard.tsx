/**
 * Uniform 2-column grid card for one companion (sprite or solid silhouette):
 * pixel-perfect static sprite, one-line name, rarity pips (word in the a11y
 * label only), and ONE small status icon chip in the corner — check =
 * Equipped, gift = Reward ready, lock = Locked. Owned is the default state
 * and carries no chip. The equipped card gets a highlighted outline and STAYS
 * inside the Owned section (the collection stays complete — no duplicates).
 */
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CompanionArt } from './CompanionArt';
import { RarityPips } from './RarityPips';
import { RARITY_LABELS, RARITY_ORDER, type CompanionEntry, type Rarity } from '@/features/companions/catalog';

export type CompanionCardStatus = 'equipped' | 'owned' | 'ready' | 'locked';

const STATUS_LABELS: Record<CompanionCardStatus, string> = {
  equipped: 'Equipped',
  owned: 'Owned',
  ready: 'Reward ready',
  locked: 'Locked',
};

/** Rarity frame color via the theme rarity tokens (never color-only: the
 *  pip COUNT carries the rank too, and the word is in the a11y label). */
function rarityColor(rarity: Rarity, C: Palette): string {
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
  const equipped = status === 'equipped';
  const ready = status === 'ready';
  const rank = RARITY_ORDER.indexOf(companion.rarity) + 1;
  const accent = rarityColor(companion.rarity, C);

  const borderColor = equipped ? C.primary : locked ? C.textFaint : accent;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${locked ? 'Locked companion' : companion.name}, ${RARITY_LABELS[companion.rarity]}, ${rank} of ${RARITY_ORDER.length}, ${STATUS_LABELS[status]}, view details`}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
        equipped && styles.equippedCard,
        { width, backgroundColor: C.surface, borderColor },
      ]}
    >
      <View style={styles.spriteBox}>
        {/* PNG-art companions render one static pixel-perfect frame (no
            timers); the other 14 keep the code-drawn renderer through the
            CompanionArt adapter. */}
        <CompanionArt
          companionId={companion.id}
          size={76}
          animate={false}
          state={equipped ? 'happy' : 'idle'}
          silhouette={locked}
        />
      </View>
      <Text style={[styles.name, { color: locked ? C.textFaint : C.navy }]} numberOfLines={1}>
        {companion.name}
      </Text>
      <RarityPips rarity={companion.rarity} color={locked ? C.textFaint : accent} emptyColor={C.outline} size={9} />
      {/* ONE status chip in the corner; owned = no chip at all. */}
      {status !== 'owned' ? (
        <View
          style={[styles.statusChip, { backgroundColor: equipped ? C.primary : ready ? C.yellow : C.lockedBg, borderColor: C.outline }]}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        >
          <Ionicons
            name={equipped ? 'checkmark' : ready ? 'gift' : 'lock-closed'}
            size={10}
            color={equipped ? C.onFill : locked ? C.textFaint : C.navy}
          />
        </View>
      ) : null}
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
    equippedCard: {
      shadowColor: C.shadow,
      shadowOffset: { width: 3, height: 3 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 4,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.94,
    },
    spriteBox: {
      height: 76,
      alignItems: 'center',
      justifyContent: 'center',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      maxWidth: '100%',
    },
    statusChip: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 22,
      height: 22,
      borderRadius: 999,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
