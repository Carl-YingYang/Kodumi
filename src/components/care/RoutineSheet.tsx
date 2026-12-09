/**
 * RoutineSheet: "Today's care" — the daily routine (Feed once / Play once /
 * Take a nap) with check marks, an idempotent Claim button with the reward,
 * and the care streak with the next milestone. All numbers are REAL from the
 * care store. (The Evolution section is added with the evolution UI phase.)
 */
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useToast } from '@/components/ui/Toast';
import { useAudio } from '@/features/audio/AudioProvider';
import { ROUTINE_REWARD, STREAK_MILESTONE_REWARDS } from '@/features/care/careConstants';
import { useCareStore } from '@/features/care/careStore';

const TASKS: { key: 'feed' | 'play' | 'sleep'; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { key: 'feed', icon: 'restaurant', label: 'Feed once' },
  { key: 'play', icon: 'basketball', label: 'Play once' },
  { key: 'sleep', icon: 'moon', label: 'Take a nap' },
];

function nextMilestone(current: number): { days: number; reward: number } | null {
  const days = Object.keys(STREAK_MILESTONE_REWARDS)
    .map(Number)
    .sort((a, b) => a - b)
    .find((d) => d > current);
  return days ? { days, reward: STREAK_MILESTONE_REWARDS[days] } : null;
}

export function RoutineSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { data, actions } = useCareStore();
  const toast = useToast();
  const { playSfx } = useAudio();
  const [claiming, setClaiming] = useState(false);

  const done = data.routine.done;
  const doneCount = TASKS.filter((t) => done[t.key]).length;
  const allDone = doneCount === TASKS.length;
  const streak = data.careStreak;
  const milestone = nextMilestone(streak.current);

  const onClaim = useCallback(() => {
    if (claiming) return;
    setClaiming(true);
    const result = actions.claimRoutine();
    setClaiming(false);
    if (result.effective) {
      playSfx('achievement');
      const bonus = result.streakMilestoneBonus > 0 ? ` (+${result.streakMilestoneBonus} streak!)` : '';
      toast.show(`+${result.reward} Inkbits claimed${bonus}`, 'diamond');
      onClose();
    }
  }, [actions, claiming, onClose, playSfx, toast]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Today's care routine"
      nativeId="care-routine-sheet"
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
            Today&apos;s care
          </Text>
          <Text style={[styles.subtitle, { color: C.textMuted }]}>Complete all three to claim</Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close daily care"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="close" size={18} color={C.navy} />
        </Pressable>
      </View>

      {/* Tasks */}
      <View style={[styles.tasks, { borderColor: C.outline, backgroundColor: C.surface }]}>
        {TASKS.map((task) => {
          const complete = done[task.key];
          return (
            <View key={task.key} style={styles.taskRow} accessibilityLabel={`${task.label}: ${complete ? 'done' : 'not done yet'}`}>
              <View
                style={[
                  styles.check,
                  { borderColor: C.outline, backgroundColor: complete ? C.success : C.lockedBg },
                ]}
              >
                {complete ? <Ionicons name="checkmark" size={15} color={C.onFill} /> : null}
              </View>
              <Ionicons name={task.icon} size={16} color={C.textMuted} />
              <Text style={[styles.taskLabel, { color: C.navy }]}>{task.label}</Text>
            </View>
          );
        })}
      </View>

      {/* Claim */}
      <Pressable
        onPress={onClaim}
        disabled={!allDone || data.routine.claimed || claiming}
        accessibilityRole="button"
        accessibilityLabel={
          data.routine.claimed
            ? 'Reward claimed for today'
            : allDone
              ? `Claim ${ROUTINE_REWARD} Inkbits reward`
              : 'Complete all three tasks to claim'
        }
        accessibilityState={{ disabled: !allDone || data.routine.claimed }}
        style={({ pressed }) => [
          styles.claim,
          pressed && styles.pressed,
          {
            backgroundColor: allDone && !data.routine.claimed ? C.primary : C.disabledBg,
            borderColor: C.outline,
          },
        ]}
      >
        {data.routine.claimed ? (
          <Ionicons name="checkmark-circle" size={18} color={C.success} />
        ) : (
          <CurrencyIcon size={16} />
        )}
        <Text
          style={[
            styles.claimText,
            { color: allDone && !data.routine.claimed ? C.onFill : data.routine.claimed ? C.success : C.textMuted },
          ]}
        >
          {data.routine.claimed ? 'Claimed today' : allDone ? `Claim +${ROUTINE_REWARD}` : `Claim +${ROUTINE_REWARD} (finish the tasks)`}
        </Text>
      </Pressable>

      {/* Streak */}
      <View style={[styles.streakCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={[styles.streakBadge, { backgroundColor: C.coral, borderColor: C.outline }]}>
          <Ionicons name="flame" size={18} color={C.navy} />
        </View>
        <View style={styles.streakText}>
          <Text style={[styles.streakTitle, { color: C.navy }]}>
            Care streak: {streak.current} day{streak.current === 1 ? '' : 's'}
          </Text>
          <Text style={[styles.streakSub, { color: C.textMuted }]} numberOfLines={1}>
            {milestone
              ? `${milestone.days}-day milestone: +${milestone.reward} Inkbits · best ${streak.best}`
              : `Best streak ${streak.best} · every milestone reached`}
          </Text>
        </View>
      </View>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    headerText: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 19,
    },
    subtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 2,
    },
    close: {
      width: 36,
      height: 36,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    tasks: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.sm,
      gap: 6,
    },
    taskRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 36,
    },
    check: {
      width: 26,
      height: 26,
      borderRadius: 8,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    taskLabel: {
      fontFamily: FONT.bold,
      fontSize: 14,
      flex: 1,
    },
    claim: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      minHeight: 50,
      marginTop: SPACING.md,
    },
    claimText: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    streakCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      marginTop: SPACING.md,
      marginBottom: SPACING.lg,
    },
    streakBadge: {
      width: 40,
      height: 40,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    streakText: {
      flex: 1,
      minWidth: 0,
    },
    streakTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    streakSub: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      marginTop: 1,
    },
  });
