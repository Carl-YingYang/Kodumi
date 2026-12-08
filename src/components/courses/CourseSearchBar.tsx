import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  /** Placeholder text (defaults to the course catalog wording). */
  placeholder?: string;
  /** Screen-reader label (defaults to the course catalog wording). */
  accessibilityLabel?: string;
}

/** Search field with an inline clear button. Filters live in the chips row. */
export function CourseSearchBar({
  value,
  onChangeText,
  placeholder = 'Search title or description',
  accessibilityLabel = 'Search courses',
}: CourseSearchBarProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={[styles.field, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Ionicons name="search" size={17} color={C.textMuted} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel={accessibilityLabel}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          style={({ pressed }) => [styles.clear, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="close-circle" size={18} color={C.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      minHeight: 48,
    },
    input: {
      flex: 1,
      fontFamily: FONT.semibold,
      fontSize: 14.5,
      color: C.navy,
      paddingVertical: 0,
      minWidth: 0,
    },
    clear: {
      width: 32,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
