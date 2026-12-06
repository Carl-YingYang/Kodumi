import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface NeoInputProps extends TextInputProps {
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
  /**
   * Renders an eye / eye-off toggle next to the text (only when the input is
   * secure). Used by password fields so players can verify what they typed.
   */
  secureToggle?: boolean;
}

const MIN_HEIGHT = 48;

/** Neo-brutalist text input with the app's border/shadow language. */
export function NeoInput({
  invalid = false,
  style,
  secureToggle = false,
  secureTextEntry = false,
  ...rest
}: NeoInputProps) {
  const C = useThemeColors();
  const [showPassword, setShowPassword] = useState(false);
  const withToggle = secureToggle && secureTextEntry;
  const effectiveSecure = withToggle ? !showPassword : secureTextEntry;

  const textStyle: TextStyle = {
    flex: 1,
    color: C.navy,
    fontFamily: FONT.regular,
    fontSize: 15,
    paddingVertical: 13,
    minHeight: MIN_HEIGHT,
  };

  const input = (
    <TextInput
      placeholderTextColor={C.textFaint}
      secureTextEntry={effectiveSecure}
      style={[
        {
          borderWidth: 2.5,
          borderRadius: RADIUS.md,
          borderColor: invalid ? C.danger : C.outline,
          backgroundColor: C.surface,
          color: C.navy,
          paddingHorizontal: SPACING.md,
          paddingVertical: 13,
          fontFamily: FONT.regular,
          fontSize: 15,
          minHeight: MIN_HEIGHT,
        },
        neoShadow(3, C.shadow),
        style,
      ]}
      {...rest}
    />
  );

  if (!withToggle) return input;

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 2.5,
          borderRadius: RADIUS.md,
          borderColor: invalid ? C.danger : C.outline,
          backgroundColor: C.surface,
          paddingLeft: SPACING.md,
          minHeight: MIN_HEIGHT,
        },
        neoShadow(3, C.shadow),
        style,
      ]}
    >
      <TextInput
        placeholderTextColor={C.textFaint}
        secureTextEntry={effectiveSecure}
        style={textStyle}
        {...rest}
      />
      <Pressable
        onPress={() => setShowPassword((visible) => !visible)}
        accessibilityRole="button"
        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
        accessibilityState={{ selected: showPassword }}
        hitSlop={6}
        style={({ pressed }) => ({
          width: 46,
          height: MIN_HEIGHT,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Ionicons
          name={showPassword ? 'eye-off' : 'eye'}
          size={20}
          color={C.textMuted}
        />
      </Pressable>
    </View>
  );
}

/** Form label above a NeoInput. */
export function NeoFieldLabel({ text }: { text: string }) {
  const C = useThemeColors();
  const style: TextStyle = {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: C.textMuted,
    marginBottom: 6,
  };
  return <Text style={style}>{text}</Text>;
}
