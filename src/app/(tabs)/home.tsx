import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useIsFocused } from 'expo-router';

import {
  CourseSwitcher,
  type ActiveCourseSummary,
  type SwitcherCourseMeta,
} from '@/components/home/CourseSwitcher';
import { LessonPath } from '@/components/home/LessonPath';
import { StatsBar } from '@/components/home/StatsBar';
import { UnitBanner } from '@/components/home/UnitBanner';
import { LearningPathSkeleton, type LearningPathNodeStatus } from '@/components/courses';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard, ProgressBar } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/Toast';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { hapticTap } from '@/features/feedback/haptics';
import { loadJoinedCourses, type JoinedCourse } from '@/features/learning/joinedCourses';
import { isCustomCourseId, useResolvedCourse } from '@/features/learning/customCourses';
import {
  CATALOG,
  catalogEntry,
  courseOrder,
  getNextLesson,
  isBundledCourseId,
  isScopeTestedOut,
  outlineFor,
  outlineProgressSummary,
} from '@/features/learning/courseRegistry';
import { subjectLabel } from '@/features/learning/coursesCatalog';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { useAppState } from '@/state/AppStateProvider';
import { useAuth } from '@/state/AuthProvider';
import { countDueReviews } from '@/features/learning/reviewQueue';
import { useMarketStore } from '@/features/market/marketStore';
import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';

const TIPS = [
  'Consistency beats intensity.',
  'Small steps, big adventures.',
  'Every lesson makes you stronger.',
  'Mistakes are just practice in disguise.',
  'A few minutes a day keeps the streak alive.',
];

const SHORT_NAMES: Record<string, string> = {
  python: 'Python',
  csharp: 'C#',
  javascript: 'JS',
  sql: 'SQL',
};
/** Max content width so the path stays centered on wide windows. */
const CONTENT_MAX_WIDTH = 560;

/** Bottom breathing room for the path content (Continue is a real sibling
 *  below the scroll view now, so no dock clearance padding is needed). */
const SCROLL_BOTTOM_PADDING = 32;

/** Reserved right gutter that docks the companion beside the current row. */
const GUTTER_WIDE = 148;
const GUTTER_NARROW = 64;
const NARROW_BREAKPOINT = 380;

/** Companion hide bounds: a little above the top, safely above bottom chrome. */
const COMPANION_TOP_MARGIN = -20;
/** Tab bar chrome estimate: item row + paddings + device bottom inset. */
const TAB_BAR_CHROME = 70;
/** Continue panel fallback height before its first layout measurement. */
const CONTINUE_PANEL_FALLBACK = 76;

/** Per-unit layout box inside the scroll content (sticky banner + anchors). */
interface UnitLayout {
  y: number;
  h: number;
}

/** Y of a measured piece inside one unit (path column / current row). */
interface UnitAnchor {
  unitId: string;
  y: number;
}

/**
 * All scroll-driven UI flags in ONE state object. A single scroll flush per
 * animation frame updates every field at most once, so scrolling never
 * triggers a cascade of individual setStates.
 */
interface ScrollUiState {
  bannerModuleId: string | null;
  bannerVisible: boolean;
  companionVisible: boolean;
  showJump: boolean;
}

const SCROLL_UI_IDLE: ScrollUiState = {
  bannerModuleId: null,
  bannerVisible: false,
  companionVisible: false,
  showJump: false,
};

export default function HomeScreen() {
  const { state } = useAppState();
  const { user } = useAuth();
  // Single source of truth for the equipped companion (market store). While
  // the market data is not ready (or the id is unknown) the starter applies.
  const { ready: marketReady, data: marketData } = useMarketStore();
  const equippedCompanionId =
    marketReady && marketData.equipped && getCatalogCompanion(marketData.equipped)
      ? marketData.equipped
      : STARTER_COMPANION_ID;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  const { activeCourseId, resolving, enrolledIds, switchCourse, enrollCourse } = useActiveCourse();
  const resolved = useResolvedCourse(activeCourseId ?? undefined);

  const narrow = windowW < NARROW_BREAKPOINT;
  const gutterWidth = narrow ? GUTTER_NARROW : GUTTER_WIDE;

  const tip = useMemo(() => {
    const day = Number(new Date().getDate() + new Date().getMonth() * 31);
    return TIPS[day % TIPS.length];
  }, []);

  // Courses joined through Games (signed-in learners; guests get []).
  const [joined, setJoined] = useState<JoinedCourse[]>([]);
  useEffect(() => {
    let alive = true;
    loadJoinedCourses()
      .then((list) => {
        if (alive) setJoined(list);
      })
      .catch(() => {
        if (alive) setJoined([]);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const course = resolved.course;
  const progress = course && state ? state.courses[course.id] : undefined;

  // ---------------------------------------------------------------------------
  // Practice entry: due review count for the active course (reload on focus,
  // so finishing a lesson or a practice session updates the badge). All
  // setState happens in the promise continuation, never synchronously here;
  // when no course is active the card is not rendered, so a stale count is
  // harmless.
  // ---------------------------------------------------------------------------
  const isFocused = useIsFocused();
  const [dueCount, setDueCount] = useState<number | null>(null);
  useEffect(() => {
    if (!course?.id) return;
    let alive = true;
    countDueReviews(user?.id ?? null, course.id)
      .then((n) => {
        if (alive) setDueCount(n);
      })
      .catch(() => {
        if (alive) setDueCount(0);
      });
    return () => {
      alive = false;
    };
  }, [course?.id, isFocused, user?.id]);

  const openPractice = useCallback(() => {
    if (!course) return;
    hapticTap();
    router.push({ pathname: '/practice/[courseId]', params: { courseId: course.id } });
  }, [course, router]);

  // ---------------------------------------------------------------------------
  // Switcher data (derived, never hardcoded)
  // ---------------------------------------------------------------------------
  const startedIds = useMemo(() => Object.keys(state?.courses ?? {}), [state]);

  const metaFor = useCallback(
    (courseId: string): SwitcherCourseMeta | null => {
      // Bundled courses resolve from CATALOG metadata only - the switcher
      // never forces full course content into memory.
      const entry = catalogEntry(courseId);
      if (entry && isBundledCourseId(courseId)) {
        const outline = outlineFor(courseId);
        const percent = outline && state?.courses[courseId]
          ? outlineProgressSummary(outline, state.courses[courseId]).percent
          : 0;
        const shortName = SHORT_NAMES[entry.language] ?? subjectLabel(entry.language)
          ?? entry.title.split(' ')[0]?.slice(0, 12);
        return {
          id: entry.id,
          title: entry.title,
          icon: (entry.icon as SwitcherCourseMeta['icon']) ?? 'school',
          tint: accents[entry.accent] ?? C.secondaryBlue,
          percent,
          shortName,
        };
      }
      if (!isCustomCourseId(courseId)) return null;
      const joinedMeta = joined.find((j) => j.courseId === courseId);
      const isStarted = Boolean(state?.courses[courseId]);
      if (!joinedMeta && !isStarted && activeCourseId !== courseId) return null;
      return {
        id: courseId,
        title: joinedMeta?.title ?? 'My course',
        icon: 'code-slash',
        tint: C.secondaryBlue,
        percent: undefined,
        shortName: 'Course',
      };
    },
    [state, joined, accents, C.secondaryBlue, activeCourseId],
  );

  const myCourses = useMemo(() => {
    const ids: string[] = [];
    const push = (id?: string | null) => {
      if (!id) return;
      if (!ids.includes(id) && (isBundledCourseId(id) || isCustomCourseId(id))) ids.push(id);
    };
    push(activeCourseId);
    for (const id of enrolledIds) push(id);
    for (const id of startedIds) push(id);
    for (const j of joined) push(j.courseId);
    return ids.map((id) => metaFor(id)).filter((m): m is SwitcherCourseMeta => m !== null);
  }, [activeCourseId, enrolledIds, startedIds, joined, metaFor]);

  const availableList = useMemo(
    () =>
      CATALOG.filter(
        (e) => e.available && !myCourses.some((m) => m.id === e.id),
      ).map<SwitcherCourseMeta>((e) => ({
        id: e.id,
        title: e.title,
        icon: (e.icon as SwitcherCourseMeta['icon']) ?? 'school',
        tint: accents[e.accent] ?? C.secondaryBlue,
        shortName: SHORT_NAMES[e.language] ?? subjectLabel(e.language)
          ?? e.title.split(' ')[0]?.slice(0, 12),
      })),
    [myCourses, accents, C.secondaryBlue],
  );

  const summary = useMemo<ActiveCourseSummary | null>(() => {
    if (!course || resolved.loading) return null;
    const order = courseOrder(course);
    const done = progress
      ? order.filter(
          (l) =>
            progress.completedLessonIds.includes(l.id) || isScopeTestedOut(progress, 'lesson', l.id),
        ).length
      : 0;
    const entry = catalogEntry(course.id);
    return {
      title: course.title,
      icon: (entry?.icon as ActiveCourseSummary['icon']) ?? 'code-slash',
      tint: accents[course.accent] ?? C.secondaryBlue,
      lessonsDone: done,
      lessonsTotal: order.length,
      xp: progress?.xp ?? 0,
    };
  }, [course, resolved.loading, progress, accents, C.secondaryBlue]);

  // ---------------------------------------------------------------------------
  // Unit expand/collapse (remembered per course for the session; the unit
  // holding the next lesson starts expanded).
  // ---------------------------------------------------------------------------
  const [expansion, setExpansion] = useState<{
    courseId: string;
    map: Record<string, boolean>;
  } | null>(null);

  const nextLesson = course
    ? getNextLesson(course, progress ?? { completedLessonIds: [], testedOut: [] })
    : undefined;

  /** Continue panel height (measured, not assumed) for FAB + companion bounds. */
  const [continuePanelH, setContinuePanelH] = useState(0);
  const continuePanelHRef = useRef(0);
  const dockVisible = Boolean(course && nextLesson);

  /**
   * Bottom chrome the companion must stay clear of: tab bar + the Continue
   * panel when it is on screen. Measured values keep this honest across
   * devices and font scales.
   */
  const bottomChrome =
    TAB_BAR_CHROME +
    Math.max(insets.bottom, 10) +
    (dockVisible ? Math.max(continuePanelH, CONTINUE_PANEL_FALLBACK) : 0);

  const handleContinuePanelLayout = useCallback((event: LayoutChangeEvent) => {
    const h = Math.round(event.nativeEvent.layout.height);
    if (h > 0 && Math.abs(h - continuePanelHRef.current) > 1) {
      continuePanelHRef.current = h;
      setContinuePanelH(h);
    }
  }, []);

  /** Narrow screens: the companion's tip surfaces as a toast (non-obstructive). */
  const handleCompanionTip = useCallback(
    (message: string) => {
      show(message, 'chatbubble-ellipses');
    },
    [show],
  );

  const effectiveExpansion = useMemo(() => {
    if (!course) return {} as Record<string, boolean>;
    if (expansion && expansion.courseId === course.id) return expansion.map;
    const defaults: Record<string, boolean> = {};
    for (const mod of course.modules) {
      defaults[mod.id] = Boolean(nextLesson && nextLesson.moduleId === mod.id);
    }
    return defaults;
  }, [course, expansion, nextLesson]);

  const toggleUnit = useCallback(
    (moduleId: string) => {
      if (!course) return;
      setExpansion((current) => {
        const base =
          current && current.courseId === course.id
            ? current.map
            : (() => {
                const defaults: Record<string, boolean> = {};
                for (const mod of course.modules) {
                  defaults[mod.id] = Boolean(nextLesson && nextLesson.moduleId === mod.id);
                }
                return defaults;
              })();
        return { courseId: course.id, map: { ...base, [moduleId]: !base[moduleId] } };
      });
    },
    [course, nextLesson],
  );

  // ---------------------------------------------------------------------------
  // Scroll + layout tracking: sticky banner, auto-scroll, jump button,
  // companion visibility.
  // ---------------------------------------------------------------------------
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const scrollYRef = useRef(0);
  const autoScrolledRef = useRef('');
  const [unitLayouts, setUnitLayouts] = useState<Record<string, UnitLayout>>({});
  const [pathRowAnchor, setPathRowAnchor] = useState<UnitAnchor | null>(null);
  const [rowAnchor, setRowAnchor] = useState<UnitAnchor | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // One collapsed state for every scroll-driven flag (banner content,
  // banner visibility, companion visibility, jump FAB).
  const [scrollUi, setScrollUi] = useState<ScrollUiState>(SCROLL_UI_IDLE);
  /** Committed mirror of scrollUi so flushes can no-op without re-renders. */
  const scrollUiRef = useRef(scrollUi);
  /** rAF handle of the pending scroll flush (null = nothing scheduled). */
  const scrollFlushRafRef = useRef<number | null>(null);

  /** Commits the next scroll-UI snapshot only when a field actually changed. */
  const applyScrollUi = useCallback((next: ScrollUiState) => {
    const prev = scrollUiRef.current;
    if (
      prev.bannerModuleId === next.bannerModuleId &&
      prev.bannerVisible === next.bannerVisible &&
      prev.companionVisible === next.companionVisible &&
      prev.showJump === next.showJump
    ) {
      return;
    }
    scrollUiRef.current = next;
    setScrollUi(next);
  }, []);

  const bannerModule = useMemo(() => {
    if (!course || course.modules.length === 0) return null;
    const found = scrollUi.bannerModuleId
      ? course.modules.find((m) => m.id === scrollUi.bannerModuleId)
      : undefined;
    if (found) return found;
    // Default: the unit holding the next lesson, else the first unit.
    const next = getNextLesson(course, progress ?? { completedLessonIds: [], testedOut: [] });
    return course.modules.find((m) => m.id === next?.moduleId) ?? course.modules[0];
  }, [course, scrollUi.bannerModuleId, progress]);
  const bannerIndex = course && bannerModule ? course.modules.findIndex((m) => m.id === bannerModule.id) : 0;

  /** The unit that holds the up-next lesson (companion + scroll anchor owner). */
  const activeModuleId = nextLesson?.moduleId ?? null;
  const activeUnitExpanded = activeModuleId ? effectiveExpansion[activeModuleId] === true : false;

  /**
   * Reset per-course tracking when the active course changes. Ref writes and
   * one-shot state resets are safe here (no external system involved);
   * the compiler rule is disabled per the codebase's established pattern.
   */
  useEffect(() => {
    scrollUiRef.current = SCROLL_UI_IDLE;
    autoScrolledRef.current = '';
    scrollYRef.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUnitLayouts({});
    setPathRowAnchor(null);
    setRowAnchor(null);
    setScrollUi(SCROLL_UI_IDLE);
  }, [activeCourseId]);

  const registerUnitLayout = useCallback((moduleId: string, y: number, h: number) => {
    setUnitLayouts((current) => ({ ...current, [moduleId]: { y, h } }));
  }, []);

  const handlePathLayout = useCallback((unitId: string, y: number) => {
    setPathRowAnchor({ unitId, y });
  }, []);

  const handleRowAnchor = useCallback((unitId: string, y: number) => {
    setRowAnchor({ unitId, y });
  }, []);

  const scrollToNode = useCallback((y: number, animated: boolean) => {
    scrollRef.current?.scrollTo({ y: Math.max(0, y - SPACING.sm), animated });
  }, []);

  /**
   * Content-space Y of the current lesson row: content padding + unit block +
   * path column + row. Anchors from different units (or a collapsed active
   * unit) never combine.
   */
  const currentNodeY = useMemo(() => {
    if (!activeModuleId || !activeUnitExpanded) return null;
    if (!rowAnchor || !pathRowAnchor || rowAnchor.unitId !== pathRowAnchor.unitId) return null;
    if (rowAnchor.unitId !== activeModuleId) return null;
    const unit = unitLayouts[rowAnchor.unitId];
    if (!unit) return null;
    return SPACING.lg + unit.y + pathRowAnchor.y + rowAnchor.y;
  }, [activeModuleId, activeUnitExpanded, rowAnchor, pathRowAnchor, unitLayouts]);

  // One-time auto-scroll per course: bring the current row into view.
  useEffect(() => {
    if (!course || currentNodeY == null) return;
    const started = progress && (progress.completedLessonIds.length > 0 || progress.testedOut.length > 0);
    if (!started) return;
    if (autoScrolledRef.current === course.id) return;
    autoScrolledRef.current = course.id;
    const timer = setTimeout(() => scrollToNode(currentNodeY, false), 380);
    return () => clearTimeout(timer);
  }, [course, currentNodeY, progress, scrollToNode]);

  // Companion tracks the current row: visible only while the row is on screen.
  // Covers layout-driven changes (unit expand/collapse) between scroll events.
  useEffect(() => {
    let onScreen = false;
    if (currentNodeY != null) {
      const screenY = currentNodeY - scrollYRef.current;
      onScreen = screenY > COMPANION_TOP_MARGIN && screenY < windowH - bottomChrome;
    }
    if (onScreen !== scrollUiRef.current.companionVisible) {
      applyScrollUi({ ...scrollUiRef.current, companionVisible: onScreen });
    }
  }, [currentNodeY, windowH, bottomChrome, applyScrollUi]);

  /**
   * Flushes the scroll-derived UI (banner content, banner visibility, jump
   * FAB, companion visibility) at most once per animation frame. Reads the
   * latest committed snapshot from refs, so no-op flushes never re-render.
   */
  const flushScrollUi = useCallback(() => {
    const y = scrollYRef.current;
    let next = scrollUiRef.current;
    if (course) {
      // The unit currently under the sticky bars drives banner content.
      let current: string | null = course.modules[0]?.id ?? null;
      for (const mod of course.modules) {
        const layout = unitLayouts[mod.id];
        if (layout && layout.y <= y + 12) current = mod.id;
      }
      // Compact sticky banner only while that unit's inline card is fully
      // scrolled out of view - the two never show at the same time.
      let nextBannerVisible = false;
      if (current) {
        const layout = unitLayouts[current];
        nextBannerVisible = Boolean(layout && layout.y + layout.h <= y + 4);
      }
      next = { ...next, bannerModuleId: current, bannerVisible: nextBannerVisible };
    }
    // Floating "jump to current lesson" appears when the row is far away.
    const far = currentNodeY != null && Math.abs(currentNodeY - y) > 780;
    // Companion hides while the current row is off-screen (below the Continue
    // panel + tab bar chrome, or above the viewport top).
    let companionVisible = next.companionVisible;
    if (currentNodeY != null) {
      const screenY = currentNodeY - y;
      companionVisible = screenY > COMPANION_TOP_MARGIN && screenY < windowH - bottomChrome;
    }
    applyScrollUi({ ...next, companionVisible, showJump: far });
  }, [course, currentNodeY, windowH, bottomChrome, unitLayouts, applyScrollUi]);

  // Cancel a pending scroll flush on unmount.
  useEffect(() => {
    return () => {
      if (scrollFlushRafRef.current !== null) cancelAnimationFrame(scrollFlushRafRef.current);
    };
  }, []);

  const handleScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      // The raw offset is recorded immediately; the (comparatively expensive)
      // flag computation is throttled to one flush per animation frame.
      scrollYRef.current = event.nativeEvent.contentOffset.y;
      if (scrollFlushRafRef.current !== null) return;
      scrollFlushRafRef.current = requestAnimationFrame(() => {
        scrollFlushRafRef.current = null;
        flushScrollUi();
      });
    },
    [flushScrollUi],
  );

  const openLesson = useCallback(
    (lessonId: string, status: LearningPathNodeStatus) => {
      if (!course) return;
      if (status === 'locked') {
        show('Complete the previous lesson to unlock this one.', 'lock-closed');
        return;
      }
      router.push({
        pathname: '/lesson/[courseId]/[lessonId]',
        params: { courseId: course.id, lessonId },
      });
    },
    [course, router, show],
  );

  const openExam = useCallback(
    (examId: string, unlocked: boolean, kind: 'module' | 'course') => {
      if (!unlocked) {
        show(
          kind === 'course'
            ? 'Finish every unit first to unlock the final test.'
            : 'Finish every lesson in this unit first.',
          'lock-closed',
        );
        return;
      }
      router.push({ pathname: '/exam/[examId]', params: { examId } });
    },
    [router, show],
  );

  const openGuidebook = useCallback(() => {
    if (!course) return;
    router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } });
  }, [course, router]);

  /** One-tap resume: the docked Continue starts the next lesson directly. */
  const continueLesson = useCallback(() => {
    if (!course || !nextLesson) return;
    router.push({
      pathname: '/lesson/[courseId]/[lessonId]',
      params: { courseId: course.id, lessonId: nextLesson.id },
    });
  }, [course, nextLesson, router]);

  // ---------------------------------------------------------------------------
  // Loading / empty / error states
  // ---------------------------------------------------------------------------
  const loading = !state || resolving || (Boolean(activeCourseId) && resolved.loading);
  if (loading) {
    return (
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top }]}>
          <View style={styles.centerColumn}>
            <StatsBar
              course={null}
              totalXp={state?.totalXp ?? 0}
              streak={state?.streak ?? 0}
              onOpenSwitcher={() => undefined}
              onOpenSettings={() => router.push('/settings')}
            />
          </View>
        </View>
        <View style={styles.centerColumnBody}>
          <LearningPathSkeleton />
        </View>
      </View>
    );
  }

  const statsCourse = activeCourseId ? metaFor(activeCourseId) : null;

  // Jump FAB sits in a dedicated safe position: above the Continue panel
  // (measured) when the panel is on screen, otherwise just above the tab bar.
  const jumpBottom = dockVisible ? continuePanelH + 10 : 12;

  return (
    <View style={styles.root}>
      {/* Sticky top: stats bar (+ compact unit banner only when the inline
          unit card is scrolled out of view) */}
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.centerColumn}>
          <StatsBar
            course={statsCourse}
            totalXp={state?.totalXp ?? 0}
            streak={state?.streak ?? 0}
            onOpenSwitcher={() => setSwitcherOpen(true)}
            onOpenSettings={() => router.push('/settings')}
          />
          {/* Daily goal lives in ONE place: the compact goal row in the path
              below (kept intentionally out of the app bar - a second goal
              badge up here duplicated it and stole vertical space). */}
          {bannerModule && scrollUi.bannerVisible ? (
            <UnitBanner
              unitNumber={bannerIndex + 1}
              title={bannerModule.title}
              accentBg={accents[bannerModule.accent] ?? C.secondaryBlue}
              onGuidebook={openGuidebook}
            />
          ) : null}
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: SCROLL_BOTTOM_PADDING }]}
      >
        <View style={styles.centerColumn}>
          {course ? (
            <>
              <LessonPath
                key={course.id}
                course={course}
                progress={progress}
                companion={equippedCompanionId}
                tip={tip}
                gutterWidth={gutterWidth}
                narrow={narrow}
                companionHidden={!scrollUi.companionVisible}
                onTipRequest={handleCompanionTip}
                expansion={effectiveExpansion}
                onToggleUnit={toggleUnit}
                onOpenLesson={openLesson}
                onOpenExam={openExam}
                registerUnitLayout={registerUnitLayout}
                onCurrentRowLayout={handleRowAnchor}
                onPathLayout={handlePathLayout}
              />
              {/* Compact daily goal row (kept from the previous Home) */}
              <NeoCard bg={C.surface} style={styles.goalCard}>
                <View style={styles.goalRow}>
                  <Ionicons name="flag" size={17} color={C.success} />
                  <Text style={[styles.goalTitle, { color: C.navy }]}>Daily goal</Text>
                  <View style={styles.goalTrack}>
                    <ProgressBar
                      value={state?.todayXp ?? 0}
                      max={Math.max(1, state?.dailyGoalXp ?? 30)}
                      color={C.success}
                      height={10}
                    />
                  </View>
                  <Text style={[styles.goalCount, { color: C.navy }]}>
                    {state?.todayXp ?? 0} / {state?.dailyGoalXp ?? 30} XP
                  </Text>
                </View>
              </NeoCard>

              {/* Practice: revisits exercises missed in past lessons (Leitner). */}
              <Pressable
                onPress={openPractice}
                accessibilityRole="button"
                accessibilityLabel={`Practice. ${
                  dueCount == null
                    ? 'Revisit what you missed'
                    : dueCount > 0
                      ? `${dueCount} exercises to revisit`
                      : 'All caught up'
                }. Open practice session`}
                style={({ pressed }) => [pressed && { opacity: 0.9 }]}
              >
                <NeoCard bg={C.lavender} style={styles.practiceCard}>
                  <View style={[styles.practiceIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
                    <Ionicons name="refresh" size={17} color={C.navy} />
                  </View>
                  <View style={styles.practiceCopy}>
                    <Text style={[styles.practiceTitle, { color: C.navy }]}>Practice</Text>
                    <Text style={[styles.practiceBody, { color: C.navy }]} numberOfLines={1}>
                      {dueCount == null
                        ? 'Revisit what you missed'
                        : dueCount > 0
                          ? `${dueCount} ${dueCount === 1 ? 'exercise' : 'exercises'} to revisit`
                          : 'All caught up'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={C.navy} />
                </NeoCard>
              </Pressable>
            </>
          ) : (
            <NeoCard bg={C.mint} style={styles.emptyCard}>
              <Text style={[styles.emptyTitle, { color: C.navy }]}>
                {resolved.error ? 'This course is unavailable' : 'Pick your first course'}
              </Text>
              <Text style={[styles.emptyBody, { color: C.navy }]} numberOfLines={3}>
                {resolved.error ?? 'Choose a course from the library to start your path.'}
              </Text>
              <Pressable
                onPress={() => setSwitcherOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Open the course switcher"
                style={({ pressed }) => [styles.emptyButton, { backgroundColor: C.surface, borderColor: C.outline }, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="options" size={16} color={C.navy} />
                <Text style={[styles.emptyButtonText, { color: C.navy }]}>Choose a course</Text>
              </Pressable>
            </NeoCard>
          )}
        </View>
      </ScrollView>

      {/* Continue panel: a real layout sibling BELOW the ScrollView (never
          an overlay and never a fade). Scroll content is clipped at the
          ScrollView's own bottom edge — the panel's top — so lessons, unit
          banners and the final test can never slide underneath it, and the
          last node can never hide behind it. */}
      {course && nextLesson ? (
        <View style={styles.continuePanel} onLayout={handleContinuePanelLayout}>
          <View style={styles.centerColumn}>
            <View style={styles.dockRow}>
              <View style={styles.dockMeta}>
                <Text style={styles.dockKicker}>Next up</Text>
                <Text style={styles.dockTitle} numberOfLines={2}>
                  {nextLesson.title}
                </Text>
              </View>
              <NeoButton
                label="Continue"
                icon="play"
                size="md"
                onPress={continueLesson}
                accessibilityLabel={
                  nextLesson ? `Continue: ${nextLesson.title}` : 'Continue your next lesson'
                }
                style={styles.dockButton}
              />
            </View>
          </View>
        </View>
      ) : null}

      {/* Floating jump-to-current button (dedicated safe slot: above the
          Continue panel, at the trailing edge, shown only when the current
          row is scrolled far away) */}
      {scrollUi.showJump && currentNodeY != null ? (
        <Pressable
          onPress={() => scrollToNode(currentNodeY, true)}
          accessibilityRole="button"
          accessibilityLabel="Jump to your current lesson"
          style={({ pressed }) => [
            styles.jumpButton,
            {
              backgroundColor: C.primary,
              borderColor: C.outline,
              bottom: jumpBottom,
            },
            pressed && { opacity: 0.9 },
          ]}
        >
          <Ionicons name="locate" size={22} color={C.onFill} />
        </Pressable>
      ) : null}

      <CourseSwitcher
        visible={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        myCourses={myCourses}
        availableCourses={availableList}
        activeCourseId={activeCourseId}
        summary={summary}
        onSelectCourse={switchCourse}
        onEnrollCourse={enrollCourse}
        onAddCourse={() => setSwitcherOpen(false)}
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
    header: {
      backgroundColor: C.background,
    },
    centerColumn: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
    },
    centerColumnBody: {
      flex: 1,
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.lg,
    },
    scrollArea: {
      flex: 1,
    },
    scrollContent: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.lg,
    },
    goalCard: {
      marginTop: SPACING.md,
    },
    goalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    goalTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    goalTrack: {
      flex: 1,
      minWidth: 0,
    },
    goalCount: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    practiceCard: {
      marginTop: SPACING.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.md,
    },
    practiceIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    practiceCopy: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    practiceTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    practiceBody: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
    },
    emptyCard: {
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
    },
    emptyBody: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
    },
    emptyButton: {
      minHeight: 46,
      marginTop: SPACING.sm,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      alignSelf: 'flex-start',
      paddingHorizontal: SPACING.lg,
    },
    emptyButtonText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    continuePanel: {
      backgroundColor: C.surface,
      borderTopWidth: 2.5,
      borderColor: C.outline,
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.sm + 2,
      paddingBottom: SPACING.sm + 2,
    },
    dockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    dockMeta: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    dockKicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: C.textMuted,
    },
    dockTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
      lineHeight: 19,
      color: C.navy,
    },
    dockButton: {
      minWidth: 136,
    },
    jumpButton: {
      position: 'absolute',
      right: SPACING.lg,
      width: 52,
      height: 52,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
