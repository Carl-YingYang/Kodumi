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

import { FONT, RADIUS, SPACING, type Palette } from "@/constants/theme";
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
    border: C.outline,
    text: C.navy,
    prefixBg: C.secondaryBlue,
    prefixText: C.navy,
  },
  selected: {
    bg: C.secondaryBlue,
    border: C.primary,
    text: C.navy,
    prefixBg: C.primary,
    prefixText: C.onFill,
  },
  correct: {
    bg: C.mint,
    border: C.success,
    text: C.navy,
    prefixBg: C.success,
    prefixText: C.onFill,
  },
  wrong: {
    bg: C.coral,
    border: C.danger,
    text: C.navy,
    prefixBg: C.danger,
    prefixText: C.onFill,
  },
  muted: {
    bg: C.surface,
    border: C.shadow,
    text: C.textFaint,
    prefixBg: C.disabledBg,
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
 * Answer choice row with an A/B/C/D prefix badge. The status drives the
 * neo-brutalist feedback colors (selected / correct / wrong / muted).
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
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.md,
      minHeight: 52,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      backgroundColor: C.secondaryBlue,
    },
    prefix: {
      width: 30,
      height: 30,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: C.outline,
      alignItems: "center",
      justifyContent: "center",
    },
    prefixText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    label: {
      flex: 1,
      flexShrink: 1,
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
