import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompanionInfo } from '@/types';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { NeoButton } from '@/components/ui/NeoButton';
import { ACCENT_BG } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';

export interface CompanionDetailsModalProps {
  visible: boolean;
  /** Companion to show; null while closing / before opening. */
  companion: CompanionInfo | null;
  unlocked: boolean;
  /** True when this companion is the currently equipped one. */
  equipped: boolean;
  onClose: () => void;
  /** Equip action (only reachable for unlocked, non-equipped companions). */
  onEquip: (companion: CompanionInfo) => void;
}

/**
 * Bottom sheet with the full companion profile: large animated sprite, role,
 * personality, exact unlock requirement and the equip action.
 *
 * Dismissal: close button, tap on the backdrop or Android hardware back
 * (Modal onRequestClose). Content scrolls when it outgrows the sheet and the
 * layout respects the bottom safe area. Exit plays through a short Reanimated
 * slide before the sheet unmounts.
 */
export function CompanionDetailsModal({
  visible,
  companion,
  unlocked,
  equipped,
  onClose,
  onEquip,
}: CompanionDetailsModalProps) {
  const insets = useSafeAreaInsets();
  const [render, setRender] = useState(visible);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [sheetH, setSheetH] = useState(0);
  const progress = useSharedValue(0);

  // Mount/unmount follows `visible` (React-documented "adjusting state when a
  // prop changes" render-phase pattern - no setState inside effects).
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) setRender(true);
  }

  useEffect(() => {
    if (visible) {
      progress.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
      return;
    }
    // Animate out, then unmount after the slide finishes.
    if (render) {
      progress.value = withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) });
      const timer = setTimeout(() => setRender(false), 230);
      return () => clearTimeout(timer);
    }
  }, [visible, render, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value * 0.45 }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * (sheetH + 48) }],
  }));

  if (!render || !companion) return null;

  const accentBg = ACCENT_BG[companion.accent] ?? COLORS.secondaryBlue;

  const status = equipped
    ? { label: 'Equipped', icon: 'star' as const, bg: COLORS.mint, iconColor: COLORS.gold }
    : unlocked
      ? { label: 'Unlocked', icon: 'checkmark' as const, bg: COLORS.mint, iconColor: COLORS.success }
      : { label: 'Locked', icon: 'lock-closed' as const, bg: COLORS.lockedBg, iconColor: COLORS.textMuted };

  return (
    <Modal visible={render} transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill}>
        {/* Backdrop: tap outside to dismiss */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close companion details" />
        </Animated.View>

        {/* Bottom sheet */}
        <View style={styles.sheetAnchor} pointerEvents="box-none">
          <Animated.View
            style={[styles.sheet, neoShadow(6, COLORS.shadow), sheetStyle]}
            onLayout={(e) => setSheetH(e.nativeEvent.layout.height)}
          >
            <View style={styles.grabberRow}>
              <View style={styles.grabber} />
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.closeButton}
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color={COLORS.navy} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.sheetContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <View style={[styles.spriteWrap, { backgroundColor: accentBg }]}>
                <AnimatedSprite companion={companion.id} size="hero" float={unlocked} />
              </View>
              <Text style={styles.name}>{companion.name}</Text>
              <Text style={styles.role}>{companion.role}</Text>
              <View style={[styles.statusChip, { backgroundColor: status.bg }]}>
                <Ionicons name={status.icon} size={12} color={status.iconColor} />
                <Text style={styles.statusText}>{status.label}</Text>
              </View>
              <Text style={styles.personality}>{companion.personality}</Text>
              {!unlocked ? (
                <View style={styles.lockNote}>
                  <Ionicons name="lock-closed" size={15} color={COLORS.navy} />
                  <Text style={styles.lockNoteText}>{companion.unlockHint}</Text>
                </View>
              ) : null}
            </ScrollView>

            {/* Pinned action area */}
            <View style={[styles.actionArea, { paddingBottom: Math.max(insets.bottom, SPACING.lg) }]}>
              {unlocked && !equipped ? (
                <NeoButton
                  label={`Choose ${companion.name}`}
                  variant="primary"
                  icon="happy"
                  fullWidth
                  onPress={() => onEquip(companion)}
                />
              ) : equipped ? (
                <View style={styles.statusNote}>
                  <Ionicons name="star" size={15} color={COLORS.gold} />
                  <Text style={styles.statusNoteText}>Currently equipped</Text>
                </View>
              ) : (
                <View style={styles.statusNote}>
                  <Ionicons name="lock-closed" size={15} color={COLORS.textMuted} />
                  <Text style={[styles.statusNoteText, styles.statusNoteLocked]}>Keep learning to unlock</Text>
                </View>
              )}
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: COLORS.navy,
  },
  sheetAnchor: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '86%',
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
    position: 'relative',
  },
  grabber: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.shadow,
  },
  closeButton: {
    position: 'absolute',
    right: SPACING.lg,
    top: SPACING.sm,
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.secondaryBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
  },
  spriteWrap: {
    width: 224,
    height: 216,
    borderRadius: RADIUS.lg,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: FONT.extrabold,
    fontSize: 22,
    color: COLORS.navy,
    marginTop: SPACING.xs,
  },
  role: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: COLORS.primary,
    textAlign: 'center',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusText: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.navy,
  },
  personality: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  lockNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    alignSelf: 'stretch',
    backgroundColor: COLORS.lockedBg,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  lockNoteText: {
    flex: 1,
    fontFamily: FONT.bold,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.navy,
  },
  actionArea: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    borderTopWidth: 2,
    borderTopColor: COLORS.shadow,
  },
  statusNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    minHeight: 48,
    backgroundColor: COLORS.lockedBg,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
  },
  statusNoteText: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.navy,
  },
  statusNoteLocked: {
    fontFamily: FONT.bold,
    color: COLORS.textMuted,
  },
});