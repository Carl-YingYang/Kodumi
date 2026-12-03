import { Text, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';

type Variant = 'primary' | 'secondary' | 'mint' | 'lavender' | 'yellow' | 'coral';

const VARIANTS: Record<Variant, { bg: string; fg: string }> = {
  primary: { bg: COLORS.primary, fg: COLORS.white },
  secondary: { bg: COLORS.secondaryBlue, fg: COLORS.navy },
  mint: { bg: COLORS.mint, fg: COLORS.navy },
  lavender: { bg: COLORS.lavender, fg: COLORS.navy },
  yellow: { bg: COLORS.yellow, fg: COLORS.navy },
  coral: { bg: COLORS.coral, fg: COLORS.navy },
};

export interface NeoButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

/** Chunky neo-brutalist button with visible pressed and disabled states. */
export function NeoButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  fullWidth = false,
  size = 'md',
  style,
}: NeoButtonProps) {
  const v = VARIANTS[variant];
  const pad = size === 'lg' ? 18 : size === 'sm' ? 10 : 14;
  const font = size === 'lg' ? 18 : size === 'sm' ? 13 : 15;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor: disabled ? COLORS.disabledBg : v.bg,
          paddingVertical: pad,
          paddingHorizontal: pad + 8,
        },
        fullWidth && { alignSelf: 'stretch' },
        !disabled && neoShadow(4, COLORS.shadow),
        !disabled && pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={font + 2}
          color={disabled ? COLORS.textFaint : v.fg}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          { fontSize: font, color: disabled ? COLORS.textFaint : v.fg },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    minHeight: 44,
  },
  pressed: {
    transform: [{ translateY: 2 }],
    shadowOffset: { width: 2, height: 2 },
  },
  label: {
    fontFamily: FONT.extrabold,
    color: COLORS.navy,
    letterSpacing: 0.2,
  },
});
