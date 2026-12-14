/**
 * CoachMark: the one-time, dismissible explainer card shown at the top of a
 * tab the first time the learner visits it (Courses, Games, Market - the Care
 * Room teaches itself through its labeled dock). One short card, plain words,
 * one clear action ("Got it").
 *
 * Seen-state persists in the settings key/value table (`coach_seen:<key>`),
 * device-level by design (the explainer is about the SCREEN, not about the
 * account). Missing/corrupt flags simply show the card again - never crash.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { getSetting, setSetting } from '@/database/repository';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CoachMarkProps {
  /** Ionicons name for the card's leading icon. */
  icon: keyof typeof Ionicons.glyphMap;
  /** One short sentence (max ~12 words) explaining the tab. */
  message: string;
  /** Dismiss handler (persists the seen flag). */
  onDismiss: () => void;
}

export function CoachMark({ icon, message, onDismiss }: CoachMarkProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View
      style={[styles.card, { backgroundColor: C.yellow, borderColor: C.outline, ...neoShadow(3, C.shadow) }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[styles.iconWrap, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <Ionicons name={icon} size={20} color={C.navy} />
      </View>
      <Text style={[styles.message, { color: C.navy }]}>{message}</Text>
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Got it. Dismiss this tip"
        hitSlop={8}
        style={({ pressed }) => [styles.button, { backgroundColor: C.surface, borderColor: C.outline }, pressed && styles.pressed]}
      >
        <Text style={[styles.buttonText, { color: C.navy }]}>Got it</Text>
      </Pressable>
    </View>
  );
}

/** Loads the once-per-tab seen flag and owns dismissing it. */
export function useCoachMark(tabKey: string): {
  visible: boolean;
  dismiss: () => void;
} {
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const seen = await getSetting(`coach_seen:${tabKey}`);
        if (!cancelled) setVisible(seen !== '1');
      } catch {
        if (!cancelled) setVisible(true);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tabKey]);

  const dismiss = useCallback(() => {
    setVisible(false);
    void setSetting(`coach_seen:${tabKey}`, '1').catch(() => {
      // Persistence failure is fine: the card may show again next visit.
    });
  }, [tabKey]);

  // Keep the first render paint stable (no flash) until the flag loads.
  return { visible: visible && loaded, dismiss };
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      // Breathing room on ALL sides: the banner used to sit glued to the
      // status bar (insets.top only) and to the content under it, and it also
      // touched the screen edges left/right - every tab centers its sections
      // behind a 20px gutter, so the banner matches that rhythm and inset.
      alignSelf: 'center',
      width: '100%',
      maxWidth: 560,
      marginTop: SPACING.md,
      marginBottom: SPACING.md,
      marginHorizontal: SPACING.xl,
    },
    iconWrap: {
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    message: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      flex: 1,
      flexShrink: 1,
      minWidth: 0,
    },
    button: {
      minHeight: 36,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    buttonText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    pressed: {
      opacity: 0.85,
    },
  });
