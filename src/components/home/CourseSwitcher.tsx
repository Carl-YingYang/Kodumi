import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { ProgressBar } from '@/components/ui/primitives';

export interface SwitcherCourseMeta {
  id: string;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  /** Tile tint for the icon. */
  tint: string;
  /** Optional live percent (0-100) when the learner already has progress. */
  percent?: number;
  /** Compact chip label for the stats bar (e.g. "Python"). */
  shortName?: string;
}

export interface ActiveCourseSummary {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  lessonsDone: number;
  lessonsTotal: number;
  xp: number;
}

export interface CourseSwitcherProps {
  visible: boolean;
  onClose: () => void;
  /** Learner's courses (started, enrolled or joined) shown as tiles. */
  myCourses: SwitcherCourseMeta[];
  /** Catalog courses not started yet - tapping one enrolls + activates. */
  availableCourses: SwitcherCourseMeta[];
  activeCourseId: string | null;
  /** Progress summary card for the active course ("X of Y lessons · Z XP"). */
  summary: ActiveCourseSummary | null;
  onSelectCourse: (courseId: string) => void;
  onEnrollCourse: (courseId: string) => void;
  onAddCourse: () => void;
}

const TILE_SIZE = 88;

/**
 * Duolingo-style course switcher bottom sheet: active-course progress card,
 * "My courses" tile row with the active course outlined, a "+" tile that
 * opens the Courses tab, and an "Available courses" row that enrolls on tap.
 * Closes on outside tap, Android back and Escape (web); slides in with a
 * reduced-motion-aware animation.
 */
export function CourseSwitcher({
  visible,
  onClose,
  myCourses,
  availableCourses,
  activeCourseId,
  summary,
  onSelectCourse,
  onEnrollCourse,
  onAddCourse,
}: CourseSwitcherProps) {
  const C = useThemeColors();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(C), [C]);

  const progress = useSharedValue(0);
  const backdrop = useSharedValue(0);
  /** Keeps the Modal mounted for one exit-animation beat before unmounting. */
  const [render, setRender] = useState(visible);
  // Mount immediately when opened (render-phase adjustment pattern).
  if (visible && !render) setRender(true);

  useEffect(() => {
    if (visible) {
      backdrop.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
      progress.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
      return undefined;
    }
    backdrop.value = withTiming(0, { duration: 150, reduceMotion: ReduceMotion.System });
    progress.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System });
    // Unmount only after the exit animation settles (async, never cascading).
    const timer = setTimeout(() => setRender(false), 200);
    return () => clearTimeout(timer);
  }, [visible, backdrop, progress]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * 420 }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  // Android hardware back closes the sheet instead of leaving the screen.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onClose]);

  // Escape closes on web; a light Tab loop keeps focus inside the sheet.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [visible, onClose]);

  const select = useCallback(
    (courseId: string) => {
      onSelectCourse(courseId);
      onClose();
    },
    [onSelectCourse, onClose],
  );

  const enroll = useCallback(
    (courseId: string) => {
      onEnrollCourse(courseId);
      onClose();
    },
    [onEnrollCourse, onClose],
  );

  const addCourse = useCallback(() => {
    onClose();
    router.push('/(tabs)/courses');
  }, [onClose, router]);

  if (!render) return null;

  return (
    <Modal
      visible={render}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <View style={styles.fill}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable style={styles.fill} accessibilityLabel="Close course switcher" onPress={onClose} />
        </Animated.View>
        <Animated.View style={[styles.sheet, { backgroundColor: C.background, borderColor: C.outline }, sheetStyle]}>
          <View style={[styles.grabber, { backgroundColor: C.outline }]} />

          {/* Active course progress card */}
          {summary ? (
            <View style={[styles.summaryCard, { backgroundColor: summary.tint, borderColor: C.outline }, neoShadow(3, C.shadow)]}>
              <View style={[styles.summaryIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <Ionicons name={summary.icon} size={22} color={C.navy} />
              </View>
              <View style={styles.summaryInfo}>
                <Text style={[styles.summaryTitle, { color: C.navy }]} numberOfLines={1}>
                  {summary.title}
                </Text>
                <Text style={[styles.summaryMeta, { color: C.navy }]} numberOfLines={1}>
                  {summary.lessonsTotal > 0
                    ? `${summary.lessonsDone} of ${summary.lessonsTotal} lessons`
                    : 'Lessons coming soon'}{' '}
                  · {summary.xp} XP
                </Text>
                <ProgressBar
                  value={summary.lessonsTotal > 0 ? summary.lessonsDone : 0}
                  max={Math.max(1, summary.lessonsTotal)}
                  height={10}
                  style={{ marginTop: SPACING.sm }}
                />
              </View>
            </View>
          ) : null}

          {myCourses.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: C.textMuted }]}>My courses</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tileRow}
              >
                {myCourses.map((course) => {
                  const isActive = course.id === activeCourseId;
                  return (
                    <View key={course.id} style={styles.tileSlot}>
                      <Pressable
                        onPress={() => select(course.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`${course.title}${isActive ? ' (active course)' : ''}`}
                        accessibilityState={{ selected: isActive }}
                        style={({ pressed }) => [
                          styles.tile,
                          { backgroundColor: C.surface, borderColor: isActive ? C.primary : C.outline },
                          isActive && styles.tileActive,
                          pressed && styles.tilePressed,
                        ]}
                      >
                        <View style={[styles.tileIcon, { backgroundColor: course.tint, borderColor: C.outline }]}>
                          <Ionicons name={course.icon} size={30} color={C.navy} />
                        </View>
                        {isActive ? (
                          <View style={[styles.activeDot, { backgroundColor: C.primary, borderColor: C.surface }]}>
                            <Ionicons name="checkmark" size={12} color={C.onFill} />
                          </View>
                        ) : null}
                      </Pressable>
                      <Text style={[styles.tileLabel, { color: C.navy }]} numberOfLines={2}>
                        {course.title}
                      </Text>
                    </View>
                  );
                })}
                {/* + tile -> Courses tab */}
                <View style={styles.tileSlot}>
                  <Pressable
                    onPress={addCourse}
                    accessibilityRole="button"
                    accessibilityLabel="Add a course"
                    accessibilityHint="Opens the course library"
                    style={({ pressed }) => [
                      styles.tile,
                      styles.tileAdd,
                      { backgroundColor: C.surface, borderColor: C.outline },
                      pressed && styles.tilePressed,
                    ]}
                  >
                    <View style={[styles.tileIcon, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                      <Ionicons name="add" size={30} color={C.navy} />
                    </View>
                  </Pressable>
                  <Text style={[styles.tileLabel, { color: C.textMuted }]} numberOfLines={2}>
                    Add course
                  </Text>
                </View>
              </ScrollView>
            </View>
          ) : (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: C.textMuted }]}>My courses</Text>
              <Text style={[styles.emptyLine, { color: C.navy }]}>
                Pick your first course below to start the trail.
              </Text>
            </View>
          )}

          {availableCourses.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: C.textMuted }]}>Available courses</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tileRow}
              >
                {availableCourses.map((course) => (
                  <View key={course.id} style={styles.tileSlot}>
                    <Pressable
                      onPress={() => enroll(course.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Start ${course.title}`}
                      accessibilityHint="Enrolls you and opens its path on Home"
                      style={({ pressed }) => [
                        styles.tile,
                        { backgroundColor: C.surface, borderColor: C.outline, borderStyle: 'dashed' },
                        pressed && styles.tilePressed,
                      ]}
                    >
                      <View style={[styles.tileIcon, { backgroundColor: course.tint, borderColor: C.outline }]}>
                        <Ionicons name={course.icon} size={30} color={C.navy} />
                      </View>
                      <View style={[styles.plusBadge, { backgroundColor: C.primary, borderColor: C.outline }]}>
                        <Ionicons name="add" size={13} color={C.onFill} />
                      </View>
                    </Pressable>
                    <Text style={[styles.tileLabel, { color: C.navy }]} numberOfLines={2}>
                      {course.title}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    fill: {
      flex: 1,
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(9, 12, 24, 0.55)',
    },
    sheet: {
      marginTop: 'auto',
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderRightWidth: 2,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.xxl,
      gap: SPACING.lg,
      maxHeight: '82%',
    },
    grabber: {
      alignSelf: 'center',
      width: 44,
      height: 5,
      borderRadius: 3,
      opacity: 0.5,
    },
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
    },
    summaryIcon: {
      width: 46,
      height: 46,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryInfo: {
      flex: 1,
      minWidth: 0,
    },
    summaryTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    summaryMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      opacity: 0.8,
      marginTop: 2,
    },
    section: {
      gap: SPACING.sm,
    },
    sectionLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
    },
    emptyLine: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 18,
    },
    tileRow: {
      gap: SPACING.md,
      paddingRight: SPACING.lg,
      paddingVertical: 2,
    },
    tileSlot: {
      width: TILE_SIZE + 12,
      alignItems: 'center',
    },
    tile: {
      width: TILE_SIZE,
      height: TILE_SIZE,
      borderRadius: 22,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileActive: {
      borderWidth: 3,
    },
    tilePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    tileAdd: {
      borderStyle: 'dashed',
    },
    tileIcon: {
      width: 56,
      height: 56,
      borderRadius: 16,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    activeDot: {
      position: 'absolute',
      top: -7,
      right: -7,
      width: 22,
      height: 22,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plusBadge: {
      position: 'absolute',
      bottom: -7,
      right: -7,
      width: 22,
      height: 22,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      lineHeight: 14,
      textAlign: 'center',
      marginTop: 6,
      maxWidth: TILE_SIZE + 8,
    },
  });
