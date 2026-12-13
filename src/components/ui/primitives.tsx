import { Ionicons } from "@expo/vector-icons";
import { useEffect, useMemo } from "react";
import {
    Text,
    View,
    type StyleProp,
    type TextStyle,
    type ViewStyle,
} from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import {
    BORDER_WIDTH,
    FONT,
    RADIUS,
    SPACING,
    accentBg as accentBgOf,
    makeText,
    neoShadow,
} from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";

/** Accent background lookup for the ACTIVE palette. */
export const useAccentBg = (): Record<string, string> =>
  accentBgOf(useThemeColors());

// ---------------------------------------------------------------------------
// NeoCard
// ---------------------------------------------------------------------------
export interface NeoCardProps {
  children: React.ReactNode;
  /** Background color override (defaults to the themed surface). */
  bg?: string;
  shadow?: number;
  style?: StyleProp<ViewStyle>;
}

export function NeoCard({ children, bg, shadow = 4, style }: NeoCardProps) {
  const C = useThemeColors();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: bg ?? C.surface, borderColor: C.outline },
        neoShadow(shadow, C.shadow),
        style,
      ]}
    >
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

export function Chip({
  label,
  icon,
  iconColor,
  bg,
  style,
  textStyle,
}: ChipProps) {
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: bg ?? C.secondaryBlue, borderColor: C.outline },
        style,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={13} color={iconColor ?? C.navy} />
      ) : null}
      <Text style={[text.chip, styles.chipText, textStyle]} numberOfLines={1}>
        {label}
      </Text>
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

export function SectionTitle({
  title,
  subtitle,
  right,
  style,
}: SectionTitleProps) {
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  return (
    <View style={[styles.sectionRow, style]}>
      <View style={{ flex: 1 }}>
        <Text style={[text.heading, { color: C.navy }]}>{title}</Text>
        {subtitle ? (
          <Text style={[text.caption, { marginTop: 2 }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.sectionRight}>{right}</View>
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

export function ProgressBar({
  value,
  max,
  color,
  height = 14,
  style,
}: ProgressBarProps) {
  const C = useThemeColors();
  const ratio = useSharedValue(0);
  useEffect(() => {
    const target = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    ratio.value = withTiming(target, {
      duration: 520,
      easing: Easing.out(Easing.quad),
    });
  }, [value, max, ratio]);

  const fill = useAnimatedStyle(() => ({
    width: `${Math.round(ratio.value * 100)}%`,
  }));

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: C.secondaryBlue, borderColor: C.outline, height },
        style,
      ]}
    >
      <Animated.View
        style={[styles.fill, { backgroundColor: color ?? C.primary }, fill]}
      />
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

export function StatTile({
  label,
  value,
  icon,
  bg,
  iconColor,
  style,
}: StatTileProps) {
  const C = useThemeColors();
  return (
    <NeoCard
      bg={bg ?? C.secondaryBlue}
      shadow={3}
      style={[styles.statTile, style]}
    >
      <View
        style={[
          styles.statIconWrap,
          { borderColor: C.outline, backgroundColor: C.surface },
        ]}
      >
        <Ionicons name={icon} size={18} color={iconColor ?? C.navy} />
      </View>
      <Text
        style={[styles.statValue, { color: C.navy }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      {/* Core metric labels must stay fully readable - never truncated. */}
      <Text style={[styles.statLabel, { color: C.textMuted }]}>{label}</Text>
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// Empty / loading views
// ---------------------------------------------------------------------------
export function LoadingView({ label = "Loading..." }: { label?: string }) {
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  return (
    <View style={styles.center}>
      <Ionicons name="sparkles" size={28} color={C.primary} />
      <Text style={[text.caption, { marginTop: SPACING.sm }]}>{label}</Text>
    </View>
  );
}

const styles = {
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: BORDER_WIDTH,
    padding: SPACING.lg,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    alignSelf: "flex-start",
  },
  chipText: {
    flexShrink: 1,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  /** Shrink-safe wrapper so a long `right` node truncates instead of overflowing. */
  sectionRight: {
    flexShrink: 1,
    minWidth: 0,
  },
  track: {
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: RADIUS.pill,
  },
  statTile: {
    flex: 1,
    padding: SPACING.md,
    gap: 6,
  },
  statIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  statValue: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
  },
  statLabel: {
    fontFamily: FONT.semibold,
    fontSize: 12,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xxl,
  },
} as const;

export { neoShadow };
