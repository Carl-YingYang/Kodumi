import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { AnimatedSprite } from "@/components/characters/AnimatedSprite";
import { NeoCard } from "@/components/ui/primitives";
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from "@/state/ThemeProvider";
import { CompanionInfo } from "@/types";

export interface CompanionCardProps {
  companion: CompanionInfo;
  unlocked: boolean;
  selected: boolean;
  /** Opens the details modal (replaces the old direct-select behaviour). */
  onPress: () => void;
  /** Optional fixed width so the card aligns inside a wrap grid. */
  cardWidth?: number;
}

/**
 * Compact roster card for the Companions grid: sprite, name, state badge,
 * one-line role and a "Tap to view" affordance. The WHOLE card is the touch
 * target (Android-first, no hover needed) - tapping it opens the details
 * modal. Personality paragraphs and equip actions live in the modal, keeping
 * the grid scannable.
 */
export function CompanionCard({
  companion,
  unlocked,
  selected,
  onPress,
  cardWidth,
}: CompanionCardProps) {
  const C = useThemeColors();
  const styles = makeStyles(C);
  const categoryTint = ACCENT_LOOKUP[companion.accent](C);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${companion.name} details`}
      accessibilityHint="Opens the companion details sheet"
      style={({ pressed }) => [
        cardWidth ? { width: cardWidth } : undefined,
        pressed && styles.pressed,
      ]}
    >
      <NeoCard style={styles.card}>
        <View
          style={[
            styles.spriteWrap,
            { backgroundColor: categoryTint, borderColor: C.border },
          ]}
        >
          <AnimatedSprite companion={companion.id} size="md" float={unlocked} />
          {selected ? (
            <View
              style={[
                styles.equippedStar,
                { backgroundColor: C.primary, borderColor: C.border },
              ]}
            >
              <Ionicons name="star" size={11} color={C.onPrimary} />
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text style={[styles.name, { color: C.text }]} numberOfLines={1}>
            {companion.name}
          </Text>
          {/* State: icon + text label, never color alone. */}
          {selected ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: C.primary, borderColor: C.border },
              ]}
            >
              <Ionicons name="star" size={11} color={C.onPrimary} />
              <Text style={[styles.badgeText, { color: C.onPrimary }]}>
                Equipped
              </Text>
            </View>
          ) : unlocked ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: C.successSoft, borderColor: C.border },
              ]}
            >
              <Ionicons name="checkmark" size={11} color={C.success} />
              <Text style={[styles.badgeText, { color: C.text }]}>
                Unlocked
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.badge,
                { backgroundColor: C.surfaceAlt, borderColor: C.border },
              ]}
            >
              <Ionicons name="lock-closed" size={11} color={C.textMuted} />
              <Text style={[styles.badgeText, { color: C.textMuted }]}>
                Locked
              </Text>
            </View>
          )}
          <Text style={[styles.role, { color: C.textMuted }]} numberOfLines={1}>
            {companion.role}
          </Text>
          <View style={styles.tapRow}>
            <Text style={[styles.tapText, { color: C.primary }]}>
              Tap to view
            </Text>
            <Ionicons name="chevron-forward" size={13} color={C.primary} />
          </View>
        </View>
      </NeoCard>
    </Pressable>
  );
}

const ACCENT_LOOKUP: Record<string, (C: Palette) => string> = {
  blue: (C) => C.primarySoft,
  lavender: (C) => C.primarySoft,
  mint: (C) => C.successSoft,
  yellow: (C) => C.warningSoft,
  coral: (C) => C.dangerSoft,
};

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.md,
      padding: SPACING.md,
    },
    /** Mirrors NeoButton's pressed feel: sink 2px, smaller hard shadow. */
    pressed: {
      transform: [{ translateY: 2 }],
      opacity: 0.97,
    },
    spriteWrap: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: RADIUS.md,
      borderWidth: 1,
      paddingVertical: SPACING.sm,
      position: "relative",
    },
    equippedStar: {
      position: "absolute",
      top: 6,
      right: 6,
      width: 22,
      height: 22,
      borderRadius: 8,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    body: {
      gap: 5,
      alignItems: "flex-start",
    },
    name: {
      fontFamily: FONT.bold,
      fontSize: 16,
    },
    badge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      borderWidth: 1,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    role: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
    },
    tapRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      marginTop: 2,
      minHeight: 24,
    },
    tapText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
  });