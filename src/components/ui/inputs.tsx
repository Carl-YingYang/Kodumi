import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { FONT, RADIUS, SPACING, TOUCH_TARGET } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface TextFieldProps extends TextInputProps {
  label: string;
  invalid?: boolean;
  error?: string | null;
  hint?: string;
  style?: StyleProp<ViewStyle>;
  /** Renders an eye / eye-off toggle (password fields). */
  secureToggle?: boolean;
}

/** Text input with a visible label, inline error and optional password toggle. */
export function TextField({
  label,
  invalid = false,
  error,
  hint,
  style,
  secureToggle = false,
  secureTextEntry = false,
  ...rest
}: TextFieldProps) {
  const C = useThemeColors();
  const [showPassword, setShowPassword] = useState(false);
  const withToggle = secureToggle && secureTextEntry;
  const effectiveSecure = withToggle ? !showPassword : secureTextEntry;

  const labelStyle: TextStyle = {
    fontFamily: FONT.semibold,
    fontSize: 14,
    color: C.textMuted,
    marginBottom: 6,
  };

  const inputStyle: StyleProp<TextStyle> = {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: error ? C.danger : C.border,
    backgroundColor: C.surface,
    color: C.text,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
    fontFamily: FONT.regular,
    fontSize: 15,
    minHeight: TOUCH_TARGET,
  };

  return (
    <View style={styles.field}>
      <Text style={labelStyle}>{label}</Text>
      {withToggle ? (
        <View
          style={[
            styles.toggleRow,
            { borderColor: error ? C.danger : C.border, backgroundColor: C.surface },
          ]}
        >
          <TextInput
            placeholderTextColor={C.textFaint}
            secureTextEntry={effectiveSecure}
            style={[styles.toggleInput, { color: C.text }] as TextStyle}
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
              height: '100%',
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
      ) : (
        <TextInput
          placeholderTextColor={C.textFaint}
          secureTextEntry={secureTextEntry}
          style={[inputStyle, style]}
          {...rest}
        />
      )}
      {error ? (
        <Text style={[styles.hintText, { color: C.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={[styles.hintText, { color: C.textFaint }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Small label used above standalone controls (no input). */
export function FieldLabel({ text }: { text: string }) {
  const C = useThemeColors();
  return (
    <Text style={{ fontFamily: FONT.semibold, fontSize: 14, color: C.textMuted, marginBottom: 6 }}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 0,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingLeft: SPACING.lg,
    minHeight: TOUCH_TARGET,
  },
  toggleInput: {
    flex: 1,
    fontFamily: FONT.regular,
    fontSize: 15,
    paddingVertical: 13,
    minHeight: TOUCH_TARGET,
  },
  hintText: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
  },
});
