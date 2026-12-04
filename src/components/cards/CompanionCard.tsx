import { Text, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CompanionInfo } from '@/types';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { ACCENT_BG, NeoCard } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';

export interface CompanionCardProps {
  companion: CompanionInfo;
  unlocked: boolean;
  /** True when this companion is the currently equipped one. */
  equipped: boolean;
  /** Opens the full companion details sheet. */
  onPress: () => void;
  /** Grid sizing (the roster grid sets the tile width). */
  style?: StyleProp<ViewStyle>;
}

/**
 * Compact roster tile for the Companions collection grid.
 *
 * Shows the sprite, name, status chip and a one-line role hint. The full
 * personality, unlock explanation and equip action live in the details sheet
 * that opens on tap, so the overview stays a clean character collection.
 */
export function CompanionCard({ companion, unlocked, equipped, onPress, style }: CompanionCardProps) {
  const accentBg = ACCENT_BG[companion.accent] ?? COLORS.secondaryBlue;

  const status = equipped
    ? { label: 'Equipped', icon: 'star' as const, bg: COLORS.mint, iconColor: COLORS.gold }
    : unlocked
      ? { label: 'Unlocked', icon: 'checkmark' as const, bg: COLORS.mint, iconColor: COLORS.success }
      : { label: 'Locked', icon: 'lock-closed' as const, bg: COLORS.lockedBg, iconColor: COLORS.textMuted };

  const a11yLabel = `${companion.name}, ${status.label}. ${unlocked ? 'Tap to view details.' : 'Locked. Tap to view details.'}`;

  return (
    <NeoCard shadow={3} style={[styles.tile, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        style={({ pressed }) => [styles.inner, pressed && styles.pressed]}
      >
        <View style={[styles.spriteWrap, { backgroundColor: accentBg }]}>
          <AnimatedSprite companion={companion.id} size="md" float={equipped} />
        </View>
        <Text style={styles.name}>{companion.name}</Text>
        <View style={[styles.statusChip, { backgroundColor: status.bg }]}>
          <Ionicons name={status.icon} size={11} color={status.iconColor} />
          <Text style={styles.statusText}>{status.label}</Text>
        </View>
        <View style={styles.roleRow}>
          <Text style={styles.role} numberOfLines={1}>
            {companion.role}
          </Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.textFaint} />
        </View>
      </Pressable>
    </NeoCard>
  );
}

const styles = StyleSheet.create({
  tile: {
    padding: SPACING.md,
  },
  inner: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  pressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.9,
  },
  spriteWrap: {
    alignSelf: 'stretch',
    height: 112,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
    marginTop: 2,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: {
    fontFamily: FONT.bold,
    fontSize: 10.5,
    color: COLORS.navy,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 4,
    marginTop: 2,
  },
  role: {
    flex: 1,
    fontFamily: FONT.semibold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
});