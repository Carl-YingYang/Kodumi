import { Text, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';

export type ChoiceStatus = 'idle' | 'selected' | 'correct' | 'wrong' | 'muted';

const STATUS_STYLES: Record<ChoiceStatus, { bg: string; border: string; text: string; prefixBg: string; prefixText: string }> = {
  idle: { bg: COLORS.surface, border: COLORS.navy, text: COLORS.navy, prefixBg: COLORS.secondaryBlue, prefixText: COLORS.navy },
  selected: { bg: COLORS.secondaryBlue, border: COLORS.primary, text: COLORS.navy, prefixBg: COLORS.primary, prefixText: COLORS.white },
  correct: { bg: COLORS.mint, border: COLORS.navy, text: COLORS.navy, prefixBg: COLORS.success, prefixText: COLORS.white },
  wrong: { bg: COLORS.coral, border: COLORS.navy, text: COLORS.navy, prefixBg: COLORS.danger, prefixText: COLORS.white },
  muted: { bg: COLORS.surface, border: COLORS.shadow, text: COLORS.textFaint, prefixBg: COLORS.disabledBg, prefixText: COLORS.textFaint },
};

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
export function ChoiceOption({ label, index, status, onPress, disabled = false, multiline = false, style }: ChoiceOptionProps) {
  const s = STATUS_STYLES[status];
  const prefix = String.fromCharCode(65 + Math.min(index, 25));
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Choice ${prefix}: ${label}`}
      accessibilityState={{ disabled, selected: status === 'selected' }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: s.bg, borderColor: s.border },
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      <View style={[styles.prefix, { backgroundColor: s.prefixBg }]}>
        <Text style={[styles.prefixText, { color: s.prefixText }]}>{prefix}</Text>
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
      {status === 'correct' ? <Ionicons name="checkmark-circle" size={18} color={COLORS.success} /> : null}
      {status === 'wrong' ? <Ionicons name="close-circle" size={18} color={COLORS.danger} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 2.5,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    minHeight: 52,
  },
  pressed: {
    transform: [{ translateY: 1 }],
    backgroundColor: COLORS.secondaryBlue,
  },
  prefix: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefixText: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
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
