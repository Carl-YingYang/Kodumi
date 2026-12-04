import { useEffect } from 'react';
import { Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, FONT, RADIUS, SPACING, TEXT, neoBorder, neoShadow } from '@/constants/theme';

// ---------------------------------------------------------------------------
// Accent mapping
// ---------------------------------------------------------------------------
export const ACCENT_BG: Record<string, string> = {
  blue: COLORS.secondaryBlue,
  lavender: COLORS.lavender,
  mint: COLORS.mint,
  yellow: COLORS.yellow,
  coral: COLORS.coral,
};

// ---------------------------------------------------------------------------
// NeoCard
// ---------------------------------------------------------------------------
export interface NeoCardProps {
  children: React.ReactNode;
  /** Background color override (defaults to white surface). */
  bg?: string;
  shadow?: number;
  style?: StyleProp<ViewStyle>;
}

export function NeoCard({ children, bg = COLORS.surface, shadow = 4, style }: NeoCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: bg }, neoShadow(shadow), style]}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Chip
// ---------------------------------------------------------------------------
export interface ChipProps {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: TextStyle;
}

export function Chip({ label, icon, iconColor = COLORS.navy, bg = COLORS.secondaryBlue, style, textStyle }: ChipProps) {
  return (
    <View style={[styles.chip, { backgroundColor: bg }, style]}>
      {icon ? <Ionicons name={icon} size={13} color={iconColor} /> : null}
      <Text style={[TEXT.chip, textStyle]}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Section title
// ---------------------------------------------------------------------------
export interface SectionTitleProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionTitle({ title, subtitle, right, style }: SectionTitleProps) {
  return (
    <View style={[styles.sectionRow, style]}>
      <View style={{ flex: 1 }}>
        <Text style={TEXT.heading}>{title}</Text>
        {subtitle ? <Text style={[TEXT.caption, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Animated progress bar
// ---------------------------------------------------------------------------
export interface ProgressBarProps {
  value: number;
  max: number;
  color?: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function ProgressBar({ value, max, color = COLORS.primary, height = 14, style }: ProgressBarProps) {
  const ratio = useSharedValue(0);
  useEffect(() => {
    const target = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    ratio.value = withTiming(target, { duration: 520, easing: Easing.out(Easing.quad) });
  }, [value, max, ratio]);

  const fill = useAnimatedStyle(() => ({
    width: `${Math.round(ratio.value * 100)}%`,
  }));

  return (
    <View style={[styles.track, { height }, style]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Stat tile
// ---------------------------------------------------------------------------
export interface StatTileProps {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg?: string;
  iconColor?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Global summary tile. Sizing is controlled by the caller via `style` (the
 * Progress screen uses a responsive 2x2 grid on phone widths), so labels are
 * never forced onto a single cramped row. Essential labels wrap instead of
 * clipping; values stay on one line and shrink to fit when large.
 */
export function StatTile({ label, value, icon, bg = COLORS.secondaryBlue, iconColor = COLORS.navy, style }: StatTileProps) {
  return (
    <NeoCard bg={bg} shadow={3} style={[styles.statTile, style]}>
      <View style={styles.statIconWrap}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Empty / loading views
// ---------------------------------------------------------------------------
export function LoadingView({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.center}>
      <Ionicons name="sparkles" size={28} color={COLORS.primary} />
      <Text style={[TEXT.caption, { marginTop: SPACING.sm }]}>{label}</Text>
    </View>
  );
}

const styles = {
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    padding: SPACING.lg,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    borderColor: COLORS.navy,
    alignSelf: 'flex-start',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  track: {
    backgroundColor: COLORS.secondaryBlue,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    borderColor: COLORS.navy,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  statTile: {
    alignItems: 'flex-start',
    padding: SPACING.lg,
    gap: 6,
    minHeight: 112,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontFamily: FONT.extrabold,
    fontSize: 22,
    color: COLORS.navy,
  },
  statLabel: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxl,
  },
} as const;

export { neoBorder, neoShadow };