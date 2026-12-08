import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon, type CurrencyIconSize } from './CurrencyIcon';
import { formatInkbits, inkbitsA11yLabel } from '@/features/market/economy/currency';

type Variant = 'inline' | 'pill' | 'large';

export interface InkbitsAmountProps {
  /** Current balance or price. */
  value: number;
  variant?: Variant;
  /** Compact "12.4K" formatting for tight spaces (inline/pill). */
  compact?: boolean;
  /** Screen-reader override (defaults to "<amount> Inkbits"). */
  accessibilityLabel?: string;
}

const COUNT_UP_MS = 550;
const FLOAT_HOLD_MS = 700;
/**
 * Icon + formatted Inkbits amount. Variants: inline (icon+number), pill
 * (bordered soft pill) and large (wallet card). The number counts up/down on
 * change and a brief "+N"/"-N" float marks gains and spends. All motion is
 * skipped when the user prefers reduced motion - the new number just appears.
 */
export function InkbitsAmount({
  value,
  variant = 'inline',
  compact = false,
  accessibilityLabel,
}: InkbitsAmountProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reduceMotion = useReducedMotion();

  const [display, setDisplay] = useState(value);
  // Source for the count-up animation (may lag behind `value` mid-animation).
  const displayRef = useRef(value);
  // Previous committed value, used only to compute the +/- float delta.
  const prevValueRef = useRef(value);
  const [floatDelta, setFloatDelta] = useState<number | null>(null);
  const floatVisible = useSharedValue(0);

  // Animated count-up toward the latest value (skipped with reduced motion).
  // All setState happens inside async rAF callbacks, never synchronously.
  useEffect(() => {
    if (reduceMotion) {
      const raf = requestAnimationFrame(() => {
        displayRef.current = value;
        setDisplay(value);
      });
      return () => cancelAnimationFrame(raf);
    }
    const from = displayRef.current;
    if (from === value) return;
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - start) / COUNT_UP_MS);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(from + (value - from) * eased);
      displayRef.current = next;
      setDisplay(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduceMotion]);

  // Brief "+N" / "-N" float on change (skipped with reduced motion).
  useEffect(() => {
    const prev = prevValueRef.current;
    prevValueRef.current = value;
    if (prev === value) return undefined;
    const delta = value - prev;
    const raf = requestAnimationFrame(() => {
      setFloatDelta(delta);
      if (!reduceMotion) {
        floatVisible.value = withSequence(
          withTiming(1, { duration: 140, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
          withDelay(
            FLOAT_HOLD_MS,
            withTiming(0, { duration: 260, reduceMotion: ReduceMotion.System }),
          ),
        );
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [value, reduceMotion, floatVisible]);

  const floatStyle = useAnimatedStyle(() => ({
    opacity: floatVisible.value,
    transform: [{ translateY: (1 - floatVisible.value) * -14 }],
  }));

  const iconSize: CurrencyIconSize = variant === 'large' ? 48 : variant === 'pill' ? 16 : 20;
  const formatted = formatInkbits(display, { compact: compact && variant !== 'large' });
  const a11y = accessibilityLabel ?? inkbitsA11yLabel(value);
  const showFloat = floatDelta !== null && floatDelta !== 0;

  const numberNode = (
    <Text
      style={[styles[`${variant}Value`], { color: C.navy }]}
      accessibilityLabel={a11y}
    >
      {formatted}
    </Text>
  );

  if (variant === 'large') {
    return (
      <View style={styles.largeRow}>
        <CurrencyIcon size={iconSize} />
        <View style={styles.largeBody}>
          <Text style={[styles.largeLabel, { color: C.textMuted }]}>Your Inkbits</Text>
          {numberNode}
        </View>
        {showFloat ? <FloatTag delta={floatDelta} style={floatStyle} styles={styles} C={C} /> : null}
      </View>
    );
  }

  return (
    <View style={variant === 'pill' ? [styles.pill, styles.relative] : styles.inlineRow}>
      <CurrencyIcon size={iconSize} />
      {numberNode}
      {showFloat ? <FloatTag delta={floatDelta} style={floatStyle} styles={styles} C={C} /> : null}
    </View>
  );
}

function FloatTag({
  delta,
  style,
  styles,
  C,
}: {
  delta: number;
  style: unknown;
  styles: MarketStyles;
  C: Palette;
}) {
  return (
    <Animated.View pointerEvents="none" style={[styles.floatWrap, style as never]} accessible={false}>
      <Text style={[styles.floatText, { color: delta > 0 ? C.success : C.danger }]} accessible={false}>
        {delta > 0
          ? `+${formatInkbits(delta, { compact: true })}`
          : formatInkbits(delta, { compact: true })}
      </Text>
    </Animated.View>
  );
}

type MarketStyles = ReturnType<typeof makeStyles>;

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    inlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: C.inkbitSoft,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 6,
      minHeight: 34,
    },
    relative: {
      position: 'relative',
    },
    largeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    largeBody: {
      flex: 1,
    },
    inlineValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    pillValue: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    largeLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    largeValue: {
      fontFamily: FONT.extrabold,
      fontSize: 30,
      lineHeight: 36,
    },
    floatWrap: {
      position: 'absolute',
      right: 0,
      top: -18,
    },
    floatText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
  });
