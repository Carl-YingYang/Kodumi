import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import {
    Pressable,
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { FONT, RADIUS, SPACING, TOUCH_TARGET, type Palette } from "@/constants/theme";
import { useThemeColors } from "@/state/ThemeProvider";

export type ChoiceStatus = "idle" | "selected" | "correct" | "wrong" | "muted";

const statusStyles = (
  C: Palette,
): Record<
  ChoiceStatus,
  {
    bg: string;
    border: string;
    text: string;
    prefixBg: string;
    prefixText: string;
  }
> => ({
  idle: {
    bg: C.surface,
    border: C.border,
    text: C.text,
    prefixBg: C.surfaceAlt,
    prefixText: C.textMuted,
  },
  selected: {
    bg: C.primarySoft,
    border: C.primary,
    text: C.text,
    prefixBg: C.primary,
    prefixText: C.onPrimary,
  },
  correct: {
    bg: C.successSoft,
    border: C.success,
    text: C.text,
    prefixBg: C.success,
    prefixText: C.onPrimary,
  },
  wrong: {
    bg: C.dangerSoft,
    border: C.danger,
    text: C.text,
    prefixBg: C.danger,
    prefixText: C.onPrimary,
  },
  muted: {
    bg: C.surface,
    border: C.border,
    text: C.textFaint,
    prefixBg: C.surfaceAlt,
    prefixText: C.textFaint,
  },
});

export interface ChoiceOptionProps {
  label: string;
  index: number;
  status: ChoiceStatus;
  onPress: () => void;
  disabled?: boolean;
  multiline?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Answer choice row with an A/B/C/D prefix. Status drives a quiet state
 * treatment (selected / correct / wrong / muted); color is never the only
 * signal (check/close icons confirm the state).
 */
export function ChoiceOption({
  label,
  index,
  status,
  onPress,
  disabled = false,
  multiline = false,
  style,
}: ChoiceOptionProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const s = statusStyles(C)[status];
  const prefix = String.fromCharCode(65 + Math.min(index, 25));
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Choice ${prefix}: ${label}`}
      accessibilityState={{ disabled, selected: status === "selected" }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: s.bg, borderColor: s.border },
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={[styles.prefix, { backgroundColor: s.prefixBg }]}>
        <Text style={[styles.prefixText, { color: s.prefixText }]}>
          {prefix}
        </Text>
      </View>
      <Text
        style={[
          styles.label,
          multiline ? styles.labelMultiline : styles.labelSingle,
          { color: s.text },
        ]}
        numberOfLines={multiline ? undefined : 2}
      >
        {label}
      </Text>
      {status === "correct" ? (
        <Ionicons name="checkmark-circle" size={18} color={C.success} />
      ) : null}
      {status === "wrong" ? (
        <Ionicons name="close-circle" size={18} color={C.danger} />
      ) : null}
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    base: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
      borderWidth: 1,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.md,
      minHeight: TOUCH_TARGET,
    },
    pressed: {
      backgroundColor: C.surfaceAlt,
    },
    prefix: {
      width: 28,
      height: 28,
      borderRadius: RADIUS.sm,
      alignItems: "center",
      justifyContent: "center",
    },
    prefixText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    label: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 15,
    },
    labelSingle: {
      lineHeight: 20,
    },
    labelMultiline: {
      fontFamily: FONT.mono,
      fontSize: 13.5,
      lineHeight: 21,
    },
  });
