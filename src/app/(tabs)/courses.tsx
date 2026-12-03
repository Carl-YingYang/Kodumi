import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { CATALOG, courseCompletionPercent, getCourse } from '@/features/learning/courseRegistry';
import { useAppState } from '@/state/AppStateProvider';

const ACCENT_BG: Record<string, string> = {
  blue: COLORS.secondaryBlue,
  lavender: COLORS.lavender,
  mint: COLORS.mint,
  yellow: COLORS.yellow,
  coral: COLORS.coral,
};

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Course library: the central place to discover and enter courses. */
export default function CoursesScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  if (!state) return null;

  const available = CATALOG.filter((c) => c.available);
  const upcoming = CATALOG.filter((c) => !c.available);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Course library"
        subtitle="Pick a course. Each one tracks its own progress."
      />

      {/* Available courses */}
      {available.map((entry) => {
        const course = getCourse(entry.id);
        const progress = state.courses[entry.id];
        const percent = course && progress ? courseCompletionPercent(course, progress) : 0;
        const lessonCount = progress?.completedLessonIds.length ?? 0;
        return (
          <NeoCard key={entry.id} bg={ACCENT_BG[entry.accent] ?? COLORS.secondaryBlue} style={styles.courseCard}>
            <View style={styles.courseTop}>
              <View style={[styles.iconBox, { backgroundColor: COLORS.surface }]}>
                <Ionicons name={entry.icon as keyof typeof Ionicons.glyphMap} size={26} color={COLORS.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={styles.courseTitle}>{entry.title}</Text>
                  <View style={[styles.badge, { backgroundColor: COLORS.mint }]}>
                    <Ionicons name="checkmark" size={12} color={COLORS.success} />
                    <Text style={styles.badgeText}>Available</Text>
                  </View>
                </View>
                <Text style={styles.courseDesc}>{entry.description}</Text>
                <View style={styles.metaRow}>
                  <Chip label={DIFFICULTY_LABELS[entry.difficulty] ?? entry.difficulty} icon="barbell" bg={COLORS.surface} />
                  <Chip label={entry.language} icon="code-slash" bg={COLORS.surface} />
                </View>
              </View>
            </View>

            {progress ? (
              <View style={styles.progressBox}>
                <View style={styles.progressRow}>
                  <Text style={styles.progressText}>Your progress</Text>
                  <Text style={styles.progressValue}>{percent}%</Text>
                </View>
                <ProgressBar value={percent} max={100} />
                <Text style={styles.progressSub}>{lessonCount} lessons completed</Text>
              </View>
            ) : null}

            <NeoButton
              label={progress ? 'Continue course' : 'View course'}
              icon={progress ? 'play' : 'arrow-forward'}
              fullWidth
              size="lg"
              onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: entry.id } })}
            />
          </NeoCard>
        );
      })}

      {/* Coming soon */}
      <SectionTitle
        title="Coming soon"
        subtitle="New courses are on the way."
        style={{ marginTop: SPACING.md }}
      />
      <View style={styles.upcomingList}>
        {upcoming.map((entry) => (
          <View key={entry.id} style={[styles.upcomingCard, neoShadow(3, COLORS.shadow)]}>
            <View style={styles.upcomingTop}>
              <View style={[styles.iconBox, styles.iconBoxSmall, { backgroundColor: ACCENT_BG[entry.accent] ?? COLORS.lockedBg }]}>
                <Ionicons name={entry.icon as keyof typeof Ionicons.glyphMap} size={20} color={COLORS.textFaint} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.courseTitle, styles.upcomingTitle]}>{entry.title}</Text>
                  <View style={[styles.badge, { backgroundColor: COLORS.lockedBg }]}>
                    <Ionicons name="time" size={12} color={COLORS.textMuted} />
                    <Text style={[styles.badgeText, { color: COLORS.textMuted }]}>
                      {entry.statusNote ?? 'Coming soon'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.courseDesc, styles.upcomingDesc]}>{entry.description}</Text>
              </View>
            </View>
            <View style={[styles.lockedBar, { backgroundColor: COLORS.lockedBg }]}>
              <Ionicons name="lock-closed" size={14} color={COLORS.textMuted} />
              <Text style={styles.lockedText}>Not available yet</Text>
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.footnote}>
        Kodumi keeps every course&apos;s progress separate - finishing Python will never mix with
        future courses.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  courseCard: {
    gap: SPACING.lg,
  },
  courseTop: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSmall: {
    width: 44,
    height: 44,
    borderRadius: 14,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  courseTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 19,
    color: COLORS.navy,
  },
  upcomingTitle: {
    color: COLORS.textMuted,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontFamily: FONT.bold,
    fontSize: 11,
    color: COLORS.navy,
  },
  courseDesc: {
    fontFamily: FONT.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.navy,
    opacity: 0.8,
    marginTop: 6,
  },
  upcomingDesc: {
    color: COLORS.textFaint,
    opacity: 1,
  },
  metaRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    flexWrap: 'wrap',
  },
  progressBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressText: {
    fontFamily: FONT.bold,
    fontSize: 13,
    color: COLORS.navy,
  },
  progressValue: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    color: COLORS.primary,
  },
  progressSub: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'right',
  },
  upcomingList: {
    gap: SPACING.md,
  },
  upcomingCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.md,
    opacity: 0.9,
  },
  upcomingTop: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  lockedBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
  },
  lockedText: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  footnote: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.sm,
  },
});
