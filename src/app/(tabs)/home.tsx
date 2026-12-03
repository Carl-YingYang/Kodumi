import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CharacterStage } from '@/components/characters/CharacterStage';
import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import {
  courseCompletionPercent,
  getCourse,
  getModule,
  resolveContinueTarget,
} from '@/features/learning/courseRegistry';
import { useAppState } from '@/state/AppStateProvider';
import { friendlyDate } from '@/utils/date';

const TIPS = [
  'Ready for a new quest?',
  'Every line of code makes you stronger!',
  'Small steps, big adventures.',
  'Bugs are just puzzles in disguise.',
  'Consistency beats intensity.',
];

export default function HomeScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const tip = useMemo(() => {
    const day = Number(new Date().getDate() + new Date().getMonth() * 31);
    return TIPS[day % TIPS.length];
  }, []);

  if (!state) return null;

  const companion = state.selectedCompanion;
  const goalDone = state.todayXp >= state.dailyGoalXp;
  const latestAch = state.achievements[state.achievements.length - 1];
  const latestAchDef = latestAch ? ACHIEVEMENTS.find((a) => a.id === latestAch.id) : undefined;

  // Continue-first: most recently active incomplete lesson of the active course.
  const target = resolveContinueTarget(state.courses, state.lastCourseId, state.lastLessonId);
  const targetCourse = target?.course;
  const targetLesson = target?.lesson;
  const targetModule = targetCourse && targetLesson ? getModule(targetCourse, targetLesson.moduleId) : undefined;
  const targetPercent = targetCourse && state.courses[targetCourse.id]
    ? courseCompletionPercent(targetCourse, state.courses[targetCourse.id])
    : 0;

  const activeCourses = Object.values(state.courses).filter((c) => c.completedLessonIds.length > 0);

  const openLesson = () => {
    if (!targetCourse || !targetLesson) return;
    router.push({
      pathname: '/lesson/[courseId]/[lessonId]',
      params: { courseId: targetCourse.id, lessonId: targetLesson.id },
    });
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.appName}>Kodumi</Text>
          <Text style={styles.appTag}>Learn to code with pixel friends</Text>
        </View>
        <View style={styles.headerRight}>
          <Chip label={`${state.totalXp} XP`} icon="flash" bg={COLORS.yellow} />
          <Chip label={`${state.streak} day${state.streak === 1 ? '' : 's'}`} icon="flame" bg={COLORS.coral} />
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            hitSlop={8}
            style={({ pressed }) => [styles.gearButton, pressed && styles.gearPressed]}
          >
            <Ionicons name="settings" size={22} color={COLORS.navy} />
          </Pressable>
        </View>
      </View>

      {/* Mascot hero card */}
      <NeoCard bg={COLORS.lavender} style={styles.heroCard}>
        <CharacterStage companion={companion} size="hero" style={{ flex: 1 }} />
        <View style={styles.bubbleWrap}>
          <View style={[styles.bubble, neoShadow(3, COLORS.shadow)]}>
            <Text style={styles.bubbleText}>{tip}</Text>
          </View>
          <View style={styles.bubbleTail} />
        </View>
      </NeoCard>

      {/* PICK UP WHERE YOU LEFT OFF - the most prominent section */}
      <NeoCard bg={COLORS.secondaryBlue} style={styles.cardGap}>
        <View style={styles.continueHeader}>
          <Ionicons name="play-circle" size={18} color={COLORS.primary} />
          <Text style={styles.continueTitle}>Pick up where you left off</Text>
        </View>
        {targetCourse && targetLesson ? (
          <>
            <Text style={styles.continueCourse}>{targetCourse.title}</Text>
            <Text style={styles.continueMeta}>
              {targetModule?.title} - Lesson: {targetLesson.title}
            </Text>
            <ProgressBar value={targetPercent} max={100} style={{ marginTop: SPACING.md }} />
            <View style={styles.progressRow}>
              <Text style={styles.progressLabel}>{targetPercent}% of the course</Text>
              <Chip
                label={`${state.courses[targetCourse.id]?.xp ?? 0} XP in course`}
                icon="flash"
                bg={COLORS.yellow}
              />
            </View>
            <NeoButton
              label={targetPercent > 0 ? `Continue: ${targetLesson.title}` : `Start: ${targetLesson.title}`}
              icon="play"
              size="lg"
              fullWidth
              onPress={openLesson}
              style={{ marginTop: SPACING.lg }}
            />
          </>
        ) : (
          <>
            <Text style={styles.continueCourse}>Your adventure awaits</Text>
            <Text style={styles.continueMeta}>
              Every course is finished or not started yet. Visit the course library to pick your next
              quest.
            </Text>
            <NeoButton
              label="Browse courses"
              icon="map"
              size="lg"
              fullWidth
              onPress={() => router.push('/(tabs)/courses')}
              style={{ marginTop: SPACING.lg }}
            />
          </>
        )}
      </NeoCard>

      {/* Daily goal / quest */}
      <NeoCard style={styles.cardGap}>
        <View style={styles.goalRow}>
          <CharacterStage companion="moss" size="md" style={styles.goalSprite} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.sectionMini}>
              <Text style={TEXT_h}>Today&apos;s quest</Text>
              <Chip
                label={goalDone ? 'Goal reached' : `${Math.max(0, state.dailyGoalXp - state.todayXp)} XP to go`}
                icon={goalDone ? 'checkmark-circle' : 'flag'}
                bg={goalDone ? COLORS.mint : COLORS.secondaryBlue}
              />
            </View>
            <Text style={styles.caption}>
              Earn {state.dailyGoalXp} XP today to keep your streak growing.
            </Text>
            <ProgressBar value={state.todayXp} max={state.dailyGoalXp} color={COLORS.success} />
            <Text style={styles.goalCount}>
              {state.todayXp} / {state.dailyGoalXp} XP
            </Text>
          </View>
        </View>
      </NeoCard>

      {/* Active courses */}
      {activeCourses.length > 0 ? (
        <NeoCard style={styles.cardGap}>
          <SectionTitle
            title="Your courses"
            subtitle="Progress is tracked per course."
            right={
              <Chip label={`${activeCourses.length} active`} icon="albums" bg={COLORS.mint} />
            }
          />
          <View style={styles.moduleList}>
            {activeCourses.map((progress) => {
              const course = getCourse(progress.courseId);
              if (!course) return null;
              const percent = courseCompletionPercent(course, progress);
              return (
                <Pressable
                  key={progress.courseId}
                  onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: course.id } })}
                  style={({ pressed }) => [styles.courseRow, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Open course ${course.title}`}
                >
                  <View style={[styles.moduleDot, { backgroundColor: COLORS.secondaryBlue }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.moduleName} numberOfLines={1}>
                      {course.title}
                    </Text>
                    <ProgressBar value={percent} max={100} height={10} style={{ marginTop: 6 }} />
                  </View>
                  <Text style={styles.moduleCount}>{percent}%</Text>
                  <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                </Pressable>
              );
            })}
          </View>
        </NeoCard>
      ) : (
        <NeoCard bg={COLORS.mint} style={styles.cardGap}>
          <Pressable
            onPress={() => router.push('/(tabs)/courses')}
            accessibilityRole="button"
            accessibilityLabel="Discover courses"
            style={({ pressed }) => [styles.discoverRow, pressed && { opacity: 0.8 }]}
          >
            <View style={styles.discoverIcon}>
              <Ionicons name="compass" size={22} color={COLORS.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.discoverTitle}>Discover courses</Text>
              <Text style={styles.caption}>
                Start Python Foundations or peek at what comes next.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
          </Pressable>
        </NeoCard>
      )}

      {/* Latest achievement */}
      <NeoCard bg={COLORS.yellow} style={styles.cardGap}>
        <Pressable
          onPress={() => router.push('/(tabs)/progress')}
          accessibilityRole="button"
          accessibilityLabel="View progress and achievements"
          style={({ pressed }) => [styles.achRow, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.achIcon}>
            <Ionicons
              name={latestAchDef ? (latestAchDef.icon as keyof typeof Ionicons.glyphMap) : 'medal'}
              size={22}
              color={COLORS.navy}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.achTitle}>
              {latestAchDef ? latestAchDef.title : 'No achievements yet'}
            </Text>
            <Text style={styles.achSub}>
              {latestAch && latestAchDef
                ? `Unlocked ${friendlyDate(latestAch.unlockedAt.slice(0, 10))}`
                : 'Finish your first lesson to earn one.'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.navy} />
        </Pressable>
      </NeoCard>
    </ScrollView>
  );
}

const TEXT_h = { fontFamily: FONT.extrabold, fontSize: 16, color: COLORS.navy } as const;

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  appName: {
    fontFamily: FONT.extrabold,
    fontSize: 28,
    color: COLORS.navy,
    letterSpacing: 0.3,
  },
  appTag: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  gearButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearPressed: {
    transform: [{ translateY: 1 }],
    backgroundColor: COLORS.secondaryBlue,
  },
  heroCard: {
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.lavender,
  },
  bubbleWrap: {
    alignItems: 'center',
    marginTop: -6,
  },
  bubble: {
    backgroundColor: COLORS.surface,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    maxWidth: '92%',
  },
  bubbleTail: {
    width: 12,
    height: 12,
    backgroundColor: COLORS.surface,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    borderColor: COLORS.navy,
    transform: [{ rotate: '45deg' }],
    marginTop: -8,
  },
  bubbleText: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: COLORS.navy,
    textAlign: 'center',
  },
  cardGap: {
    gap: SPACING.lg,
  },
  continueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  continueTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  continueCourse: {
    fontFamily: FONT.extrabold,
    fontSize: 22,
    color: COLORS.navy,
  },
  continueMeta: {
    fontFamily: FONT.semibold,
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.navy,
    opacity: 0.75,
    marginTop: 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  progressLabel: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.navy,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  goalSprite: {
    marginLeft: -8,
  },
  sectionMini: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  caption: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  goalCount: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.navy,
    textAlign: 'right',
  },
  moduleList: {
    gap: SPACING.md,
  },
  courseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
  },
  moduleDot: {
    width: 14,
    height: 14,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: COLORS.navy,
  },
  moduleName: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: COLORS.navy,
    flex: 1,
  },
  moduleCount: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.textMuted,
    width: 38,
    textAlign: 'right',
  },
  discoverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 44,
  },
  discoverIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discoverTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  achRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 44,
  },
  achIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  achSub: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.navy,
    opacity: 0.7,
    marginTop: 2,
  },
});
