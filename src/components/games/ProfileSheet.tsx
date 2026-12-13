import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { PixelCompanion } from '@/components/companions/PixelCompanion';
import { ProgressBar } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { TERMS_COPY } from '@/constants/terms';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAppState } from '@/state/AppStateProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';
import {
  CATALOG,
  catalogEntry,
  getCourse,
  getModule,
} from '@/features/learning/courseRegistry';
import { subjectLabel } from '@/features/learning/coursesCatalog';
import { useActiveCourse } from '@/hooks/useActiveCourse';
import { InkbitsAmount } from '@/components/market/InkbitsAmount';
import {
  loadRecentActivity,
} from '@/database/repository';
import { RecentActivityItem } from '@/types';
import { friendlyDate } from '@/utils/date';
import {
  displayNameForCourse,
  preheatCustomCourseTitles,
} from '@/features/learning/customCourses';
import { loadJoinedCourses, type JoinedCourse } from '@/features/learning/joinedCourses';

const SHEET_NATIVE_ID = 'profile-sheet';
const COURSE_COLLAPSE_COUNT = 3;
const ACTIVITY_PREVIEW_COUNT = 3;

/**
 * Profile sheet: identity + real progress. Since the Progress tab was
 * replaced by the Market tab, the per-course progress data moved here:
 * stats row (XP, streak, lessons completed, Inkbits), "My progress" per
 * course, a short recent-activity preview and the achievements count.
 * Works for GUESTS too: name "Guest", local progress only, plus a short
 * sign-in banner pointing at the EXISTING sign-in route. No fake data.
 */
export function ProfileSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile } = useAuth();
  const { state } = useAppState();
  const { data: marketData } = useMarketStore();
  const { prefs: audioPrefs, updatePrefs } = useAudio();
  const { activeCourseId } = useActiveCourse();

  const isGuest = !user;
  // Avatar follows the market store's equipped companion (single source of
  // truth); falls back to the starter while market data is not ready or the
  // id is unknown.
  const equippedCompanionId =
    marketData.equipped && getCatalogCompanion(marketData.equipped)
      ? marketData.equipped
      : STARTER_COMPANION_ID;
  const displayName = isGuest ? 'Guest' : (profile?.display_name ?? '');
  const roleLabel = isGuest ? 'Guest' : profile?.role === 'teacher' ? 'Game Master' : 'Player';
  const activeCourseTitle = activeCourseId
    ? catalogEntry(activeCourseId)?.title ?? null
    : null;

  // "My progress" rows: bundled catalog courses (metadata only), then joined
  // custom courses.
  const registryCourses = useMemo(() => CATALOG.filter((e) => e.available), []);
  const [joinedCustom, setJoinedCustom] = useState<JoinedCourse[]>([]);
  const [showAllCourses, setShowAllCourses] = useState(false);
  const [activity, setActivity] = useState<RecentActivityItem[]>([]);

  useEffect(() => {
    let alive = true;
    // Custom-course title cache for friendly names; then recent activity.
    preheatCustomCourseTitles().then(() => {
      if (!alive) return;
      loadRecentActivity((courseId) => displayNameForCourse(courseId) ?? courseId).then((items) => {
        if (alive) setActivity(items.slice(0, ACTIVITY_PREVIEW_COUNT));
      });
    });
    return () => {
      alive = false;
    };
  }, [state]);

  useEffect(() => {
    let alive = true;
    loadJoinedCourses().then((rows) => {
      if (alive) setJoinedCustom(rows.filter((course) => course.type === 'custom'));
    });
    return () => {
      alive = false;
    };
  }, [user]);

  if (!state) return null;

  const lessonsCompleted = registryCourses.reduce(
    (n, e) => n + (state.courses[e.id]?.completedLessonIds.length ?? 0),
    0,
  );

  interface ProgressRow {
    key: string;
    icon: string;
    badgeText: string;
    title: string;
    done: number;
    total: number;
  }

  // "My progress" lists ONLY courses the learner actually started. Untouched
  // catalog courses (0 lessons done) used to pad the list with dead rows -
  // noise, not progress.
  const rows: ProgressRow[] = [
    ...registryCourses.map<ProgressRow>((entry) => {
      const progress = state.courses[entry.id];
      const done = progress?.completedLessonIds.length ?? 0;
      const total = entry.lessonCount ?? 0;
      return {
        key: entry.id,
        icon: entry.icon || 'book',
        badgeText: subjectLabel(entry.language) ?? entry.language,
        title: entry.title,
        done,
        total: Math.max(total, done),
      };
    }),
    ...joinedCustom.map<ProgressRow>((course) => {
      const progress = state.courses[course.courseId];
      const done = progress?.completedLessonIds.length ?? 0;
      return {
        key: course.courseId,
        icon: 'sparkles',
        badgeText: course.language,
        title: displayNameForCourse(course.courseId) ?? course.title,
        done,
        total: Math.max(course.lessonCount, done),
      };
    }),
  ].filter((row) => row.done > 0);

  const visibleRows = showAllCourses ? rows : rows.slice(0, COURSE_COLLAPSE_COUNT);
  const hiddenCount = rows.length - COURSE_COLLAPSE_COUNT;

  // Activity titles resolved from real course data when it happens to be
  // loaded (never forcing content in); otherwise the persisted activity
  // title / friendly course name is used.
  const activityTitle = (item: RecentActivityItem): string => {
    if (item.kind === 'lesson') {
      for (const entry of registryCourses) {
        const course = getCourse(entry.id);
        const lesson = course?.lessons.find((l) => l.id === item.refId);
        if (lesson) return lesson.title;
      }
      return item.title || item.refId;
    }
    const courseId = item.refId.split(':')[1] ?? '';
    const course = getCourse(courseId) ?? undefined;
    const courseTitle = course?.title ?? catalogEntry(courseId)?.title ?? item.title;
    if (!course) return courseTitle;
    if (item.kind === 'module_exam') {
      const modId = item.refId.split(':')[2];
      return `${course.title} - ${getModule(course, modId)?.title ?? modId} ${TERMS_COPY.unitTestLower}`;
    }
    if (item.kind === 'course_exam') return `${course.title} ${TERMS_COPY.finalTestLower}`;
    const modId = item.refId.split(':')[2];
    return `${course.title} - ${TERMS_COPY.testOutLower}: ${getModule(course, modId)?.title ?? modId}`;
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Profile"
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.lavender, borderColor: C.outline }]}>
          <Ionicons name="person" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Profile
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>{roleLabel}</Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Ionicons name="close" size={20} color={C.navy} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.listFill}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Guest banner (non-blocking, uses the EXISTING sign-in route) */}
        {isGuest ? (
          <View style={[styles.guestBanner, { backgroundColor: C.yellow, borderColor: C.outline }]}>
            <View style={styles.guestBannerTextWrap}>
              <Text style={[styles.guestBannerTitle, { color: C.navy }]}>Sign in to keep your progress</Text>
              <Text style={[styles.guestBannerBody, { color: C.textMuted }]}>
                Everything is stored on this device only.
              </Text>
            </View>
            <NeoButton
              label="Sign in"
              icon="log-in"
              size="sm"
              onPress={() => {
                onClose();
                router.push('/(auth)/sign-in');
              }}
            />
          </View>
        ) : null}

        {/* Identity card */}
        <View style={[styles.identity, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(3, C.shadow)]}>
          <View style={[styles.avatar, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
            <PixelCompanion companionId={equippedCompanionId} size={64} />
          </View>
          <View style={styles.identityBody}>
            <Text style={[styles.displayName, { color: C.navy }]} numberOfLines={2}>
              {displayName || 'Player'}
            </Text>
            <View style={[styles.roleChip, { backgroundColor: profile?.role === 'teacher' && !isGuest ? C.yellow : C.secondaryBlue, borderColor: C.outline }]}>
              <Ionicons name={profile?.role === 'teacher' && !isGuest ? 'star' : 'game-controller'} size={11} color={C.navy} />
              <Text style={[styles.roleText, { color: C.navy }]}>{roleLabel}</Text>
            </View>
          </View>
        </View>

        {/* Stats row: XP, streak, lessons completed, Inkbits (real data only) */}
        <View style={styles.statGrid}>
          <View style={[styles.statCell, { backgroundColor: C.yellow, borderColor: C.outline }]}>
            <Ionicons name="flash" size={15} color={C.navy} />
            <Text style={[styles.statValue, { color: C.navy }]}>{state.totalXp}</Text>
            <Text style={[styles.statLabel, { color: C.textMuted }]}>Total XP</Text>
          </View>
          <View style={[styles.statCell, { backgroundColor: C.coral, borderColor: C.outline }]}>
            <Ionicons name="flame" size={15} color={C.navy} />
            <Text style={[styles.statValue, { color: C.navy }]}>{state.streak}</Text>
            <Text style={[styles.statLabel, { color: C.textMuted }]}>Day streak</Text>
          </View>
          <View style={[styles.statCell, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="checkmark-circle" size={15} color={C.navy} />
            <Text style={[styles.statValue, { color: C.navy }]}>{lessonsCompleted}</Text>
            <Text style={[styles.statLabel, { color: C.textMuted }]}>Lessons done</Text>
          </View>
          <View style={[styles.statCell, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
            <InkbitsAmount value={marketData.balance} variant="inline" compact />
            <Text style={[styles.statLabel, { color: C.textMuted }]}>Inkbits</Text>
          </View>
        </View>

        {/* My progress - ONLY started courses, one row each */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: C.navy }]}>My progress</Text>
          {rows.length === 0 ? (
            <View style={[styles.courseRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Text style={[styles.activityEmpty, { color: C.textMuted }]}>
                Finish your first lesson and it shows up here.
              </Text>
            </View>
          ) : (
            <View style={styles.courseRows}>
              {visibleRows.map((row) => {
                return (
                  <View key={row.key} style={[styles.courseRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                    <View style={styles.courseRowTop}>
                      <View style={[styles.courseIcon, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                        <Ionicons name={row.icon as keyof typeof Ionicons.glyphMap} size={16} color={C.navy} />
                      </View>
                      <Text style={[styles.courseTitle, { color: C.navy }]} numberOfLines={1}>
                        {row.title}
                      </Text>
                      <Text
                        style={[styles.courseCount, { color: C.textMuted }]}
                        accessibilityLabel={`${row.done} of ${row.total} lessons complete`}
                      >
                        {row.done}/{row.total}
                      </Text>
                    </View>
                    <ProgressBar value={row.done} max={row.total} height={8} style={styles.courseBar} />
                  </View>
                );
              })}
            </View>
          )}
          {hiddenCount > 0 ? (
            <Pressable
              onPress={() => setShowAllCourses((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={showAllCourses ? 'Show fewer courses' : `Show all courses, ${rows.length} total`}
              accessibilityState={{ expanded: showAllCourses }}
              style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}
            >
              <Text style={[styles.showAllText, { color: C.primary }]}>
                {showAllCourses ? 'Show fewer' : `Show all (${rows.length})`}
              </Text>
              <Ionicons name={showAllCourses ? 'chevron-up' : 'chevron-down'} size={15} color={C.primary} />
            </Pressable>
          ) : null}
        </View>

        {/* Active course (from the app's existing active-course state) */}
        {activeCourseTitle ? (
          <View style={[styles.activeCourse, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
            <Ionicons name="map" size={15} color={C.navy} />
            <Text style={[styles.activeCourseText, { color: C.navy }]} numberOfLines={1}>
              Active: {activeCourseTitle}
            </Text>
          </View>
        ) : null}

        {/* Achievements count (compact replacement for the old grid) */}
        <View style={[styles.achLine, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="medal" size={16} color={C.navy} />
          <Text style={[styles.achText, { color: C.navy }]}>
            Achievements: {state.achievements.length} unlocked
          </Text>
        </View>

        {/* Companion sounds toggle (persists via AudioProvider prefs) */}
        <View style={[styles.achLine, styles.soundsRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="musical-notes" size={16} color={C.navy} />
          <Text style={[styles.achText, { color: C.navy }]}>Companion sounds</Text>
          <Switch
            value={audioPrefs.companionVoiceEnabled}
            onValueChange={(on) => updatePrefs({ companionVoiceEnabled: on })}
            accessibilityLabel="Companion sounds"
            trackColor={{ false: C.lockedBg, true: C.primary }}
            ios_backgroundColor={C.lockedBg}
            thumbColor={C.surface}
          />
        </View>

        {/* Recent activity preview (real data, last 3) */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: C.navy }]}>Recent activity</Text>
          {activity.length === 0 ? (
            <Text style={[styles.activityEmpty, { color: C.textMuted }]}>
              Complete a lesson to start your history.
            </Text>
          ) : (
            <View style={styles.activityList}>
              {activity.map((item, index) => (
                <View key={`${item.refId}-${index}`} style={[styles.activityRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Ionicons name="book" size={14} color={C.textMuted} />
                  <Text style={[styles.activityTitle, { color: C.navy }]} numberOfLines={1}>
                    {activityTitle(item)}
                  </Text>
                  <Text style={[styles.activityDate, { color: C.textFaint }]}>
                    {friendlyDate(item.at.slice(0, 10))}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Settings lives elsewhere; only link it (sign-out stays there). */}
        {!isGuest ? (
          <NeoButton
            label="Open Settings"
            icon="settings"
            variant="secondary"
            fullWidth
            onPress={() => {
              onClose();
              router.push('/settings');
            }}
          />
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerCount: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: C.shadow,
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 2,
    },
    closePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    listFill: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      gap: SPACING.lg,
      paddingBottom: SPACING.xl,
    },
    guestBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    guestBannerTextWrap: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    guestBannerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    guestBannerBody: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
    },
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: RADIUS.pill,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    identityBody: {
      flex: 1,
      gap: SPACING.sm,
      minWidth: 0,
    },
    displayName: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      lineHeight: 24,
    },
    roleChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    roleText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    statGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.md,
    },
    statCell: {
      flexGrow: 1,
      flexBasis: '46%',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 3,
      alignItems: 'flex-start',
    },
    statValue: {
      fontFamily: FONT.extrabold,
      fontSize: 19,
    },
    statLabel: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    section: {
      gap: SPACING.md,
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    courseRows: {
      gap: SPACING.md,
    },
    courseRow: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 8,
    },
    courseRowTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    courseIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    courseTitle: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      flex: 1,
      minWidth: 0,
    },
    courseCount: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    courseBar: {},
    showAll: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 8,
      minHeight: 44,
    },
    showAllText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    activeCourse: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    activeCourseText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flex: 1,
      minWidth: 0,
    },
    achLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    achText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flex: 1,
      minWidth: 0,
    },
    soundsRow: {
      minHeight: 44,
    },
    activityList: {
      gap: SPACING.sm,
    },
    activityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 44,
    },
    activityTitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      flex: 1,
      minWidth: 0,
    },
    activityDate: {
      fontFamily: FONT.semibold,
      fontSize: 11,
    },
    activityEmpty: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
    },
  });
