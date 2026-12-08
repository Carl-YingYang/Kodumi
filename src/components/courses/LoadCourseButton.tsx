import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type LoadButtonState = 'load' | 'continue' | 'coming-soon';

export interface LoadCourseButtonProps {
  state: LoadButtonState;
  /** Runs the enroll + activate + navigate action. Rejecting keeps the modal open. */
  onAction: () => Promise<void>;
}

const LABELS: Record<LoadButtonState, string> = {
  load: 'Load course',
  continue: 'Continue on Home',
  'coming-soon': 'Coming soon',
};

/**
 * Sticky preview action bar. "Load course" / "Continue on Home" run the real
 * enroll-and-navigate action with a brief loading state; coming-soon courses
 * get a disabled button. Failures show an inline error and keep the modal open.
 */
export function LoadCourseButton({ state, onAction }: LoadCourseButtonProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const disabled = state === 'coming-soon' || loading;

  const handlePress = useCallback(async () => {
    if (disabled) return;
    setLoading(true);
    setError(null);
    try {
      await onAction();
    } catch {
      setError('Could not load the course. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [disabled, onAction]);

  const label = loading ? 'Loading...' : LABELS[state];
  const fg = state === 'coming-soon' ? C.textFaint : C.onFill;
  const bg = state === 'coming-soon' ? C.disabledBg : C.primary;

  return (
    <View style={styles.wrap}>
      {error ? (
        <View
          style={[styles.error, { backgroundColor: C.coral, borderColor: C.outline }]}
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
        >
          <Ionicons name="alert-circle" size={14} color={C.danger} />
          <Text style={[styles.errorText, { color: C.navy }]}>{error}</Text>
        </View>
      ) : null}
      <Pressable
        onPress={handlePress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={LABELS[state]}
        accessibilityState={{ disabled, busy: loading }}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: bg, borderColor: C.outline },
          state !== 'coming-soon' && !loading && pressed && styles.pressed,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={fg} />
        ) : (
          <Ionicons
            name={state === 'coming-soon' ? 'time' : 'play'}
            size={16}
            color={fg}
          />
        )}
        <Text style={[styles.label, { color: fg }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.sm,
    },
    error: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 7,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
      flex: 1,
    },
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      minHeight: 50,
      paddingHorizontal: SPACING.lg,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    label: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
  });
