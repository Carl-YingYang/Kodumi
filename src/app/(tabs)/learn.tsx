import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LessonNode, type LessonNodeStatus } from '@/components/cards/LessonNode';
import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { COLORS, FONT, SPACING } from '@/constants/theme';
import { course, courseOrder, getModuleLessons, isLessonUnlocked } from '@/features/learning/course';
import { useToast } from '@/components/ui/Toast';
import { useAppState } from '@/state/AppStateProvider';
import { Lesson } from '@/types';

const ZIGZAG = [0, 44, 14, 48, 22];

function nodeStatus(lesson: Lesson, completedIds: string[], currentId: string | null): LessonNodeStatus {
  if (completedIds.includes(lesson.id)) return 'completed';
  if (!isLessonUnlocked(lesson.id, completedIds)) return 'locked';
  if (currentId && lesson.id === currentId) return 'current';
  return 'available';
}

export default function LearnScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();

  if (!state) return null;
  const completedIds = state.completedLessonIds;
  const current = courseOrder.find((l) => !completedIds.includes(l.id));

  const openLesson = (lessonId: string, status: LessonNodeStatus) => {
    if (status === 'locked') {
      show('Complete the previous lesson to unlock this one.', 'lock-closed', COLORS.textMuted);
      return;
    }
    router.push({ pathname: '/lesson/[lessonId]', params: { lessonId } });
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Learning path"
        subtitle="Finish a lesson to unlock the next one."
        right={
          <Chip
            label={`${completedIds.length}/${courseOrder.length}`}
            icon="checkmark-circle"
            bg={COLORS.mint}
          />
        }
      />

      {completedIds.length === 0 ? (
        <NeoCard bg={COLORS.yellow}>
          <Text style={styles.welcomeTitle}>Your quest begins here</Text>
          <Text style={styles.welcomeBody}>
            Work through the modules in order. Every lesson is short, friendly and completely
            offline.
          </Text>
          {current ? (
            <NeoButton
              label={`Start: ${current.title}`}
              icon="play"
              fullWidth
              onPress={() => openLesson(current.id, 'current')}
              style={{ marginTop: SPACING.md }}
            />
          ) : null}
        </NeoCard>
      ) : null}

      {course.modules.map((mod) => {
        const lessons = getModuleLessons(mod.id);
        const modDone = lessons.filter((l) => completedIds.includes(l.id)).length;
        const accentBg =
          mod.accent === 'lavender'
            ? COLORS.lavender
            : mod.accent === 'mint'
              ? COLORS.mint
              : COLORS.secondaryBlue;
        return (
          <View key={mod.id} style={styles.moduleBlock}>
            <NeoCard bg={accentBg} style={styles.moduleHeader}>
              <View style={styles.moduleHeaderTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.moduleTitle}>{mod.title}</Text>
                  <Text style={styles.moduleDesc}>{mod.description}</Text>
                </View>
                <Chip label={`${modDone}/${lessons.length}`} icon="checkmark" bg={COLORS.surface} />
              </View>
              <ProgressBar
                value={modDone}
                max={lessons.length}
                height={12}
                style={{ marginTop: SPACING.md }}
              />
            </NeoCard>
            <View style={styles.path}>
              {lessons.map((lesson) => {
                const status = nodeStatus(lesson, completedIds, current?.id ?? null);
                const xpTotal = lesson.questions.reduce((sum, q) => sum + q.xp, 0);
                return (
                  <LessonNode
                    key={lesson.id}
                    lesson={lesson}
                    status={status}
                    xpTotal={xpTotal}
                    indent={ZIGZAG[courseOrder.findIndex((l) => l.id === lesson.id) % ZIGZAG.length]}
                    onPress={() => openLesson(lesson.id, status)}
                  />
                );
              })}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  welcomeTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 17,
    color: COLORS.navy,
  },
  welcomeBody: {
    fontFamily: FONT.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: COLORS.navy,
    opacity: 0.8,
    marginTop: 6,
  },
  moduleBlock: {
    gap: SPACING.lg,
  },
  moduleHeader: {
    gap: SPACING.sm,
  },
  moduleHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  moduleTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    color: COLORS.navy,
  },
  moduleDesc: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.navy,
    opacity: 0.75,
    marginTop: 2,
  },
  path: {
    paddingTop: SPACING.sm,
  },
});
