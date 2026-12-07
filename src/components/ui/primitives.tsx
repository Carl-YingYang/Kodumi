/**
 * MIGRATION SHIMS - temporary compatibility aliases over the new core
 * component set (src/components/ui/core.tsx). They keep mid-migration call
 * sites compiling with the OLD component APIs while rendering the NEW design.
 * Every shim must be gone by the end of the overhaul.
 */

import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Text, View, type StyleProp, type TextStyle, type ViewStyle,
} from "react-native";

import { Button as CoreButton, ProgressBar as CoreProgressBar } from "@/components/ui/core";
import { FONT, RADIUS, SPACING, cardShadow, makeText } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";

// ProgressBar keeps its old API surface (was re-exported from primitives).
export { CoreProgressBar as ProgressBar };

// ---------------------------------------------------------------------------
// NeoCard -> Card
// ---------------------------------------------------------------------------
export interface NeoCardProps {
  children: React.ReactNode;
  bg?: string;
  shadow?: number;
  style?: StyleProp<ViewStyle>;
}

export function NeoCard({ children, bg, style, padding }: NeoCardProps & { padding?: number }) {
  const C = useThemeColors();
  return (
    <View
      style={[
        {
          borderRadius: RADIUS.lg,
          borderWidth: 0.5,
          borderColor: C.border,
          backgroundColor: bg ?? C.surface,
          padding: padding ?? SPACING.lg,
        },
        cardShadow(C),
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Chip -> Badge (state tone inferred from the passed bg)
// ---------------------------------------------------------------------------
export interface ChipProps {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: TextStyle;
}

export function Chip({ label, icon, iconColor, bg, style }: ChipProps) {
  const C = useThemeColors();
  let tone: "neutral" | "primary" | "success" | "warning" | "danger" = "neutral";
  if (bg === C.successSoft) tone = "success";
  else if (bg === C.warningSoft) tone = "warning";
  else if (bg === C.dangerSoft) tone = "danger";
  else if (bg === C.primarySoft) tone = "primary";
  const tones = {
    neutral: { bg: C.surfaceAlt, fg: C.textMuted },
    primary: { bg: C.primarySoft, fg: C.primary },
    success: { bg: C.successSoft, fg: C.success },
    warning: { bg: C.warningSoft, fg: C.warning },
    danger: { bg: C.dangerSoft, fg: C.danger },
  };
  const t = tones[tone];
  return (
    <View style={[{
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.pill,
      backgroundColor: bg ?? t.bg,
      alignSelf: "flex-start",
    }, style]}>
      {icon ? <Ionicons name={icon} size={12} color={iconColor ?? t.fg} /> : null}
      <Text style={[styles.chipText, { color: iconColor ?? (bg ? C.text : t.fg) }]}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// SectionTitle
// ---------------------------------------------------------------------------
export interface SectionTitleProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionTitle({ title, subtitle, right, style }: SectionTitleProps) {
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  return (
    <View style={[styles.sectionRow, style]}>
      <View style={{ flex: 1 }}>
        <Text style={text.heading}>{title}</Text>
        {subtitle ? (
          <Text style={text.caption}>{subtitle}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

// ---------------------------------------------------------------------------
// StatTile
// ---------------------------------------------------------------------------
export interface StatTileProps {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg?: string;
  iconColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function StatTile({ label, value, icon, bg, iconColor, style }: StatTileProps) {
  const C = useThemeColors();
  return (
    <NeoCard bg={bg ?? C.primarySoft} style={[styles.statTile, style]}>
      <Ionicons name={icon} size={18} color={iconColor ?? C.textMuted} />
      <Text style={[styles.statValue, { color: C.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: C.textMuted }]}>{label}</Text>
    </NeoCard>
  );
}

// ---------------------------------------------------------------------------
// LoadingView
// ---------------------------------------------------------------------------
export function LoadingView({ label = "Loading..." }: { label?: string }) {
  const C = useThemeColors();
  const text = useMemo(() => makeText(C), [C]);
  return (
    <View style={styles.center}>
      <Text style={text.caption}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// NeoButton -> Button (variant mapping)
// ---------------------------------------------------------------------------
export interface NeoButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "mint" | "lavender" | "yellow" | "coral";
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "sm" | "md" | "lg";
  style?: StyleProp<ViewStyle>;
}

export function NeoButton({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled = false,
  fullWidth = false,
  size = "md",
  style,
}: NeoButtonProps) {
  const mapped: "primary" | "secondary" | "danger" =
    variant === "coral" ? "danger" : variant === "primary" ? "primary" : "secondary";
  return (
    <CoreButton
      label={label}
      onPress={onPress}
      variant={mapped}
      icon={icon}
      disabled={disabled}
      fullWidth={fullWidth}
      size={size}
      style={style}
    />
  );
}

const styles = {
  chipText: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  statTile: {
    flex: 1,
    padding: SPACING.md,
    gap: 6,
  },
  statValue: {
    fontFamily: FONT.bold,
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

export { cardShadow };
