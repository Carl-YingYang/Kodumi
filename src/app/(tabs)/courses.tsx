import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContinueLearningCard } from '@/components/courses/ContinueLearningCard';
import { CourseCard } from '@/components/courses/CourseCard';
import { CourseSearchBar } from '@/components/courses/CourseSearchBar';
import { CoachMark, useCoachMark } from '@/components/navigation/CoachMark';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import {
  CATALOG,
  courseCompletionPercent,
  courseOrder,
  getNextLesson,
  isScopeTestedOut,
  isLessonCompleted,
  type CourseProgressLike,
} from '@/features/learning/courseRegistry';
import {
  buildCatalogViews,
  groupCatalogByCategory,
  metaForCategory,
  searchCatalogViews,
  type CatalogCardView,
} from '@/features/learning/coursesCatalog';
import { useResolvedCourse } from '@/features/learning/customCourses';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { useAppState } from '@/state/AppStateProvider';

/** Max content width so the hub stays centered on wide screens. */
const CONTENT_MAX_WIDTH = 680;
/** Two-column grid kicks in on wide (tablet / landscape) screens. */
const GRID_MIN_WIDTH = 768;
/** Search debounce (same rhythm as the old category modal). */
const SEARCH_DEBOUNCE_MS = 300;

/** Neutral zero progress (registry contract) used before any lesson. */
const EMPTY_PROGRESS: CourseProgressLike = { completedLessonIds: [], testedOut: [] };

/**
 * Courses tab - polished discovery hub.
 *
 * Header ("Explore Courses" + subtitle + search), a Continue Learning card
 * for the learner's active course (REAL progress, never fabricated), the six
 * category chips for fast mobile navigation, and a responsive list of
 * metadata-only course cards (single column on phones, two columns on wide
 * screens). Catalog browsing never loads full course content; the ONLY
 * course loaded is the learner's own active course for the continue card
 * (same lazy path the Home screen uses).
 */
export default function CoursesScreen() {
  const coach = useCoachMark('courses');
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const { activeCourseId, resolving, enrollCourse } = useActiveCourse();
  const useGrid = width >= GRID_MIN_WIDTH;

  // Display model (metadata only): status per course -> grouped for chips.
  const views = useMemo(
    () => buildCatalogViews(CATALOG, state?.courses, activeCourseId),
    [state, activeCourseId],
  );
  const groups = useMemo(() => groupCatalogByCategory(views), [views]);

  // Search (debounced) + selected category filter.
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const filtered = useMemo(() => {
    const base = selectedCategoryId
      ? views.filter((view) => metaForCategory(view.entry.category ?? 'Other').id === selectedCategoryId)
      : views;
    return searchCatalogViews(base, debouncedSearch);
  }, [views, selectedCategoryId, debouncedSearch]);

  // ---------------------------------------------------------------- continue card
  // The learner's own active course (bundled OR custom) is loaded through the
  // shared lazy resolver - the catalog list itself stays metadata-only.
  const resolved = useResolvedCourse(activeCourseId ?? undefined);
  const course = resolved.course;
  const progress = course && state ? state.courses[course.id] : undefined;
  const progressLike = progress ?? EMPTY_PROGRESS;

  const continueSummary = useMemo(() => {
    if (!course) {
      return { done: 0, percent: 0, next: undefined, total: 0 } as const;
    }
    const order = courseOrder(course);
    const done = order.filter(
      (l) => isLessonCompleted(course, l.id, progressLike) || isScopeTestedOut(progressLike, 'lesson', l.id),
    ).length;
    return {
      done,
      percent: courseCompletionPercent(course, progressLike),
      next: getNextLesson(course, progressLike),
      total: order.length,
    } as const;
  }, [course, progressLike]);

  const continueCourse = useCallback(() => {
    if (!course) return;
    enrollCourse(course.id);
    const next = continueSummary.next;
    if (next) {
      router.push({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: course.id, lessonId: next.id },
      });
    } else {
      router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } });
    }
  }, [course, continueSummary.next, enrollCourse, router]);

  const openCourse = useCallback(
    (view: CatalogCardView) => {
      router.push({ pathname: '/course/[courseId]', params: { courseId: view.entry.id } });
    },
    [router],
  );

  const loading = !state || resolving;
  const showContinueCard = Boolean(course) && !resolved.loading && !resolved.error;
  const totalCourses = CATALOG.length;

  // Chunk the filtered list for the 2-column grid (parent is a ScrollView,
  // so no nested VirtualizedList here - the catalog is small and static).
  const rows: CatalogCardView[][] = useMemo(() => {
    if (!useGrid) return filtered.map((v) => [v]);
    const chunks: CatalogCardView[][] = [];
    for (let i = 0; i < filtered.length; i += 2) chunks.push(filtered.slice(i, i + 2));
    return chunks;
  }, [filtered, useGrid]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {coach.visible ? (
          <CoachMark
            icon="compass"
            message="Browse the library. Pick a course and start learning."
            onDismiss={coach.dismiss}
          />
        ) : null}
        {/* 0 - Header: friendly discovery title + one-line subtitle */}
        <View style={styles.titleBlock}>
          <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
            Explore Courses
          </Text>
          <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>
            {totalCourses} courses · pick one and keep your streak alive
          </Text>
        </View>

        {/* 1 - Continue learning (active course, real progress) */}
        {showContinueCard && course ? (
          <View style={styles.section}>
            <ContinueLearningCard
              course={course}
              nextLessonTitle={continueSummary.next ? continueSummary.next.title : null}
              percent={continueSummary.percent}
              doneLessons={continueSummary.done}
              totalLessons={continueSummary.total}
              onContinue={continueCourse}
            />
          </View>
        ) : null}

        {/* 2 - Search */}
        <View style={styles.section}>
          <CourseSearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search courses"
          />
        </View>

        {/* 3 - Category chips (horizontal, fast mobile navigation) */}
        <View style={styles.chipsWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <CategoryChip
              label="All"
              count={views.length}
              selected={selectedCategoryId === null}
              onPress={() => setSelectedCategoryId(null)}
            />
            {groups.map((group) => (
              <CategoryChip
                key={group.meta.id}
                icon={group.meta.icon}
                label={group.meta.label}
                count={group.courses.length}
                tint={accents[group.meta.accent] ?? C.secondaryBlue}
                selected={selectedCategoryId === group.meta.id}
                onPress={() => setSelectedCategoryId(group.meta.id)}
              />
            ))}
          </ScrollView>
        </View>

        {/* 4 - Course cards (responsive: rows on phones, 2-col grid on wide) */}
        <View style={styles.section}>
          {loading ? (
            <View style={styles.loadingBlock}>
              <Ionicons name="sparkles" size={22} color={C.primary} />
              <Text style={[styles.loadingText, { color: C.textMuted }]}>Loading your progress...</Text>
            </View>
          ) : filtered.length === 0 ? (
            <View style={styles.loadingBlock}>
              <Ionicons name="search" size={22} color={C.textFaint} />
              <Text style={[styles.loadingText, { color: C.textMuted }]}>
                No courses match {`\u201C${debouncedSearch}\u201D`}.
              </Text>
            </View>
          ) : (
            rows.map((row, rowIndex) => (
              <View
                key={row.map((v) => v.entry.id).join('-')}
                style={[styles.cardRow, rowIndex > 0 && styles.rowGap]}
              >
                {row.map((view) => (
                  <CourseCard
                    key={view.entry.id}
                    view={view}
                    tint={accents[view.entry.accent] ?? C.secondaryBlue}
                    onPress={() => openCourse(view)}
                  />
                ))}
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Category chip (local to the hub)
// ---------------------------------------------------------------------------

function CategoryChip({
  label,
  count,
  icon,
  tint,
  selected,
  onPress,
}: {
  label: string;
  count: number;
  icon?: string;
  /** Pastel tint shown while selected. */
  tint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const C = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${count} courses`}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        chipStyles.chip,
        { backgroundColor: selected ? (tint ?? C.secondaryBlue) : C.surface, borderColor: selected ? C.outline : C.shadow },
        pressed && chipStyles.pressed,
      ]}
    >
      {icon ? <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={13} color={C.navy} /> : null}
      <Text style={[chipStyles.label, { color: C.navy }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[chipStyles.count, { backgroundColor: selected ? C.surface : C.lockedBg, borderColor: C.outline }]}>
        <Text style={[chipStyles.countText, { color: C.navy }]}>{count}</Text>
      </View>
    </Pressable>
  );
}

const chipStyles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderWidth: 2,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pressed: {
    transform: [{ translateY: 1 }],
    opacity: 0.9,
  },
  label: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    maxWidth: 190,
  },
  count: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
    borderWidth: 2,
    alignItems: 'center',
  },
  countText: {
    fontFamily: FONT.bold,
    fontSize: 10.5,
  },
});

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    scroll: {
      flex: 1,
    },
    content: {
      paddingBottom: 160,
    },
    titleBlock: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.xs,
    },
    screenTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 24,
    },
    screenSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 2,
    },
    section: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.md,
    },
    chipsWrap: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingTop: SPACING.md,
    },
    chipsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.xl,
      paddingVertical: 2,
    },
    cardRow: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    rowGap: {
      marginTop: SPACING.md,
    },
    loadingBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
      justifyContent: 'center',
    },
    loadingText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
    },
  });
