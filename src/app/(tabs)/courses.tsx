import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CategoryModal } from '@/components/courses/CategoryModal';
import { CategoryTile } from '@/components/courses/CategoryTile';
import { CategoryTilesSkeleton } from '@/components/courses/CourseListSkeleton';
import { FONT, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CATALOG } from '@/features/learning/courseRegistry';
import {
  buildCatalogViews,
  groupCatalogByCategory,
} from '@/features/learning/coursesCatalog';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { useAppState } from '@/state/AppStateProvider';

/** Max content width so the hub stays centered on wide screens (matches Home). */
const CONTENT_MAX_WIDTH = 560;

/**
 * Browse-only Courses tab: a single-column hub of category tiles. The tab
 * itself shows no search, filters or header art - everything else lives in
 * the per-category modal (list + read-only preview). Loading a course from
 * the preview reuses the Home switcher's enroll + activate flow and returns
 * to Home, which owns the learning path.
 */
export default function CoursesScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const { activeCourseId, resolving, enrollCourse } = useActiveCourse();

  // Display model: resolve status -> group by category (empty groups hidden).
  const groups = useMemo(
    () => groupCatalogByCategory(buildCatalogViews(CATALOG, state?.courses, activeCourseId)),
    [state, activeCourseId],
  );

  /** Which category's modal is open (null = closed). */
  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);
  const openedFromRef = useRef<string | null>(null);
  const tileRefs = useRef<Record<string, React.ElementRef<typeof Pressable> | null>>({});

  const loading = !state || resolving;
  const openGroup = useMemo(
    () => (openCategoryId ? groups.find((g) => g.meta.id === openCategoryId) ?? null : null),
    [openCategoryId, groups],
  );

  const closeModal = useCallback(() => {
    const from = openedFromRef.current;
    openedFromRef.current = null;
    setOpenCategoryId(null);
    // Web: return focus to the tile that opened the modal.
    if (Platform.OS === 'web') {
      requestAnimationFrame(() => {
        tileRefs.current[from ?? '']?.focus?.();
      });
    }
  }, []);

  const openCategory = useCallback((categoryId: string) => {
    openedFromRef.current = categoryId;
    setOpenCategoryId(categoryId);
  }, []);

  /**
   * The preview's action: same enroll + activate + persist flow as the Home
   * switcher, then straight to Home (its auto-scroll brings the current
   * lesson into view). The modal closes only after navigation succeeded -
   * a rejection keeps it open for the inline error.
   */
  const loadCourse = useCallback(
    async (courseId: string) => {
      enrollCourse(courseId);
      router.push('/(tabs)/home');
      closeModal();
    },
    [enrollCourse, router, closeModal],
  );

  const subtitle = `${CATALOG.length} course${CATALOG.length === 1 ? '' : 's'}`;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* 0 - Title row: minimal, no mascot, no XP/streak chips, no art */}
        <View style={styles.titleBlock}>
          <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
            Courses
          </Text>
          <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>{subtitle}</Text>
        </View>

        {/* 1 - Category tiles */}
        <View style={styles.tiles}>
          {loading ? (
            <CategoryTilesSkeleton tiles={3} />
          ) : (
            groups.map((group) => (
              <CategoryTile
                key={group.meta.id}
                ref={(el) => {
                  tileRefs.current[group.meta.id] = el;
                }}
                label={group.meta.label}
                countLabel={`${group.courses.length} course${group.courses.length === 1 ? '' : 's'}`}
                icon={group.meta.icon}
                tint={accents[group.meta.accent] ?? C.secondaryBlue}
                miniIcons={group.courses.slice(0, 4).map((v) => v.entry.icon)}
                currentLabel={
                  group.currentCourseName ? `Current: ${group.currentCourseName}` : null
                }
                inProgressLabel={
                  group.inProgressCount > 0 ? `${group.inProgressCount} in progress` : null
                }
                onPress={() => openCategory(group.meta.id)}
              />
            ))
          )}
        </View>
      </ScrollView>

      <CategoryModal
        visible={openGroup != null}
        group={openGroup}
        onClose={closeModal}
        onLoadCourse={loadCourse}
      />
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
    content: {
      paddingBottom: 160,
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
    tiles: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.lg,
    },
  });
