import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Chip, NeoCard, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import {
  CourseLibraryHeader,
  ContinueLearningCard,
  CourseLibraryTabs,
  CourseSearchBar,
  CourseFilterSheet,
  CourseCategoryAccordion,
  CourseTile,
  CourseMiniRow,
  CourseCard,
  JoinedCourseCard,
  CourseListSkeleton,
  CourseEmptyState,
  CourseOfflineNotice,
  type CourseStatus,
  type LibraryTab,
} from '@/components/courses';
import { FONT, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import {
  CATALOG,
  courseCompletionPercent,
  getCourse,
  getModule,
} from '@/features/learning/courseRegistry';
import {
  loadJoinedCoursesWithStatus,
  type JoinedCourse,
} from '@/features/learning/joinedCourses';
import {
  resolveContinueTargetAsync,
  type ContinueTarget,
} from '@/features/learning/continueTarget';
import { useAppState } from '@/state/AppStateProvider';
import type { CatalogEntry } from '@/types';

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Category icons derived from real language metadata (no invented topics). */
const LANGUAGE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  python: 'logo-python',
  javascript: 'logo-javascript',
  csharp: 'terminal',
  sql: 'server',
};

type SortMode = 'recommended' | 'az';
type JoinedStatus = 'loading' | 'ready' | 'failed';

interface LanguageGroup {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  description: string;
  courses: CatalogEntry[];
}

interface CatalogRowInfo {
  entry: CatalogEntry;
  percent?: number;
  totalLessons?: number;
}

interface TiledEntry {
  info: CatalogRowInfo;
  groupLabel?: string;
}

function animateLayout() {
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Flat list rows rendered below the sticky header controls. */
type LibraryRow =
  | { key: string; kind: 'section-label'; title: string; subtitle?: string; syncing?: boolean }
  | { key: string; kind: 'joined-card'; course: JoinedCourse; percent?: number; doneLessons?: number; totalLessons?: number }
  | { key: string; kind: 'progress-card'; info: CatalogRowInfo }
  | { key: string; kind: 'group-header'; group: LanguageGroup; expanded: boolean }
  | { key: string; kind: 'group-tile'; info: CatalogRowInfo; groupLabel?: string }
  | { key: string; kind: 'planned-group-header'; count: number; expanded: boolean }
  | { key: string; kind: 'planned-tile'; info: CatalogRowInfo; groupLabel?: string }
  | { key: string; kind: 'skeleton' }
  | { key: string; kind: 'empty'; variant: 'no-learning' | 'no-results' | 'no-catalog'; actionLabel?: string; action: 'explore' | 'clear' | 'none' }
  | { key: string; kind: 'footnote' };

/** Course library: discover, search and enter courses. */
export default function CoursesScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);
  // Signed-in only: courses assigned to Games the Player joined (guests never see them).
  const { user } = useAuth();

  const [tabOverride, setTabOverride] = useState<LibraryTab | null>(null);
  const [search, setSearch] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string | null>(null);
  const [difficultyFilter, setDifficultyFilter] = useState<string | null>(null);
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'planned'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const [joinedCourses, setJoinedCourses] = useState<JoinedCourse[]>([]);
  const [joinedStatus, setJoinedStatus] = useState<JoinedStatus>('loading');
  const [refreshingJoined, setRefreshingJoined] = useState(false);
  const loadedOnceRef = useRef(false);

  const [target, setTarget] = useState<ContinueTarget | undefined>();

  /**
   * Active tab, fully derived: Players with real progress or joined Games
   * start in My Learning, fresh Players start in Explore. The first manual
   * switch overrides the automatic choice for the rest of the session.
   */
  const autoTab = useMemo<LibraryTab>(() => {
    if (!state) return 'learning';
    if (user && joinedStatus === 'loading') return 'learning';
    const hasProgress = Object.values(state.courses).some((c) => c.completedLessonIds.length > 0);
    return hasProgress || joinedCourses.length > 0 ? 'learning' : 'explore';
  }, [state, user, joinedStatus, joinedCourses]);
  const tab = tabOverride ?? autoTab;

  // Reload on every focus (cheap, RLS-guarded) so freshly joined games show
  // up. Failed refreshes keep previously loaded rows visible and only raise
  // the offline notice - the list is never cleared mid-refresh.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!user) {
        setJoinedCourses([]);
        setJoinedStatus('ready');
        setRefreshingJoined(false);
        loadedOnceRef.current = true;
        return;
      }
      if (!loadedOnceRef.current) {
        setJoinedStatus('loading');
      } else {
        setRefreshingJoined(true);
      }
      loadJoinedCoursesWithStatus().then((result) => {
        if (!alive) return;
        loadedOnceRef.current = true;
        setRefreshingJoined(false);
        if (result.failed) {
          // Keep previous rows; surface a subtle retry notice instead.
          setJoinedStatus('failed');
          return;
        }
        setJoinedCourses(result.courses);
        setJoinedStatus('ready');
      });
      return () => {
        alive = false;
      };
    }, [user]),
  );

  // Continue-first target: same resolver as Home (bundled + custom courses).
  useEffect(() => {
    if (!state) return;
    let alive = true;
    resolveContinueTargetAsync(state.courses, state.lastCourseId, state.lastLessonId).then((next) => {
      if (alive) setTarget(next);
    });
    return () => {
      alive = false;
    };
  }, [state]);

  const languages = useMemo(
    () => Array.from(new Set(CATALOG.map((entry) => entry.language))).sort(),
    [],
  );
  const difficulties = useMemo(
    () => Array.from(new Set(CATALOG.map((entry) => entry.difficulty))).sort(),
    [],
  );

  const filtersActive =
    search.trim() !== '' || languageFilter !== null || difficultyFilter !== null || availabilityFilter !== 'all';
  const activeFilterCount =
    (languageFilter ? 1 : 0) + (difficultyFilter ? 1 : 0) + (availabilityFilter !== 'all' ? 1 : 0);

  // Existing search semantics, preserved: title, description, language.
  const match = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (entryId: string): boolean => {
      const entry = CATALOG.find((c) => c.id === entryId);
      if (!entry) return false;
      if (languageFilter && entry.language !== languageFilter) return false;
      if (difficultyFilter && entry.difficulty !== difficultyFilter) return false;
      if (availabilityFilter === 'available' && !entry.available) return false;
      if (availabilityFilter === 'planned' && entry.available) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.description.toLowerCase().includes(query) ||
        entry.language.toLowerCase().includes(query)
      );
    };
  }, [search, languageFilter, difficultyFilter, availabilityFilter]);

  const matchedCatalog = useMemo(() => CATALOG.filter((entry) => match(entry.id)), [match]);
  const resultCount = matchedCatalog.length;

  // "From your Games" follows the search box only (language/difficulty filters
  // stay catalog-only); matching is case-insensitive on title and game name.
  const joinedMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!user) return [] as JoinedCourse[];
    if (!query) return joinedCourses;
    return joinedCourses.filter(
      (course) =>
        course.title.toLowerCase().includes(query) ||
        course.gameName.toLowerCase().includes(query),
    );
  }, [joinedCourses, search, user]);

  // Real progress lookup for catalog courses (derived display data only).
  const progressById = useMemo(() => {
    const map = new Map<string, { percent: number; doneLessons: number; totalLessons: number; completed: boolean }>();
    if (!state) return map;
    for (const entry of CATALOG) {
      const course = getCourse(entry.id);
      const progress = state.courses[entry.id];
      if (!course || !progress) continue;
      const percent = courseCompletionPercent(course, progress);
      map.set(entry.id, {
        percent,
        doneLessons: progress.completedLessonIds.length,
        totalLessons: course.lessons.length,
        completed: percent >= 100,
      });
    }
    return map;
  }, [state]);

  /** Catalog courses with real progress, most recently active first. */
  const progressCourses = useMemo(() => {
    if (!state) return [] as CatalogRowInfo[];
    const joinedIds = new Set(joinedCourses.map((j) => j.courseId));
    return CATALOG.filter((entry) => state.courses[entry.id] && !joinedIds.has(entry.id))
      .map((entry) => ({
        entry,
        percent: progressById.get(entry.id)?.percent,
        totalLessons: progressById.get(entry.id)?.totalLessons,
      }))
      .sort((a, b) => {
        const aAt = state.courses[a.entry.id]?.lastActivityAt ?? '';
        const bAt = state.courses[b.entry.id]?.lastActivityAt ?? '';
        return bAt.localeCompare(aAt);
      });
  }, [state, joinedCourses, progressById]);

  const activeProgressCount =
    progressCourses.filter((info) => (info.percent ?? 0) < 100).length + joinedCourses.length;

  // Continue Learning is prominent only with REAL active progress. Bundled
  // courses show the real percent; custom Game Master courses show everything
  // except the percent bar (their lesson totals live behind the async loader,
  // so no fabricated percentages).
  const continueInfo = useMemo(() => {
    if (!state || !target) return undefined;
    const progressEntry = state.courses[target.course.id];
    const isActive =
      progressEntry &&
      (progressEntry.completedLessonIds.length > 0 ||
        progressEntry.testedOut.length > 0 ||
        progressEntry.xp > 0);
    if (!isActive) return undefined;
    const known = progressById.get(target.course.id);
    return {
      target,
      percent: known?.percent ?? 0,
      progressKnown: Boolean(known),
      xpInCourse: progressEntry?.xp ?? 0,
    };
  }, [state, target, progressById]);

  /** Other active courses, shown as compact rows under the continue card. */
  const otherActiveCourses = useMemo(() => {
    if (!state || !continueInfo) return [] as { entry: CatalogEntry; percent: number }[];
    return progressCourses
      .filter((info) => info.entry.id !== continueInfo.target.course.id && (info.percent ?? 0) > 0)
      .map((info) => ({ entry: info.entry, percent: info.percent ?? 0 }));
  }, [state, continueInfo, progressCourses]);

  // Explore groups from REAL language metadata; empty-language courses land
  // in an "Other" group so nothing becomes inaccessible.
  const languageGroups = useMemo(() => {
    const byLanguage = new Map<string, CatalogEntry[]>();
    for (const entry of matchedCatalog) {
      if (!entry.available) continue;
      const key = entry.language.trim() || 'other';
      const list = byLanguage.get(key) ?? [];
      list.push(entry);
      byLanguage.set(key, list);
    }
    const sortedKeys = Array.from(byLanguage.keys()).sort((a, b) => {
      if (a === 'other') return 1;
      if (b === 'other') return -1;
      return a.localeCompare(b);
    });
    return sortedKeys.map((key) => {
      const courses = byLanguage.get(key) ?? [];
      const sorted =
        sortMode === 'az' ? [...courses].sort((a, b) => a.title.localeCompare(b.title)) : courses;
      const difficultySet = Array.from(new Set(courses.map((c) => c.difficulty)));
      return {
        id: `lang-${key}`,
        label: capitalize(key),
        icon: LANGUAGE_ICONS[key] ?? ('library' as keyof typeof Ionicons.glyphMap),
        description: difficultySet.map((d) => DIFFICULTY_LABELS[d] ?? capitalize(d)).join(' · '),
        courses: sorted,
      } satisfies LanguageGroup;
    });
  }, [matchedCatalog, sortMode]);

  const plannedCourses = useMemo(() => matchedCatalog.filter((entry) => !entry.available), [matchedCatalog]);

  const tileInfo = useCallback(
    (entry: CatalogEntry, groupLabel?: string): TiledEntry => {
      const progress = progressById.get(entry.id);
      return {
        info: { entry, percent: progress?.percent, totalLessons: progress?.totalLessons },
        groupLabel,
      };
    },
    [progressById],
  );

  function clearFilters() {
    setSearch('');
    setLanguageFilter(null);
    setDifficultyFilter(null);
    setAvailabilityFilter('all');
  }

  const changeTab = (next: LibraryTab) => {
    if (next === tab) return;
    animateLayout();
    setTabOverride(next);
  };

  const toggleGroup = (groupId: string) => {
    animateLayout();
    setExpandedGroups((current) => ({ ...current, [groupId]: !current[groupId] }));
  };

  const openCourse = useCallback(
    (courseId: string) => {
      router.push({ pathname: '/course/[courseId]', params: { courseId } });
    },
    [router],
  );

  // ---------------------------------------------------------------------------
  // Row model
  // ---------------------------------------------------------------------------
  const query = search.trim().toLowerCase();
  const searching = query !== '';

  const rows = useMemo((): LibraryRow[] => {
    const list: LibraryRow[] = [];

    if (searching) {
      // Search reaches every source regardless of collapsed groups: joined
      // courses first, then flat catalog matches across all languages.
      if (user && joinedMatches.length > 0) {
        list.push({ key: 's-joined-label', kind: 'section-label', title: 'From your Games', subtitle: 'Courses assigned to Games you joined.' });
        for (const course of joinedMatches) {
          const progress = progressById.get(course.courseId);
          list.push({
            key: `s-joined-${course.gameId}-${course.courseId}`,
            kind: 'joined-card',
            course,
            percent: progress?.percent,
            doneLessons: progress?.doneLessons,
            totalLessons: progress?.totalLessons,
          });
        }
      }
      if (matchedCatalog.length > 0) {
        list.push({ key: 's-catalog-label', kind: 'section-label', title: 'Catalog matches', subtitle: `${matchedCatalog.length} course${matchedCatalog.length === 1 ? '' : 's'} found.` });
        for (const entry of matchedCatalog) {
          const info = tileInfo(entry, capitalize(entry.language));
          list.push(
            entry.available
              ? { key: `s-tile-${entry.id}`, kind: 'group-tile', groupLabel: capitalize(entry.language), info: info.info }
              : { key: `s-tile-${entry.id}`, kind: 'planned-tile', groupLabel: capitalize(entry.language), info: info.info },
          );
        }
      }
      if (list.length === 0) {
        list.push({
          key: 's-empty',
          kind: 'empty',
          variant: 'no-results',
          actionLabel: 'Clear search & filters',
          action: 'clear',
        });
      }
      list.push({ key: 'footnote', kind: 'footnote' });
      return list;
    }

    if (tab === 'learning') {
      const waitingForGames = Boolean(user) && joinedStatus === 'loading' && joinedCourses.length === 0;
      if (waitingForGames) {
        list.push({ key: 'skeleton', kind: 'skeleton' });
      } else if (user && joinedCourses.length > 0) {
        list.push({
          key: 'joined-label',
          kind: 'section-label',
          title: 'From your Games',
          subtitle: 'Courses your Game Master assigned to you.',
          syncing: refreshingJoined,
        });
        for (const course of joinedCourses) {
          const progress = progressById.get(course.courseId);
          list.push({
            key: `joined-${course.gameId}-${course.courseId}`,
            kind: 'joined-card',
            course,
            percent: progress?.percent,
            doneLessons: progress?.doneLessons,
            totalLessons: progress?.totalLessons,
          });
        }
      }

      if (progressCourses.length > 0) {
        list.push({
          key: 'progress-label',
          kind: 'section-label',
          title: 'Your courses',
          subtitle: 'Every course tracks its own progress.',
        });
        for (const info of progressCourses) {
          list.push({ key: `progress-${info.entry.id}`, kind: 'progress-card', info });
        }
      }

      const nothingToShow =
        (!user || joinedStatus !== 'loading') &&
        joinedCourses.length === 0 &&
        progressCourses.length === 0;
      if (nothingToShow) {
        list.push({
          key: 'learning-empty',
          kind: 'empty',
          variant: 'no-learning',
          actionLabel: 'Explore courses',
          action: 'explore',
        });
      }
      list.push({ key: 'footnote', kind: 'footnote' });
      return list;
    }

    // Explore: accordion groups (auto-expanded while filters are active so
    // matches are always visible), then the Coming soon group.
    for (const group of languageGroups) {
      const expanded = filtersActive || expandedGroups[group.id] === true;
      list.push({ key: `group-${group.id}`, kind: 'group-header', group, expanded });
      if (expanded) {
        for (const entry of group.courses) {
          const { info } = tileInfo(entry);
          list.push({ key: `tile-${group.id}-${entry.id}`, kind: 'group-tile', info });
        }
      }
    }
    if (plannedCourses.length > 0) {
      const expanded = filtersActive || expandedGroups['planned'] === true;
      list.push({ key: 'group-planned', kind: 'planned-group-header', count: plannedCourses.length, expanded });
      if (expanded) {
        for (const entry of plannedCourses) {
          const { info } = tileInfo(entry);
          list.push({ key: `tile-planned-${entry.id}`, kind: 'planned-tile', info });
        }
      }
    }
    if (languageGroups.length === 0 && plannedCourses.length === 0) {
      list.push({
        key: 'explore-empty',
        kind: 'empty',
        variant: filtersActive ? 'no-results' : 'no-catalog',
        actionLabel: filtersActive ? 'Clear filters' : undefined,
        action: filtersActive ? 'clear' : 'none',
      });
    }
    list.push({ key: 'footnote', kind: 'footnote' });
    return list;
  }, [
    searching,
    tab,
    user,
    joinedStatus,
    joinedCourses,
    joinedMatches,
    refreshingJoined,
    progressCourses,
    progressById,
    matchedCatalog,
    languageGroups,
    plannedCourses,
    filtersActive,
    expandedGroups,
    tileInfo,
  ]);

  const renderRow = useCallback(
    ({ item }: { item: LibraryRow }) => {
      switch (item.kind) {
        case 'section-label':
          return (
            <View style={styles.sectionRow}>
              <SectionTitle title={item.title} subtitle={item.subtitle} style={{ flex: 1 }} />
              {item.syncing ? <ActivityIndicator size="small" color={C.primary} /> : null}
            </View>
          );
        case 'joined-card':
          return (
            <JoinedCourseCard
              course={item.course}
              progress={
                typeof item.percent === 'number'
                  ? {
                      percent: item.percent,
                      doneLessons: item.doneLessons ?? 0,
                      totalLessons: item.totalLessons ?? 0,
                    }
                  : undefined
              }
              onPress={() => openCourse(item.course.courseId)}
            />
          );
        case 'progress-card': {
          const progress = progressById.get(item.info.entry.id);
          const entry = item.info.entry;
          const completed = progress?.completed ?? false;
          const started = (progress?.percent ?? 0) > 0;
          const course = getCourse(entry.id);
          return (
            <CourseCard
              icon={entry.icon}
              title={entry.title}
              description={entry.description}
              accentBg={accents[entry.accent] ?? C.secondaryBlue}
              status={{
                tone: completed ? 'completed' : 'progress',
                label: completed ? 'Completed' : 'In progress',
              }}
              metaChips={[
                { label: DIFFICULTY_LABELS[entry.difficulty] ?? capitalize(entry.difficulty), icon: 'barbell' },
                { label: entry.language, icon: 'code-slash' },
                ...(course ? [{ label: `${course.lessons.length} lessons`, icon: 'list' as const }] : []),
              ]}
              progress={
                progress && course
                  ? {
                      percent: progress.percent,
                      doneLessons: progress.doneLessons,
                      totalLessons: progress.totalLessons,
                    }
                  : undefined
              }
              cta={{
                label: completed ? 'Review course' : started ? 'Continue course' : 'View course',
                icon: completed ? 'eye' : started ? 'play' : 'arrow-forward',
                onPress: () => openCourse(entry.id),
              }}
              onPressCard={() => openCourse(entry.id)}
            />
          );
        }
        case 'group-header':
          return (
            <CourseCategoryAccordion
              groupId={item.group.id}
              icon={item.group.icon}
              title={item.group.label}
              description={item.group.description}
              count={item.group.courses.length}
              expanded={item.expanded}
              onToggle={toggleGroup}
              accentBg={accents.blue}
            >
              {null}
            </CourseCategoryAccordion>
          );
        case 'group-tile': {
          const progress = progressById.get(item.info.entry.id);
          const entry = item.info.entry;
          const status: CourseStatus = entry.available
            ? progress && progress.percent > 0
              ? { tone: progress.completed ? 'completed' : 'progress', label: progress.completed ? 'Completed' : 'In progress' }
              : { tone: 'available', label: 'Available' }
            : { tone: 'planned', label: entry.statusNote ?? 'Coming soon' };
          const course = getCourse(entry.id);
          const meta = [
            DIFFICULTY_LABELS[entry.difficulty] ?? capitalize(entry.difficulty),
            entry.language,
            course ? `${course.lessons.length} lesson${course.lessons.length === 1 ? '' : 's'}` : null,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <CourseTile
              icon={entry.icon}
              title={entry.title}
              description={entry.description}
              accentBg={accents[entry.accent] ?? C.secondaryBlue}
              status={status}
              meta={meta}
              progressPercent={progress && progress.percent > 0 ? progress.percent : undefined}
              groupLabel={item.groupLabel}
              disabled={!entry.available}
              onPress={entry.available ? () => openCourse(entry.id) : undefined}
            />
          );
        }
        case 'planned-group-header':
          return (
            <CourseCategoryAccordion
              groupId="planned"
              icon="time"
              title="Coming soon"
              description="New courses are on the way."
              count={item.count}
              expanded={item.expanded}
              onToggle={toggleGroup}
              accentBg={C.coral}
            >
              {null}
            </CourseCategoryAccordion>
          );
        case 'planned-tile': {
          const entry = item.info.entry;
          return (
            <CourseTile
              icon={entry.icon}
              title={entry.title}
              description={entry.description}
              accentBg={accents[entry.accent] ?? C.lockedBg}
              status={{ tone: 'planned', label: entry.statusNote ?? 'Coming soon' }}
              meta={capitalize(entry.difficulty) + ' · ' + entry.language}
              groupLabel={item.groupLabel}
              disabled
            />
          );
        }
        case 'skeleton':
          return <CourseListSkeleton groups={1} />;
        case 'empty':
          return (
            <CourseEmptyState
              variant={item.variant}
              actionLabel={item.actionLabel}
              onAction={
                item.action === 'explore'
                  ? () => changeTab('explore')
                  : item.action === 'clear'
                    ? clearFilters
                    : undefined
              }
            />
          );
        case 'footnote':
          return (
            <Text style={styles.footnote}>
              Kodumi keeps every course&apos;s progress separate - finishing one course will never
              mix with another.
            </Text>
          );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [styles, C, accents, progressById, openCourse, expandedGroups],
  );

  if (!state) return null;

  const listHeader = (
    <View style={styles.headerGap}>
      <CourseLibraryHeader
        activeCourses={activeProgressCount}
        totalXp={state.totalXp}
        streak={state.streak}
      />

      {/* Continue Learning - the most prominent section when there is real progress */}
      {continueInfo ? (
        <View style={styles.continueBlock}>
          <ContinueLearningCard
            courseTitle={continueInfo.target.course.title}
            moduleTitle={
              getModule(continueInfo.target.course, continueInfo.target.lesson.moduleId)?.title
            }
            lessonTitle={continueInfo.target.lesson.title}
            percent={continueInfo.percent}
            progressKnown={continueInfo.progressKnown}
            xpInCourse={continueInfo.xpInCourse}
            onContinue={() =>
              router.push({
                pathname: '/lesson/[courseId]/[lessonId]',
                params: {
                  courseId: continueInfo.target.course.id,
                  lessonId: continueInfo.target.lesson.id,
                },
              })
            }
            onOpenCourse={() => openCourse(continueInfo.target.course.id)}
          />
          {otherActiveCourses.length > 0 ? (
            <View style={styles.otherBlock}>
              <Text style={styles.otherCaption}>Also in progress</Text>
              {otherActiveCourses.map((other) => {
                const course = getCourse(other.entry.id);
                return (
                  <CourseMiniRow
                    key={other.entry.id}
                    icon={other.entry.icon}
                    title={other.entry.title}
                    percent={course ? courseCompletionPercent(course, state.courses[other.entry.id]) : other.percent}
                    onPress={() => openCourse(other.entry.id)}
                  />
                );
              })}
            </View>
          ) : null}
        </View>
      ) : (
        <NeoCard bg={C.mint}>
          <Pressable
            onPress={() => changeTab('explore')}
            accessibilityRole="button"
            accessibilityLabel="Discover courses"
            style={styles.discoveryRow}
          >
            <View style={[styles.discoveryIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Ionicons name="compass" size={22} color={C.navy} />
            </View>
            <View style={styles.discoveryText}>
              <Text style={styles.discoveryTitle}>Ready for a new quest?</Text>
              <Text style={styles.discoveryBody}>
                Browse the course library and pick where your learning adventure starts.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.navy} />
          </Pressable>
        </NeoCard>
      )}

      <CourseLibraryTabs value={tab} onChange={changeTab} learningCount={activeProgressCount} />

      {tab === 'learning' && joinedStatus === 'failed' ? (
        <CourseOfflineNotice
          onRetry={() => {
            loadedOnceRef.current = false;
            setJoinedStatus('loading');
            loadJoinedCoursesWithStatus().then((result) => {
              loadedOnceRef.current = true;
              setJoinedStatus(result.failed ? 'failed' : 'ready');
              if (!result.failed) setJoinedCourses(result.courses);
            });
          }}
        />
      ) : null}

      <CourseSearchBar
        value={search}
        onChangeText={setSearch}
        activeFilterCount={activeFilterCount}
        onOpenFilters={() => setFiltersOpen(true)}
      />

      <View style={styles.toolbarRow}>
        {tab === 'explore' && !searching ? (
          <NeoButton
            label={sortMode === 'az' ? 'Sort: A-Z' : 'Sort: Recommended'}
            icon="swap-vertical"
            variant="secondary"
            size="sm"
            onPress={() => setSortMode((mode) => (mode === 'az' ? 'recommended' : 'az'))}
          />
        ) : null}
        {filtersActive ? (
          <NeoButton
            label="Clear filters"
            icon="close"
            variant="secondary"
            size="sm"
            onPress={clearFilters}
          />
        ) : null}
        {filtersActive ? (
          <Chip
            label={`${resultCount} course${resultCount === 1 ? '' : 's'} found`}
            icon="funnel"
            bg={C.surface}
          />
        ) : null}
      </View>

      <CourseFilterSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        languages={languages}
        difficulties={difficulties}
        languageFilter={languageFilter}
        difficultyFilter={difficultyFilter}
        availabilityFilter={availabilityFilter}
        onSelectLanguage={setLanguageFilter}
        onSelectDifficulty={setDifficultyFilter}
        onSelectAvailability={setAvailabilityFilter}
        onClearAll={clearFilters}
        resultCount={resultCount}
      />
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <FlatList
        data={rows}
        keyExtractor={(item) => item.key}
        renderItem={renderRow}
        ListHeaderComponent={listHeader}
        contentContainerStyle={[
          styles.content,
          { paddingTop: SPACING.lg, paddingBottom: 140 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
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
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    headerGap: {
      gap: SPACING.lg,
    },
    continueBlock: {
      gap: SPACING.md,
    },
    otherBlock: {
      gap: 2,
    },
    otherCaption: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      color: C.textFaint,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      paddingHorizontal: SPACING.xs,
      marginBottom: 2,
    },
    discoveryRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      minHeight: 56,
    },
    discoveryIcon: {
      width: 46,
      height: 46,
      borderRadius: 15,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    discoveryText: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    discoveryTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      color: C.navy,
    },
    discoveryBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.textMuted,
    },
    toolbarRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: -SPACING.sm,
    },
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
      marginTop: SPACING.sm,
    },
  });
