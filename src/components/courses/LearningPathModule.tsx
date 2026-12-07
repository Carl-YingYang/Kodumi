import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import {
  LearningPathNode,
  type LearningPathNodeStatus,
} from '@/components/courses/LearningPathNode';
import { LearningPathMilestone } from '@/components/courses/LearningPathMilestone';
import type { CourseModule, Lesson } from '@/types';

export interface LearningPathModuleProps {
  module: CourseModule;
  /** 1-based unit number for the kicker. */
  unitNumber: number;
  lessons: Lesson[];
  /** Status per lesson, aligned with `lessons` (computed by the screen). */
  statuses: LearningPathNodeStatus[];
  doneCount: number;
  testedOut: boolean;
  complete: boolean;
  /** Whether this module holds the Player's next lesson. */
  isCurrent: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  accentBg: string;
  /** Module exam button state (existing exam engine). */
  examLabel: string;
  examUnlocked: boolean;
  examComplete: boolean;
  onOpenExam: () => void;
  /** Jump Ahead diagnostic button (existing engine). Hidden when tested out. */
  showJumpAhead: boolean;
  onOpenJumpAhead: () => void;
  onOpenLesson: (lessonId: string, status: LearningPathNodeStatus) => void;
}

/**
 * One unit of the learning trail: banner (identity + progress + exam
 * actions) and the collapsible lesson nodes connected on a vertical rail.
 */
export function LearningPathModule({
  module,
  unitNumber,
  lessons,
  statuses,
  doneCount,
  testedOut,
  complete,
  isCurrent,
  expanded,
  onToggleExpanded,
  accentBg,
  examLabel,
  examUnlocked,
  examComplete,
  onOpenExam,
  showJumpAhead,
  onOpenJumpAhead,
  onOpenLesson,
}: LearningPathModuleProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={styles.block}>
      <NeoCard bg={accentBg} style={styles.banner}>
        <Pressable
          onPress={onToggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={`${module.title}, ${doneCount} of ${lessons.length} lessons done`}
          accessibilityState={{ expanded }}
          style={styles.bannerTop}
        >
          <View style={styles.bannerInfo}>
            <Text style={styles.kicker}>
              Unit {unitNumber}
              {isCurrent ? ' · You are here' : complete ? ' · Completed' : ''}
            </Text>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={2}>
                {module.title}
              </Text>
              <View style={styles.bannerChips}>
                {testedOut ? <Chip label="Tested out" icon="ribbon" bg={C.surface} /> : null}
                {complete && !testedOut ? (
                  <Chip label="Complete" icon="checkmark-circle" bg={C.mint} />
                ) : null}
              </View>
            </View>
            <Text style={styles.description} numberOfLines={2}>
              {module.description}
            </Text>
            <View style={styles.progressRow}>
              <ProgressBar value={doneCount} max={lessons.length} height={12} style={{ flex: 1 }} />
              <Text style={styles.countText}>
                {doneCount}/{lessons.length}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.chevron,
              { backgroundColor: C.surface, borderColor: C.outline },
              expanded && styles.chevronExpanded,
            ]}
          >
            <Ionicons name="chevron-down" size={17} color={C.navy} />
          </View>
        </Pressable>

        <View style={styles.actions}>
          <NeoButton
            label={examLabel}
            icon="library"
            variant={examComplete ? 'mint' : examUnlocked ? 'primary' : 'secondary'}
            size="sm"
            onPress={onOpenExam}
            style={{ flex: 1 }}
          />
          {showJumpAhead ? (
            <NeoButton
              label={complete ? 'Jump ahead' : 'Jump ahead test'}
              icon="rocket"
              variant="lavender"
              size="sm"
              onPress={onOpenJumpAhead}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </NeoCard>

      {expanded ? (
        <View style={styles.path}>
          {lessons.map((lesson, index) => {
            const status = statuses[index] ?? 'locked';
            const xpTotal = lesson.questions.reduce((sum, q) => sum + q.xp, 0);
            return (
              <LearningPathNode
                key={lesson.id}
                lesson={lesson}
                status={status}
                xpTotal={xpTotal}
                isLast={index === lessons.length - 1}
                onPress={onOpenLesson}
              />
            );
          })}
          {complete ? (
            <LearningPathMilestone
              title={testedOut ? 'Unit tested out' : 'Unit complete'}
              subtitle={
                testedOut
                  ? 'Every lesson credited via Jump Ahead'
                  : examComplete
                    ? 'Exam passed - next unit unlocked'
                    : 'Every lesson finished'
              }
              icon={testedOut ? 'rocket' : 'medal'}
              variant={testedOut ? 'ahead' : 'complete'}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    block: {
      gap: SPACING.md,
    },
    banner: {
      gap: SPACING.md,
    },
    bannerTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
    },
    bannerInfo: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    kicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      color: C.navy,
      opacity: 0.7,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      lineHeight: 24,
      color: C.navy,
      flexShrink: 1,
      minWidth: 0,
    },
    bannerChips: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      flexWrap: 'wrap',
    },
    description: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
      opacity: 0.75,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    countText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
      color: C.navy,
    },
    chevron: {
      width: 34,
      height: 34,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chevronExpanded: {
      transform: [{ rotate: '180deg' }],
    },
    actions: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    path: {
      paddingLeft: SPACING.sm,
      paddingTop: SPACING.xs,
    },
  });
