import { Text, TextInput, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface NeoInputProps extends TextInputProps {
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Neo-brutalist text input with the app's border/shadow language. */
export function NeoInput({ invalid = false, style, ...rest }: NeoInputProps) {
  const C = useThemeColors();
  return (
    <TextInput
      placeholderTextColor={C.textFaint}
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
          minHeight: 48,
        },
        neoShadow(3, C.shadow),
        style,
      ]}
      {...rest}
    />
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
