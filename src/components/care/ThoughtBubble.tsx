/**
 * ThoughtBubble: icon-only speech bubble above the companion (companions never
 * talk). Shows a need icon (food / ball / moon) when a need is low, and a
 * crossed variant for "not hungry" style denials. Auto-hide is owned by the
 * parent; this component only animates in/out (respecting reduced motion).
 */
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { Z } from '@/constants/z';
import { type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { NeedKey } from '@/features/care/careTypes';

export type BubbleIcon = NeedKey | 'ball';

const NEED_ICON: Record<BubbleIcon, keyof typeof Ionicons.glyphMap> = {
  hunger: 'restaurant',
  happiness: 'basketball',
  energy: 'moon',
  ball: 'basketball',
};

export function ThoughtBubble({
  icon,
  denied,
  visible,
}: {
  icon: BubbleIcon;
  /** Crossed variant ("not hungry" / denial) — a small X badge on the bubble. */
  denied?: boolean;
  visible: boolean;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const progress = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.back(1.4)),
      reduceMotion: ReduceMotion.System,
    });
  }, [visible, progress]);

  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.7 + progress.value * 0.3 }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, bubbleStyle]}>
      <View style={[styles.bubble, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <Ionicons name={NEED_ICON[icon]} size={17} color={C.navy} />
        {denied ? (
          <View style={[styles.denyBadge, { backgroundColor: C.coral, borderColor: C.outline }]}>
            <Ionicons name="close" size={10} color={C.navy} />
          </View>
        ) : null}
      </View>
      <View style={[styles.tail, { backgroundColor: C.surface, borderColor: C.outline }]} />
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      top: -34,
      left: '50%',
      marginLeft: -26,
      width: 52,
      alignItems: 'center',
      zIndex: Z.FLOATING,
    },
    bubble: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      width: 44,
      height: 36,
      borderRadius: 14,
      borderWidth: 2.5,
    },
    denyBadge: {
      position: 'absolute',
      top: -7,
      right: -7,
      width: 17,
      height: 17,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tail: {
      width: 12,
      height: 12,
      borderBottomLeftRadius: 999,
      borderLeftWidth: 2.5,
      borderBottomWidth: 2.5,
      marginTop: -4,
      transform: [{ rotate: '25deg' }],
    },
  });
