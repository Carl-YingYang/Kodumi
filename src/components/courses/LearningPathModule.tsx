import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { Chip, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { TERMS } from '@/constants/terms';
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
  /** Show the exam / jump-ahead action row (Home shows it only on the active unit). */
  showActions?: boolean;
  /** Allow action labels to wrap to a second line instead of truncating. */
  actionLabelLines?: number;
  /** Also suffix completed units with "· Completed" in the kicker. */
  showCompletedKicker?: boolean;
  /** Reserved side column width beside the lesson path (companion dock). */
  sideGutterWidth?: number;
  /** Content of the side column, aligned to the current lesson row. */
  sideSlot?: ReactNode;
  /** Fires the path column's y inside the unit block (scroll anchoring). */
  onPathLayout?: (y: number) => void;
  /** Fires the current lesson row's y inside the path column (docking). */
  onCurrentRowLayout?: (y: number) => void;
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
  showActions = true,
  actionLabelLines = 1,
  showCompletedKicker = true,
  sideGutterWidth,
  sideSlot,
  onPathLayout,
  onCurrentRowLayout,
}: LearningPathModuleProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  /** Index of the up-next lesson (whose row docks the companion). */
  const currentRowIndex = useMemo(
    () => statuses.findIndex((status) => status === 'current'),
    [statuses],
  );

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
              {isCurrent ? ' · You are here' : complete && showCompletedKicker ? ' · Completed' : ''}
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

        {showActions ? (
          <View style={styles.actions}>
            <NeoButton
              label={examLabel}
              icon="library"
              variant={examComplete ? 'mint' : examUnlocked ? 'primary' : 'secondary'}
              size="sm"
              labelLines={actionLabelLines}
              onPress={onOpenExam}
              style={{ flex: 1 }}
            />
            {showJumpAhead ? (
              <NeoButton
                label={TERMS.testOut}
                icon="rocket"
                variant="lavender"
                size="sm"
                labelLines={actionLabelLines}
                onPress={onOpenJumpAhead}
                style={{ flex: 1 }}
              />
            ) : null}
          </View>
        ) : null}
      </NeoCard>

      {expanded ? (
        <View
          style={styles.pathRow}
          onLayout={onPathLayout ? (event: LayoutChangeEvent) => onPathLayout(event.nativeEvent.layout.y) : undefined}
        >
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
                  onRowLayout={
                    index === currentRowIndex && onCurrentRowLayout
                      ? (event: LayoutChangeEvent) => onCurrentRowLayout(event.nativeEvent.layout.y)
                      : undefined
                  }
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
          {sideGutterWidth ? (
            <View style={[styles.sideGutter, { width: sideGutterWidth }]}>{sideSlot}</View>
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
      borderRadius: RADIUS.sm,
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
    pathRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    path: {
      flex: 1,
      minWidth: 0,
      paddingLeft: SPACING.sm,
      paddingTop: SPACING.xs,
    },
    sideGutter: {
      alignItems: 'flex-end',
    },
  });
