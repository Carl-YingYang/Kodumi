import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/components/ui/primitives';
import { CourseStatusBadge } from '@/components/courses/CourseStatusBadge';
import { DifficultyStars } from '@/components/courses/DifficultyStars';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { CatalogCardView } from '@/features/learning/coursesCatalog';

export interface CourseCardProps {
  view: CatalogCardView;
  /** Pastel tint behind the icon tile (resolved via accentBg). */
  tint: string;
  onPress?: () => void;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Action hint on the card: Start for new courses, Continue for started ones. */
function actionLabel(view: CatalogCardView): string {
  if (!view.entry.available) return view.entry.statusNote ?? 'Coming soon';
  if (view.status.tone === 'current' || view.status.tone === 'in-progress') return 'Continue';
  if (view.status.tone === 'completed') return 'Review';
  return 'Start';
}

/**
 * Compact catalog course card for the Courses hub: visual identity (category
 * accent + icon), title, difficulty, REAL lesson count, real progress and
 * completion status, short description and a Start/Continue hint. Metadata
 * only - the card never triggers course-content loading. Coming-soon
 * placeholders stay visible but are not tappable.
 */
export function CourseCard({ view, tint, onPress }: CourseCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { entry, status } = view;
  const available = entry.available;
  const started = available && view.percent != null && view.percent > 0;
  const completed = status.tone === 'completed';
  const isCurrent = status.tone === 'current';

  const lessonsLabel = available
    ? started && view.doneLessons != null
      ? `${view.doneLessons}/${view.totalLessons ?? entry.lessonCount ?? 0} lessons`
      : `${view.totalLessons ?? entry.lessonCount ?? 0} lessons`
    : 'Coming soon';

  return (
    <Pressable
      onPress={available ? onPress : undefined}
      disabled={!available}
      accessibilityRole="button"
      accessibilityLabel={`${entry.title}. ${status.label}. ${lessonsLabel}. ${capitalize(entry.difficulty)}.`}
      accessibilityHint={available ? 'Opens the course page' : undefined}
      accessibilityState={{ disabled: !available }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: C.surface, borderColor: isCurrent ? C.primary : C.outline },
        neoShadow(isCurrent ? 3 : 2, isCurrent ? C.primary : C.shadow),
        pressed && available && styles.pressed,
        !available && styles.unavailable,
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconTile, { backgroundColor: tint, borderColor: C.outline }]}>
          <Ionicons
            name={entry.icon as keyof typeof Ionicons.glyphMap}
            size={24}
            color={available ? C.navy : C.textFaint}
          />
        </View>
        <View style={styles.titleBody}>
          <Text style={[styles.title, { color: available ? C.navy : C.textMuted }]} numberOfLines={2}>
            {entry.title}
          </Text>
          <View style={styles.badgeRow}>
            <CourseStatusBadge status={status} />
          </View>
        </View>
      </View>

      <Text style={[styles.desc, { color: C.textMuted }]} numberOfLines={2}>
        {entry.description}
      </Text>

      <View style={styles.metaRow}>
        <View style={[styles.pill, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <DifficultyStars stars={entry.difficultyStars} difficulty={capitalize(entry.difficulty)} size={10} />
        </View>
        {entry.category ? (
          <View style={[styles.pill, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="folder-open-outline" size={11} color={C.textMuted} />
            <Text style={[styles.pillText, { color: C.navy }]} numberOfLines={1}>
              {entry.category}
            </Text>
          </View>
        ) : null}
        <View style={styles.lessonsRow}>
          <Ionicons name="book-outline" size={13} color={C.textMuted} />
          <Text style={[styles.lessonsText, { color: C.textMuted }]} numberOfLines={1}>
            {lessonsLabel}
          </Text>
        </View>
      </View>

      {started && view.percent != null ? (
        <View style={styles.progressRow}>
          <ProgressBar
            value={view.percent}
            max={100}
            height={10}
            color={completed ? C.success : C.primary}
            style={{ flex: 1 }}
          />
          <Text style={[styles.progressText, { color: C.navy }]}>{view.percent}%</Text>
        </View>
      ) : null}

      <View style={styles.ctaRow}>
        <Text
          style={[
            styles.ctaText,
            { color: completed ? C.success : isCurrent || status.tone === 'in-progress' ? C.primary : C.textMuted },
          ]}
        >
          {actionLabel(view)}
        </Text>
        {available ? (
          <Ionicons
            name="chevron-forward"
            size={16}
            color={completed ? C.success : C.primary}
          />
        ) : (
          <Ionicons name="time-outline" size={15} color={C.textFaint} />
        )}
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
      minHeight: 148,
      flexGrow: 1,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    unavailable: {
      opacity: 0.72,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    iconTile: {
      width: 48,
      height: 48,
      borderRadius: 15,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleBody: {
      flex: 1,
      gap: 4,
      minWidth: 0,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      lineHeight: 19,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.xs,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs + 2,
      flexWrap: 'wrap',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      maxWidth: 150,
    },
    pillText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    lessonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginLeft: 'auto',
      flexShrink: 1,
    },
    lessonsText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flexShrink: 1,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    progressText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
      minWidth: 34,
      textAlign: 'right',
    },
    ctaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 3,
      transform: [{ translateY: -2 }],
    },
    ctaText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
  });
