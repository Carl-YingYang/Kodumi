import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ACCENT_BG, Chip, NeoCard, ProgressBar, SectionTitle, StatTile } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING } from '@/constants/theme';
import { ACHIEVEMENTS } from '@/features/gamification/achievements';
import { course, getModuleLessons, totalLessonCount } from '@/features/learning/course';
import { useAppState } from '@/state/AppStateProvider';
import { weekdayLetter, friendlyDate } from '@/utils/date';

export default function ProgressScreen() {
  const { state } = useAppState();
  const insets = useSafeAreaInsets();

  if (!state) return null;
  const goal = Math.max(1, state.dailyGoalXp);
  const achUnlocked = state.achievements.length;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle title="Your progress" subtitle="Everything is stored on this device." />

      <View style={styles.statGrid}>
        <StatTile label="Total XP" value={`${state.totalXp}`} icon="flash" bg={COLORS.yellow} />
        <StatTile
          label="Day streak"
          value={`${state.streak}`}
          icon="flame"
          bg={COLORS.coral}
          iconColor={COLORS.danger}
        />
        <StatTile
          label="Lessons done"
          value={`${state.completedLessonIds.length}/${totalLessonCount}`}
          icon="checkmark-circle"
          bg={COLORS.mint}
          iconColor={COLORS.success}
        />
        <StatTile
          label="Achievements"
          value={`${achUnlocked}/${ACHIEVEMENTS.length}`}
          icon="medal"
          bg={COLORS.lavender}
        />
      </View>

      {/* Weekly goal history */}
      <NeoCard>
        <SectionTitle
          title="Last 7 days"
          subtitle={`Daily goal: ${state.dailyGoalXp} XP`}
          right={<Chip label={`${state.todayXp} XP today`} icon="today" bg={COLORS.secondaryBlue} />}
        />
        <View style={styles.chart}>
          {state.week.map((day) => {
            const isToday = day.date === state.week[state.week.length - 1].date;
            const ratio = Math.min(1, day.xp / goal);
            const h = 12 + ratio * 84;
            return (
              <View key={day.date} style={styles.chartCol}>
                <View style={styles.chartBarSlot}>
                  <View
                    style={[
                      styles.chartBar,
                      {
                        height: h,
                        backgroundColor: isToday ? COLORS.primary : COLORS.secondaryBlue,
                        borderColor: COLORS.navy,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.chartLabel, isToday && styles.chartLabelToday]}>
                  {weekdayLetter(day.date)}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
          <Text style={styles.legendText}>goal hit or partial</Text>
          <Text style={styles.legendHint}>bars grow with XP earned that day</Text>
        </View>
      </NeoCard>

      {/* Modules */}
      <NeoCard>
        <SectionTitle title="Modules" subtitle="Python Basics course" />
        <View style={{ gap: SPACING.lg }}>
          {course.modules.map((mod) => {
            const lessons = getModuleLessons(mod.id);
            const modDone = lessons.filter((l) => state.completedLessonIds.includes(l.id)).length;
            return (
              <View key={mod.id}>
                <View style={styles.moduleRow}>
                  <Text style={styles.moduleName}>{mod.title}</Text>
                  <Text style={styles.moduleCount}>
                    {modDone}/{lessons.length}
                  </Text>
                </View>
                <ProgressBar
                  value={modDone}
                  max={lessons.length}
                  color={mod.accent === 'lavender' ? COLORS.primary : COLORS.success}
                  style={{ marginTop: 8 }}
                />
              </View>
            );
          })}
        </View>
      </NeoCard>

      {/* Achievements */}
      <NeoCard>
        <SectionTitle
          title="Achievements"
          subtitle={`${achUnlocked} of ${ACHIEVEMENTS.length} unlocked`}
        />
        <View style={{ gap: SPACING.md }}>
          {ACHIEVEMENTS.map((ach) => {
            const unlockedAt = state.achievements.find((a) => a.id === ach.id);
            const bg = unlockedAt ? ACCENT_BG[ach.accent] : COLORS.lockedBg;
            return (
              <View key={ach.id} style={[styles.achCard, { backgroundColor: bg }]}>
                <View style={styles.achIcon}>
                  <Ionicons
                    name={ach.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={unlockedAt ? COLORS.navy : COLORS.textFaint}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.achTitle, !unlockedAt && { color: COLORS.textFaint }]}>
                    {ach.title}
                  </Text>
                  <Text style={[styles.achDesc, !unlockedAt && { color: COLORS.textFaint }]}>
                    {ach.description}
                  </Text>
                </View>
                <Text style={[styles.achDate, !unlockedAt && { color: COLORS.textFaint }]}>
                  {unlockedAt ? friendlyDate(unlockedAt.unlockedAt.slice(0, 10)) : ach.requirement}
                </Text>
              </View>
            );
          })}
        </View>
      </NeoCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: SPACING.lg,
    paddingHorizontal: SPACING.sm,
  },
  chartCol: {
    alignItems: 'center',
    flex: 1,
  },
  chartBarSlot: {
    height: 100,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  chartBar: {
    width: 22,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderRadius: 6,
  },
  chartLabel: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 6,
  },
  chartLabelToday: {
    color: COLORS.primary,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.md,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: COLORS.navy,
  },
  legendText: {
    fontFamily: FONT.semibold,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  legendHint: {
    fontFamily: FONT.regular,
    fontSize: 11,
    color: COLORS.textFaint,
    flex: 1,
    textAlign: 'right',
  },
  moduleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moduleName: {
    fontFamily: FONT.bold,
    fontSize: 14,
    color: COLORS.navy,
  },
  moduleCount: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  achCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  achIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.navy,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.navy,
  },
  achDesc: {
    fontFamily: FONT.regular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  achDate: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.navy,
    maxWidth: 76,
    textAlign: 'right',
  },
});
