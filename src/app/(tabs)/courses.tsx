import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';

import {
  CategorySection,
  CourseCard,
  CourseEmptyState,
  CourseFilterChips,
  CourseListSkeleton,
  CourseSearchBar,
  CourseSortMenu,
} from '@/components/courses';
import { FONT, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CATALOG } from '@/features/learning/courseRegistry';
import {
  buildCatalogViews,
  filterCatalogViews,
  groupCatalogByCategory,
  sortCatalogViews,
  type CatalogStatusFilter,
  type CatalogSortMode,
} from '@/features/learning/coursesCatalog';
import {
  loadCoursesCatalogPrefs,
  saveCoursesCatalogPrefs,
} from '@/features/learning/coursesCatalogPrefs';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { useAppState } from '@/state/AppStateProvider';

/** Max content width so the catalog stays centered on wide screens (matches Home). */
const CONTENT_MAX_WIDTH = 560;

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Browse-only course catalog grouped by category. Picking a course activates
 * it (the same enroll+persist flow as the Home switcher's "Available
 * courses") and returns to Home - Home owns the learning path, this tab only
 * browses and picks.
 */
export default function CoursesScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const { activeCourseId, resolving, enrollCourse, scope } = useActiveCourse();

  // Controls. Filter/sort persist per account; search is ephemeral + debounced.
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState<CatalogStatusFilter>('all');
  const [sort, setSort] = useState<CatalogSortMode>('recent');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const hydratedRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Load this account's last used filter/sort (never leaks between accounts).
  useEffect(() => {
    hydratedRef.current = false;
    let alive = true;
    loadCoursesCatalogPrefs(scope)
      .then((prefs) => {
        if (!alive) return;
        setFilter(prefs.filter);
        setSort(prefs.sort);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) hydratedRef.current = true;
      });
    return () => {
      alive = false;
    };
  }, [scope]);

  // Save on every change - but only once the stored prefs have loaded, so the
  // defaults never overwrite the account's stored choice.
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveCoursesCatalogPrefs(scope, { filter, sort }).catch(() => undefined);
  }, [filter, sort, scope]);

  // Display model: resolve status -> filter+search -> sort -> group.
  const views = useMemo(
    () => buildCatalogViews(CATALOG, state?.courses, activeCourseId),
    [state, activeCourseId],
  );
  const filtered = useMemo(
    () => filterCatalogViews(views, filter, debouncedSearch),
    [views, filter, debouncedSearch],
  );
  const sections = useMemo(
    () => groupCatalogByCategory(sortCatalogViews(filtered, sort)),
    [filtered, sort],
  );

  const loading = !state || resolving;
  const controlsActive = debouncedSearch.trim() !== '' || filter !== 'all';

  const animateLayout = useCallback(() => {
    if (reduceMotion) return;
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }, [reduceMotion]);

  const toggleSection = useCallback(
    (sectionId: string) => {
      animateLayout();
      setExpanded((current) => ({ ...current, [sectionId]: !(current[sectionId] ?? true) }));
    },
    [animateLayout],
  );

  const clearFilters = useCallback(() => {
    setSearch('');
    setDebouncedSearch('');
    setFilter('all');
  }, []);

  const pickCourse = useCallback(
    (courseId: string) => {
      enrollCourse(courseId);
      router.push('/(tabs)/home');
    },
    [enrollCourse, router],
  );

  const subtitle = `${CATALOG.length} course${CATALOG.length === 1 ? '' : 's'}`;

  if (loading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.column}>
          <View style={styles.titleBlock}>
            <Text style={[styles.screenTitle, { color: C.navy }]}>Courses</Text>
          </View>
          <CourseListSkeleton groups={2} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* 0 - Title row: minimal, no mascot, no XP/streak chips */}
        <View style={styles.titleBlock}>
          <Text style={[styles.screenTitle, { color: C.navy }]}>Courses</Text>
          <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>{subtitle}</Text>
        </View>

        {/* 1 - Sticky controls: search + status filter chips + sort */}
        <View style={[styles.controls, { backgroundColor: C.background }]}>
          <CourseSearchBar value={search} onChangeText={setSearch} />
          <View style={styles.controlsRow}>
            <View style={styles.chipsScroll}>
              <CourseFilterChips value={filter} onChange={setFilter} />
            </View>
            <CourseSortMenu value={sort} onChange={setSort} />
          </View>
        </View>

        {/* 2 - Category groups of course cards */}
        <View style={styles.catalog}>
          {sections.length === 0 ? (
            <CourseEmptyState
              variant={controlsActive ? 'no-results' : 'no-catalog'}
              companion={state?.selectedCompanion ?? 'nimbus'}
              actionLabel={controlsActive ? 'Clear filters' : undefined}
              onAction={controlsActive ? clearFilters : undefined}
            />
          ) : (
            sections.map((section) => (
              <CategorySection
                key={section.id}
                title={section.label}
                count={section.courses.length}
                expanded={expanded[section.id] ?? true}
                onToggle={() => toggleSection(section.id)}
              >
                {section.courses.map((view) => (
                  <CourseCard
                    key={view.entry.id}
                    icon={view.entry.icon}
                    title={view.entry.title}
                    description={view.entry.description}
                    accentBg={accents[view.entry.accent] ?? C.secondaryBlue}
                    difficultyLabel={
                      DIFFICULTY_LABELS[view.entry.difficulty] ?? capitalize(view.entry.difficulty)
                    }
                    lessonsLabel={
                      view.doneLessons != null && view.totalLessons != null
                        ? `${view.doneLessons}/${view.totalLessons} lessons`
                        : undefined
                    }
                    status={view.status}
                    active={view.entry.id === activeCourseId}
                    disabled={!view.entry.available}
                    onPress={view.entry.available ? () => pickCourse(view.entry.id) : undefined}
                  />
                ))}
              </CategorySection>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    scroll: {
      flex: 1,
    },
    // No vertical padding: stickyHeaderIndices must dock exactly at the top.
    content: {
      paddingBottom: 160,
    },
    column: {
      flex: 1,
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    titleBlock: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    screenTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    screenSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 1,
    },
    controls: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.xs,
      paddingBottom: SPACING.md,
      gap: SPACING.sm,
      zIndex: 1,
      elevation: 1,
    },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    chipsScroll: {
      flex: 1,
      minWidth: 0,
    },
    catalog: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.lg,
    },
  });
