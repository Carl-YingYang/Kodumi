/**
 * Shared exercise motion primitives: quick, purposeful micro-interactions on
 * the existing Reanimated infrastructure. Both respect the system
 * reduced-motion setting (they render statically instead of moving) and are
 * fast enough to never delay interaction.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

/** Snappy settle spring: lands quickly, never bouncy enough to distract. */
const SETTLE_SPRING = { damping: 20, stiffness: 300, mass: 0.8 };
/** Gentle press spring for the scale-down feel. */
const PRESS_SPRING = { damping: 26, stiffness: 420, mass: 0.6 };

export interface PopInProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Starting scale (default 0.72). */
  from?: number;
}

/**
 * One-shot pop-in: springs a child from a smaller scale to its natural size
 * when it mounts. Use with a changing `key` to replay on state changes
 * (e.g. a word landing in a sentence, a pair locking in).
 */
export function PopIn({ children, style, from = 0.72 }: PopInProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : from);
  useEffect(() => {
    if (reduced) {
      scale.value = 1;
      return;
    }
    scale.value = withSpring(1, SETTLE_SPRING);
  }, [reduced, scale]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children?: ReactNode | ((pressed: boolean) => ReactNode);
  /** Styles for the scaled surface (same role as a Pressable style). */
  style?: StyleProp<ViewStyle>;
  /**
   * Styles applied to the OUTER Pressable frame instead of the scaled inner
   * view. Required when the touch target itself must carry layout styles
   * (e.g. absolute-fill drop zones): positioning the inner view alone leaves
   * the Pressable frame at zero height, which is untappable on Android/iOS.
   */
  containerStyle?: StyleProp<ViewStyle>;
  /** Extra styles applied while pressed (color/opacity feedback). */
  pressedStyle?: StyleProp<ViewStyle>;
}

/**
 * A Pressable whose surface springs subtly down while held and back up on
 * release — communicates "this is grabbable" without delaying the tap.
 * With reduced motion it behaves exactly like a plain Pressable.
 */
export function PressableScale({
  children,
  style,
  containerStyle,
  pressedStyle,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressableScaleProps) {
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);

  const handlePressIn = useCallback(
    (event: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) => {
      setPressed(true);
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values are mutated by design
      if (!reduced && !disabled) scale.value = withSpring(0.96, PRESS_SPRING);
      onPressIn?.(event);
    },
    [reduced, disabled, scale, onPressIn],
  );
  const handlePressOut = useCallback(
    (event: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) => {
      setPressed(false);
      // eslint-disable-next-line react-hooks/immutability -- Reanimated shared values are mutated by design
      if (!reduced && !disabled) scale.value = withSpring(1, SETTLE_SPRING);
      onPressOut?.(event);
    },
    [reduced, disabled, scale, onPressOut],
  );

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={containerStyle}
    >
      <Animated.View style={[style, animated, pressed && pressedStyle]}>
        {typeof children === 'function' ? children(pressed) : children}
      </Animated.View>
    </Pressable>
  );
}
