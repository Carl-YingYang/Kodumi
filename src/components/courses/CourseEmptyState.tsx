import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { Button } from '@/components/ui/core';

export type CourseEmptyVariant =
  | 'no-learning'
  | 'no-results'
  | 'no-catalog'
  | 'offline';

export interface CourseEmptyStateProps {
  variant: CourseEmptyVariant;
  /** Primary next action (e.g. "Explore courses", "Clear filters"). */
  actionLabel?: string;
  onAction?: () => void;
}

const CONTENT: Record<
  CourseEmptyVariant,
  { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }
> = {
  'no-learning': {
    icon: 'sparkles',
    title: 'Nothing here yet',
    body: 'Courses you start - or courses from your classes - will appear here with their progress.',
  },
  'no-results': {
    icon: 'search',
    title: 'No courses match',
    body: 'Nothing matches your search and filters right now. Try different words, or clear the filters to see the whole library.',
  },
  'no-catalog': {
    icon: 'library',
    title: 'No courses to explore yet',
    body: 'The catalog is empty for this view. New courses are added over time - check back soon.',
  },
  offline: {
    icon: 'cloud-offline',
    title: "Couldn't refresh Game courses",
    body: 'Your saved courses are still here. Reconnect to the internet and retry to load your class courses.',
  },
};

/** Distinct, actionable empty states - loading, empty, offline and errors stay separate. */
export function CourseEmptyState({ variant, actionLabel, onAction }: CourseEmptyStateProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const content = CONTENT[variant];

  return (
    <View style={[styles.card, { backgroundColor: C.surfaceAlt, borderColor: C.border }]}>
      <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.border }]}>
        <Ionicons name={content.icon} size={24} color={C.textMuted} />
      </View>
      <Text style={styles.title}>{content.title}</Text>
      <Text style={styles.body}>{content.body}</Text>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          icon={variant === 'offline' ? 'refresh' : 'arrow-forward'}
          variant={variant === 'offline' ? 'danger' : 'secondary'}
          size="md"
          onPress={onAction}
          style={{ marginTop: SPACING.md }}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 1,
      borderRadius: 18,
      padding: SPACING.xl,
      alignItems: 'center',
      gap: SPACING.sm,
    },
    iconBox: {
      width: 52,
      height: 52,
      borderRadius: 16,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: SPACING.xs,
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 16.5,
      color: C.text,
      textAlign: 'center',
    },
    body: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.textMuted,
      textAlign: 'center',
    },
  });
