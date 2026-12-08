import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CourseStatusBadge, type CourseStatus } from '@/components/courses/CourseStatusBadge';

export interface CourseCardProps {
  /** Ionicons name, same icon the Home course switcher uses. */
  icon: string;
  title: string;
  description: string;
  /** Pastel accent behind the icon tile (accentBg lookup for the entry). */
  accentBg: string;
  difficultyLabel: string;
  /** "5/15 lessons"; omit for planned courses without lesson data. */
  lessonsLabel?: string;
  status: CourseStatus;
  /** Highlights the learner's active course. */
  active?: boolean;
  /** Planned courses stay listed but are not pickable. */
  disabled?: boolean;
  onPress?: () => void;
}

/**
 * Browse-only catalog card: identity + real lesson count + status badge.
 * Tapping activates the course and returns to Home - there is no detail
 * screen behind it.
 */
export function CourseCard({
  icon,
  title,
  description,
  accentBg,
  difficultyLabel,
  lessonsLabel,
  status,
  active = false,
  disabled = false,
  onPress,
}: CourseCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const accessibilityLabel = `${title}. ${status.label}. ${
    lessonsLabel ?? 'Lesson count to be announced'
  }. ${difficultyLabel}.`;

  const body = (
    <>
      <View style={[styles.iconTile, { backgroundColor: accentBg, borderColor: C.outline }]}>
        <Ionicons
          name={icon as keyof typeof Ionicons.glyphMap}
          size={26}
          color={disabled ? C.textFaint : C.navy}
        />
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: C.navy }]} numberOfLines={2}>
            {title}
          </Text>
          <CourseStatusBadge status={status} />
        </View>
        <Text style={[styles.desc, { color: C.textMuted }]} numberOfLines={2}>
          {description}
        </Text>
        <View style={styles.metaRow}>
          <View style={[styles.pill, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="barbell-outline" size={11} color={C.textMuted} />
            <Text style={[styles.pillText, { color: C.navy }]}>{difficultyLabel}</Text>
          </View>
          {lessonsLabel ? (
            <View style={styles.lessonsRow}>
              <Ionicons name="book-outline" size={13} color={C.textMuted} />
              <Text style={[styles.lessonsText, { color: C.textMuted }]}>{lessonsLabel}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </>
  );

  const cardStyle = [
    styles.card,
    { backgroundColor: C.surface, borderColor: active ? C.primary : C.outline },
    neoShadow(active ? 3 : 2, active ? C.primary : C.shadow),
    disabled && styles.cardDisabled,
  ];

  if (disabled || !onPress) {
    return (
      <View style={cardStyle} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Sets this as your active course and opens Home"
      style={({ pressed }) => [...cardStyle, pressed && styles.cardPressed]}
    >
      {body}
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 96,
    },
    cardPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    cardDisabled: {
      opacity: 0.85,
    },
    iconTile: {
      width: 54,
      height: 54,
      borderRadius: 17,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      gap: 4,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      lineHeight: 21,
      flexShrink: 1,
      minWidth: 0,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 2,
      flexWrap: 'wrap',
      marginTop: 2,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    pillText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    lessonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    lessonsText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
    },
  });
