import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CompanionId } from '@/types';

export type CourseEmptyVariant = 'no-results' | 'no-catalog';

export interface CourseEmptyStateProps {
  variant: CourseEmptyVariant;
  /** The learner's pixel companion, shown small for a friendly face. */
  companion: CompanionId;
  /** e.g. "Clear filters". */
  actionLabel?: string;
  onAction?: () => void;
}

const CONTENT: Record<CourseEmptyVariant, { title: string; body: string }> = {
  'no-results': {
    title: 'No courses match your search',
    body: 'Try different words, or clear the search and filters to browse the whole catalog again.',
  },
  'no-catalog': {
    title: 'No courses here yet',
    body: 'The catalog is empty for now. New courses will appear here as soon as they are added.',
  },
};

/** Friendly, actionable empty states with the learner's pixel companion. */
export function CourseEmptyState({ variant, companion, actionLabel, onAction }: CourseEmptyStateProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const content = CONTENT[variant];

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <CharacterStage companion={companion} state="confused" size="md" />
      <Text style={[styles.title, { color: C.navy }]}>{content.title}</Text>
      <Text style={[styles.body, { color: C.textMuted }]}>{content.body}</Text>
      {actionLabel && onAction ? (
        <NeoButton
          label={actionLabel}
          icon="refresh"
          variant="secondary"
          size="md"
          onPress={onAction}
          style={{ marginTop: SPACING.sm }}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.xl,
      alignItems: 'center',
      gap: SPACING.sm,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 16.5,
      textAlign: 'center',
    },
    body: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      textAlign: 'center',
    },
  });
