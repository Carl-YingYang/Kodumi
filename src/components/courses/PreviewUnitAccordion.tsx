import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, UIManager, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface PreviewLessonMeta {
  title: string;
  /** One-line description; omitted for planned lessons. */
  subtitle?: string;
}

export interface PreviewUnitAccordionProps {
  /** Unit title, e.g. "Unit 1 - What is AI?" */
  title: string;
  description: string;
  lessons: PreviewLessonMeta[];
  /** Pastel tint for the unit index tile (resolved via accentBg). */
  tint: string;
  /** Whether this unit starts expanded (default: first unit). */
  defaultExpanded?: boolean;
}

/**
 * Read-only unit accordion for the course preview: expandable to reveal its
 * lesson titles. Lessons are plain rows - no locks, no progress, not
 * tappable. This is a preview, not a path.
 */
export function PreviewUnitAccordion({
  title,
  description,
  lessons,
  tint,
  defaultExpanded = false,
}: PreviewUnitAccordionProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(defaultExpanded);

  const toggle = () => {
    if (!reduceMotion && Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
    if (!reduceMotion) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setExpanded((current) => !current);
  };

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${lessons.length} lessons.`}
        accessibilityState={{ expanded }}
        accessibilityHint={expanded ? 'Collapses this unit' : 'Expands this unit'}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
      >
        <View style={[styles.unitTile, { backgroundColor: tint, borderColor: C.outline }]}>
          <Ionicons name="layers" size={16} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.title, { color: C.navy }]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[styles.desc, { color: C.textMuted }]} numberOfLines={2}>
            {description}
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={C.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.lessonList}>
          {lessons.map((lesson, index) => (
            <View
              key={`${lesson.title}-${index}`}
              style={[styles.lessonRow, { borderColor: C.lockedBg }]}
              accessible
              accessibilityLabel={
                lesson.subtitle ? `${lesson.title}. ${lesson.subtitle}` : lesson.title
              }
            >
              <View style={[styles.lessonDot, { backgroundColor: tint, borderColor: C.outline }]}>
                <Text style={[styles.lessonIndex, { color: C.navy }]}>{index + 1}</Text>
              </View>
              <View style={styles.lessonBody}>
                <Text style={[styles.lessonTitle, { color: C.navy }]} numberOfLines={1}>
                  {lesson.title}
                </Text>
                {lesson.subtitle ? (
                  <Text style={[styles.lessonSub, { color: C.textMuted }]} numberOfLines={1}>
                    {lesson.subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      padding: SPACING.md,
      minHeight: 56,
    },
    headerPressed: {
      opacity: 0.9,
    },
    unitTile: {
      width: 34,
      height: 34,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      lineHeight: 17,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 11.5,
      lineHeight: 15,
    },
    lessonList: {
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.sm,
      gap: 6,
    },
    lessonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 7,
      backgroundColor: C.background,
    },
    lessonDot: {
      width: 22,
      height: 22,
      borderRadius: 8,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lessonIndex: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    lessonBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    lessonTitle: {
      fontFamily: FONT.bold,
      fontSize: 12,
      lineHeight: 15,
    },
    lessonSub: {
      fontFamily: FONT.regular,
      fontSize: 10.5,
      lineHeight: 13,
    },
  });
