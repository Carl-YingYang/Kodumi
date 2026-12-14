import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { FONT } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface DifficultyStarsProps {
  /** 1..5 (undefined = the course does not declare stars; renders nothing). */
  stars: number | undefined;
  /** Difficulty word from the course/catalog (used in the a11y label). */
  difficulty: string;
  /**
   * Show the difficulty word next to the stars. Default false: the word
   * ("beginner" etc.) used to overflow tight header rows, so sighted users
   * get stars only - screen readers still announce the full
   * "Difficulty 3 of 5, Intermediate" label.
   */
  showDifficulty?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Difficulty stars (1..5) rendered as Ionicons filled/outline star pairs.
 * Filled-vs-outline is NEVER the only signal: the accessibility label reads
 * "Difficulty 3 of 5, Intermediate", and the optional difficulty word sits
 * beside the stars for sighted users too. Replaces/merges with the old
 * difficulty pill so course cards stay uncluttered.
 */
export function DifficultyStars({ stars, difficulty, showDifficulty = false, size = 11, style }: DifficultyStarsProps) {
  const C = useThemeColors();
  const filled = Number(stars);
  const valid = Number.isInteger(filled) && filled >= 1 && filled <= 5;
  const label = useMemo(
    () => `Difficulty ${filled} of 5${difficulty ? `, ${difficulty}` : ''}`,
    [filled, difficulty],
  );
  if (!valid) return null;

  return (
    <View
      style={[styles.row, style]}
      accessibilityLabel={label}
      accessibilityRole="text"
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <Ionicons
          key={i}
          name={i < filled ? 'star' : 'star-outline'}
          size={size}
          color={i < filled ? C.gold : C.textFaint}
        />
      ))}
      {showDifficulty ? (
        <Text style={[styles.word, { color: C.navy }]} numberOfLines={1}>
          {difficulty}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1.5,
    minWidth: 0,
  },
  word: {
    fontFamily: FONT.semibold,
    fontSize: 10.5,
    marginLeft: 3,
    flexShrink: 1,
  },
});
