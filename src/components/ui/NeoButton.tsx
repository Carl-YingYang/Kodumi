import { Ionicons } from "@expo/vector-icons";
import {
    Pressable,
    StyleSheet,
    Text,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import {
    FONT,
    RADIUS,
    SPACING,
    neoShadow,
    type Palette,
} from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";

type Variant =
  | "primary"
  | "secondary"
  | "mint"
  | "lavender"
  | "yellow"
  | "coral";

const VARIANTS: Record<Variant, (C: Palette) => { bg: string; fg: string }> = {
  primary: (C) => ({ bg: C.primary, fg: C.onFill }),
  secondary: (C) => ({ bg: C.secondaryBlue, fg: C.navy }),
  mint: (C) => ({ bg: C.mint, fg: C.navy }),
  lavender: (C) => ({ bg: C.lavender, fg: C.navy }),
  yellow: (C) => ({ bg: C.yellow, fg: C.navy }),
  coral: (C) => ({ bg: C.coral, fg: C.navy }),
};

export interface NeoButtonProps {
  label: string;
  onPress: () => void;
  /** Optional press-and-hold hooks (used by hold-to-pet interactions). */
  onPressIn?: () => void;
  onPressOut?: () => void;
  variant?: Variant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: "sm" | "md" | "lg";
  /** Max label lines (2 lets long labels wrap instead of truncating). */
  labelLines?: number;
  style?: StyleProp<ViewStyle>;
  /**
   * Overrides the accessible name when the visible label alone lacks context
   * (e.g. "Continue" alone says nothing about WHICH lesson starts).
   */
  accessibilityLabel?: string;
  /** Extra context announced after the accessible name. */
  accessibilityHint?: string;
}

/** Chunky neo-brutalist button with visible pressed and disabled states. */
export function NeoButton({
  label,
  onPress,
  onPressIn,
  onPressOut,
  variant = "primary",
  icon,
  disabled = false,
  fullWidth = false,
  size = "md",
  labelLines = 1,
  style,
  accessibilityLabel,
  accessibilityHint,
}: NeoButtonProps) {
  const C = useThemeColors();
  const v = VARIANTS[variant](C);
  const pad = size === "lg" ? 18 : size === "sm" ? 10 : 14;
  const font = size === "lg" ? 18 : size === "sm" ? 13 : 15;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: disabled ? C.disabledBg : v.bg,
          borderColor: C.outline,
          paddingVertical: pad,
          paddingHorizontal: pad + 8,
        },
        fullWidth && { alignSelf: "stretch" },
        !disabled && neoShadow(4, C.shadow),
        !disabled && pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={font + 2}
          color={disabled ? C.textFaint : v.fg}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          { fontSize: font, color: disabled ? C.textFaint : v.fg },
        ]}
        numberOfLines={labelLines}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 2.5,
    minHeight: 44,
  },
  pressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 2, height: 2 },
  },
  label: {
    fontFamily: FONT.extrabold,
    letterSpacing: 0.2,
    // Long labels shrink inside the row instead of pushing the button wider
    // (labelLines={2} lets a specific call wrap to two lines).
    flexShrink: 1,
  },
});
