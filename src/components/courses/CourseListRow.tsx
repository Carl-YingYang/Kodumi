import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CourseStatusBadge, type CourseStatus } from '@/components/courses/CourseStatusBadge';

export interface CourseListRowProps {
  /** Ionicons name from the catalog entry. */
  icon: string;
  title: string;
  description: string;
  /** Pastel tint behind the icon tile (resolved via accentBg). */
  tint: string;
  difficultyLabel: string;
  /** "5/15 lessons"; coming-soon rows show "Coming soon" instead. */
  lessonsLabel: string;
  status: CourseStatus;
  /** The learner's active course gets a highlighted outline. */
  active?: boolean;
  onPress?: () => void;
}

/**
 * Uniform catalog row inside the category modal: same layout and height for
 * every course, playable or coming soon. Tapping opens the read-only
 * preview - nothing here enrolls or activates anything.
 */
export function CourseListRow({
  icon,
  title,
  description,
  tint,
  difficultyLabel,
  lessonsLabel,
  status,
  active = false,
  onPress,
}: CourseListRowProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const iconColor = status.tone === 'planned' ? C.textFaint : C.navy;

  const accessibilityLabel = `${title}. ${status.label}. ${lessonsLabel}. ${difficultyLabel}.`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens a read-only preview of this course"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: C.surface, borderColor: active ? C.primary : C.outline },
        neoShadow(active ? 3 : 2, active ? C.primary : C.shadow),
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.iconTile, { backgroundColor: tint, borderColor: C.outline }]}>
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={24} color={iconColor} />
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
          <View style={styles.lessonsRow}>
            <Ionicons name="book-outline" size={13} color={C.textMuted} />
            <Text style={[styles.lessonsText, { color: C.textMuted }]} numberOfLines={1}>
              {lessonsLabel}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 96,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    iconTile: {
      width: 52,
      height: 52,
      borderRadius: 16,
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
      fontSize: 15,
      lineHeight: 20,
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
      flexShrink: 1,
      minWidth: 0,
    },
    lessonsText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flexShrink: 1,
    },
  });
