import { Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CompanionInfo } from '@/types';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { NeoButton } from '@/components/ui/NeoButton';
import { ACCENT_BG, NeoCard } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';

export interface CompanionCardProps {
  companion: CompanionInfo;
  unlocked: boolean;
  selected: boolean;
  onSelect: () => void;
}

/** Companion showcase card with animated sprite, story and unlock state. */
export function CompanionCard({ companion, unlocked, selected, onSelect }: CompanionCardProps) {
  const accentBg = ACCENT_BG[companion.accent] ?? COLORS.secondaryBlue;
  return (
    <NeoCard style={styles.card}>
      <View style={styles.topRow}>
        <View style={[styles.spriteWrap, { backgroundColor: accentBg }]}>
          <AnimatedSprite companion={companion.id} size="lg" float={unlocked} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{companion.name}</Text>
            {unlocked ? (
              <View style={[styles.badge, { backgroundColor: COLORS.mint }]}>
                <Ionicons name="checkmark" size={12} color={COLORS.success} />
                <Text style={styles.badgeText}>Unlocked</Text>
              </View>
            ) : (
              <View style={[styles.badge, { backgroundColor: COLORS.lockedBg }]}>
                <Ionicons name="lock-closed" size={12} color={COLORS.textMuted} />
                <Text style={styles.badgeText}>Locked</Text>
              </View>
            )}
          </View>
          <Text style={styles.role}>{companion.role}</Text>
          <Text style={styles.personality}>{companion.personality}</Text>
        </View>
      </View>
      <View style={[styles.footer, { backgroundColor: accentBg }]}>
        {unlocked ? (
          selected ? (
            <View style={styles.selectedRow}>
              <Ionicons name="star" size={15} color={COLORS.navy} />
              <Text style={styles.footerText}>Your current companion</Text>
            </View>
          ) : (
            <NeoButton label={`Choose ${companion.name}`} onPress={onSelect} size="sm" variant="secondary" icon="happy" />
          )
        ) : (
          <View style={styles.selectedRow}>
            <Ionicons name="lock-closed" size={14} color={COLORS.navy} />
            <Text style={styles.footerText}>{companion.unlockHint}</Text>
          </View>
        )}
      </View>
    </NeoCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    gap: SPACING.lg,
    alignItems: 'center',
  },
  spriteWrap: {
    width: 148,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.lg,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    paddingVertical: SPACING.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  name: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: COLORS.navy,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.navy,
  },
  role: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.primary,
    marginTop: 2,
  },
  personality: {
    fontFamily: FONT.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  footer: {
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    padding: SPACING.md,
    alignItems: 'center',
  },
  selectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.navy,
  },
});
