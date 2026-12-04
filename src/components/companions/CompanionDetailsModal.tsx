import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { Chip } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/Toast';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAppState } from '@/state/AppStateProvider';
import { CompanionInfo } from '@/types';

export interface CompanionDetailsModalProps {
  companion: CompanionInfo | null;
  visible: boolean;
  unlocked: boolean;
  selected: boolean;
  /** Called after a successful "Choose" action; the screen closes the modal. */
  onEquipped?: () => void;
  onClose: () => void;
}

/** Motion timings (ms). The exit waits this long before unmounting. */
const ENTER_MS = 300;
const EXIT_MS = 230;

/**
 * Bottom-sheet style companion profile: big animated sprite, role, full
 * personality text and the current state.
 *
 * Motion: the native Modal mounts instantly (`animationType="none"`), then
 * Reanimated fades the dark backdrop in while the sheet glides up from the
 * bottom edge with an ease-out curve. Closing plays the reverse (glide down +
 * fade out) BEFORE unmounting, so nothing pops. All timings honor the OS
 * reduced-motion setting. Closes via backdrop tap, the close button or the
 * Android back gesture/button.
 */
export function CompanionDetailsModal({
  companion,
  visible,
  unlocked,
  selected,
  onEquipped,
  onClose,
}: CompanionDetailsModalProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { show } = useToast();
  const { actions } = useAppState();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  // Snapshot captured at open time so the content stays identical while the
  // exit animation plays (the screen clears `companion` to null on close).
  // Derived during render (React's adjust-state-on-props pattern) so no
  // setState is needed inside effects.
  const [snapshot, setSnapshot] = useState<{
    companion: CompanionInfo;
    unlocked: boolean;
    selected: boolean;
  } | null>(null);
  const [snapKey, setSnapKey] = useState<string | null>(null);
  /** Controls the native Modal; stays true during the exit animation. */
  const [mounted, setMounted] = useState(false);
  /** 0 = fully closed, 1 = fully open. Drives backdrop fade + sheet slide. */
  const progress = useSharedValue(0);

  if (visible && companion) {
    const key = `${companion.id}:${unlocked ? 1 : 0}:${selected ? 1 : 0}`;
    if (key !== snapKey) {
      setSnapKey(key);
      setSnapshot({ companion, unlocked, selected });
    }
    if (!mounted) setMounted(true);
  } else if (snapKey !== null) {
    setSnapKey(null);
  }

  // Drive the open/close motion. The exit animation plays fully before the
  // timer unmounts the native Modal, so nothing pops on close.
  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: visible ? ENTER_MS : EXIT_MS,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [visible, progress]);

  useEffect(() => {
    if (!visible && mounted) {
      const timer = setTimeout(() => setMounted(false), EXIT_MS);
      return () => clearTimeout(timer);
    }
  }, [visible, mounted]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  // Slide from just below the bottom edge; slightly overshoot the sheet's own
  // height so the glide reads as "from off screen" without ever bouncing.
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * (windowHeight * 0.94) }],
  }));

  const choose = async () => {
    if (!snapshot || !snapshot.unlocked || snapshot.selected) return;
    await actions.selectCompanion(snapshot.companion.id);
    show(`${snapshot.companion.name} will join your lessons!`, 'happy');
    onEquipped?.();
  };

  if (!snapshot) return null;
  const active = snapshot.companion;
  const accent = accents[active.accent] ?? C.secondaryBlue;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      accessibilityLabel={`${active.name} companion details`}
    >
      <View style={styles.sheetRoot}>
        {/* Backdrop - fades in/out (animated wrapper, Pressable handles taps) */}
        <Animated.View style={[styles.backdrop, backdropStyle]} pointerEvents="none" />
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          disabled={!visible}
          accessibilityLabel="Close companion details"
          accessibilityRole="button"
        />
        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            {
              backgroundColor: C.background,
              borderColor: C.outline,
              paddingBottom: insets.bottom + SPACING.md,
              maxHeight: windowHeight * 0.86,
            },
          ]}
        >
          {/* Grab handle + close button */}
          <View style={styles.handleRow}>
            <View style={[styles.handle, { backgroundColor: C.textFaint }]} />
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
              style={({ pressed }) => [
                styles.closeButton,
                { borderColor: C.outline, backgroundColor: C.surface },
                pressed && styles.closePressed,
              ]}
            >
              <Ionicons name="close" size={20} color={C.navy} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={[styles.spriteStage, { backgroundColor: accent, borderColor: C.outline }]}>
              <AnimatedSprite companion={active.id} size="hero" float={snapshot.unlocked} />
            </View>

            <View style={styles.titleRow}>
              <Text style={[styles.name, { color: C.navy }]}>{active.name}</Text>
              {snapshot.selected ? (
                <Chip label="Equipped" icon="star" bg={C.primary} />
              ) : snapshot.unlocked ? (
                <Chip label="Unlocked" icon="checkmark" bg={C.mint} />
              ) : (
                <Chip label="Locked" icon="lock-closed" bg={C.lockedBg} />
              )}
            </View>

            <Text style={[styles.role, { color: C.primary }]}>{active.role}</Text>
            <Text style={[styles.personality, { color: C.navy }]}>{active.personality}</Text>

            {snapshot.unlocked ? (
              snapshot.selected ? (
                <View style={[styles.stateBox, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                  <Ionicons name="star" size={16} color={C.navy} />
                  <Text style={[styles.stateText, { color: C.navy }]}>
                    Currently equipped - {active.name} joins your lessons.
                  </Text>
                </View>
              ) : (
                <NeoButton
                  label={`Choose ${active.name}`}
                  icon="happy"
                  size="lg"
                  fullWidth
                  onPress={choose}
                />
              )
            ) : (
              <View style={styles.lockedActions}>
                <NeoButton
                  label="Locked"
                  icon="lock-closed"
                  size="lg"
                  fullWidth
                  disabled
                  onPress={() => {}}
                />
                <Text style={[styles.lockedHint, { color: C.textMuted }]}>
                  {active.unlockHint}
                </Text>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    sheetRoot: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(8, 12, 24, 0.55)',
    },
    sheet: {
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      borderWidth: 2.5,
      borderBottomWidth: 0,
    },
    handleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: SPACING.md,
      paddingHorizontal: SPACING.lg,
    },
    handle: {
      width: 44,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
    },
    closeButton: {
      position: 'absolute',
      right: SPACING.lg,
      top: SPACING.sm,
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closePressed: {
      transform: [{ translateY: 1 }],
    },
    sheetContent: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.md,
    },
    spriteStage: {
      alignSelf: 'center',
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 24,
    },
    role: {
      fontFamily: FONT.bold,
      fontSize: 14,
    },
    personality: {
      fontFamily: FONT.regular,
      fontSize: 14.5,
      lineHeight: 21,
    },
    stateBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      marginTop: SPACING.xs,
    },
    stateText: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      lineHeight: 18,
      flex: 1,
    },
    lockedActions: {
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    lockedHint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
    },
  });
