import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { CharacterStage } from '@/components/characters/CharacterStage';
import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import {
  course,
  getModule,
  getModuleLessons,
  totalLessonCount,
} from '@/features/learning/course';
import { useAppState, useNextLesson } from '@/state/AppStateProvider';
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
  const nextLesson = useNextLesson();

  const tip = useMemo(() => {
    const day = Number(new Date().getDate() + new Date().getMonth() * 31);
    return TIPS[day % TIPS.length];
  }, []);

  if (!state) return null;

  const companion = state.selectedCompanion;
  const goalDone = state.todayXp >= state.dailyGoalXp;
  const latestAch = state.achievements[state.achievements.length - 1];
  const latestAchDef = latestAch
    ? ACHIEVEMENTS.find((a) => a.id === latestAch.id)
    : undefined;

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
        <View>
          <Text style={styles.appName}>CodeQuest</Text>
          <Text style={styles.appTag}>Learn Python with pixel friends</Text>
        </View>
        <View style={styles.headerChips}>
          <Chip label={`${state.totalXp} XP`} icon="flash" bg={COLORS.yellow} />
          <Chip label={`${state.streak} day${state.streak === 1 ? '' : 's'}`} icon="flame" bg={COLORS.coral} />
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

      {/* Daily goal / mission */}
      <NeoCard style={styles.cardGap}>
        <View style={styles.goalRow}>
          <AnimatedSprite companion="moss" size="md" style={styles.goalSprite} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={styles.sectionMini}>
              <Text style={TEXT_h}>Daily mission</Text>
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

      {/* Course card */}
      <NeoCard style={styles.cardGap}>
        <SectionTitle
          title={course.title}
          subtitle={course.description}
          right={
            <Chip
              label={`${state.completedLessonIds.length}/${totalLessonCount}`}
              icon="checkmark-circle"
              bg={COLORS.mint}
            />
          }
        />
        <View style={styles.moduleList}>
          {course.modules.map((mod) => {
            const lessons = getModuleLessons(mod.id);
            const done = lessons.filter((l) => state.completedLessonIds.includes(l.id)).length;
            const accentBg = mod.accent === 'lavender' ? COLORS.lavender : mod.accent === 'mint' ? COLORS.mint : COLORS.secondaryBlue;
            return (
              <View key={mod.id} style={styles.moduleRow}>
                <View style={[styles.moduleDot, { backgroundColor: accentBg }]} />
                <Text style={styles.moduleName} numberOfLines={1}>
                  {getModule(mod.id)?.title ?? mod.title}
                </Text>
                <View style={styles.moduleBar}>
                  <ProgressBar value={done} max={lessons.length} height={10} />
                </View>
                <Text style={styles.moduleCount}>
                  {done}/{lessons.length}
                </Text>
              </View>
            );
          })}
        </View>
        <NeoButton
          label={nextLesson ? `Continue: ${nextLesson.title}` : 'Review the course'}
          icon="play"
          fullWidth
          size="lg"
          onPress={() => {
            if (nextLesson) {
              router.push({ pathname: '/lesson/[lessonId]', params: { lessonId: nextLesson.id } });
            } else {
              router.push('/(tabs)/learn');
            }
          }}
          style={{ marginTop: SPACING.lg }}
        />
      </NeoCard>

      {/* Latest achievement */}
      <NeoCard bg={COLORS.yellow} style={styles.cardGap}>
        <View style={styles.achRow}>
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
        </View>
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
    justifyContent: 'space-between',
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
  headerChips: {
    flexDirection: 'row',
    gap: SPACING.sm,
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
  moduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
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
    fontSize: 13,
    color: COLORS.navy,
    width: 92,
  },
  moduleBar: {
    flex: 1,
  },
  moduleCount: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.textMuted,
    width: 30,
    textAlign: 'right',
  },
  achRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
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
