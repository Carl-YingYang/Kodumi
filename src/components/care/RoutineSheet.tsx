/**
 * RoutineSheet: "Today's care" — the daily routine (Feed once / Play once /
 * Take a nap) with check marks, the day's progress on the kit's pixel bar,
 * an idempotent PixelButton Claim with the reward, the per-day action caps
 * and the care streak with the next milestone. All numbers are REAL from the
 * care store. (The Evolution section is added with the evolution UI phase.)
 */
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { PixelButton, PixelProgressBar } from '@/components/ui/pixel';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useToast } from '@/components/ui/Toast';
import { useAudio } from '@/features/audio/AudioProvider';
import { useMarketStore } from '@/features/market/marketStore';
import {
  DAILY_ACTION_CAPS,
  ROUTINE_REWARD,
  STAGE_LABELS,
  STAGE_THRESHOLDS,
  STREAK_MILESTONE_REWARDS,
} from '@/features/care/careConstants';
import { canEvolve, stageProgress } from '@/features/care/careEngine';
import { useCareStore } from '@/features/care/careStore';
import { getCatalogCompanion } from '@/features/companions/catalog';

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

export function RoutineSheet({ visible, onClose, onEvolved }: { visible: boolean; onClose: () => void; /** Fired after a successful player-triggered evolution (room plays the flash). */ onEvolved?: (stage: string) => void; }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { data, actions } = useCareStore();
  const { data: market } = useMarketStore();
  const toast = useToast();
  const { playSfx } = useAudio();
  const [claiming, setClaiming] = useState(false);
  const [evolving, setEvolving] = useState(false);

  const done = data.routine.done;
  const doneCount = TASKS.filter((t) => done[t.key]).length;
  const allDone = doneCount === TASKS.length;
  const streak = data.careStreak;
  const milestone = nextMilestone(streak.current);

  // --- Evolution (real numbers from the care store) ---------------------------
  const equippedId = market.equipped;
  const careEntry = equippedId ? data.companions[equippedId] : undefined;
  const currentStage = careEntry?.stage ?? 'baby';
  const progress = careEntry ? stageProgress(careEntry) : { gpTarget: STAGE_THRESHOLDS.baby.gp, daysTarget: STAGE_THRESHOLDS.baby.days, gpCurrent: 0 };
  const evolveReady = careEntry ? canEvolve(careEntry) : false;
  const nextStage = currentStage === 'baby' ? 'teen' : currentStage === 'teen' ? 'adult' : 'max';

  const onEvolve = useCallback(() => {
    if (evolving) return;
    setEvolving(true);
    const result = actions.evolve();
    setEvolving(false);
    if (result.effective) {
      playSfx('celebrate');
      const name = equippedId ? getCatalogCompanion(equippedId)?.name ?? 'Your companion' : 'Your companion';
      toast.show(`${name} evolved to ${STAGE_LABELS[result.stage]}!`, 'sparkles');
      onEvolved?.(result.stage);
      onClose();
    }
  }, [actions, equippedId, evolving, onClose, onEvolved, playSfx, toast]);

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

      {/* Tasks + today's progress on the kit's pixel bar */}
      <View style={[styles.tasks, { borderColor: C.outline, backgroundColor: C.surface }]}>
        <View style={styles.progressRow} accessibilityLabel={`Daily progress ${doneCount} of ${TASKS.length} tasks`}>
          <Text style={[styles.progressLabel, { color: C.textMuted }]}>Today&apos;s progress</Text>
          <PixelProgressBar
            value={doneCount / TASKS.length}
            variant="health"
            scale={2}
            width={96}
            accessibilityLabel={`Daily progress ${doneCount} of ${TASKS.length}`}
          />
          <Text style={[styles.progressCount, { color: C.navy }]}>
            {doneCount}/{TASKS.length}
          </Text>
        </View>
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
        <Text
          style={[styles.capsLine, { color: C.textFaint }]}
          accessibilityLabel={`Per-day caps: ${DAILY_ACTION_CAPS.feeds} feeds, ${DAILY_ACTION_CAPS.plays} plays, ${DAILY_ACTION_CAPS.sleeps} naps`}
        >
          Per-day caps: {DAILY_ACTION_CAPS.feeds} feeds · {DAILY_ACTION_CAPS.plays} plays ·{' '}
          {DAILY_ACTION_CAPS.sleeps} naps
        </Text>
      </View>

      {/* Claim (idempotent — the engine's claimed flag guards double taps) */}
      {data.routine.claimed ? (
        <View
          style={[styles.claimedRow, { borderColor: C.outline, backgroundColor: C.lockedBg }]}
          accessibilityRole="text"
          accessibilityLabel="Reward claimed for today"
        >
          <Ionicons name="checkmark-circle" size={18} color={C.success} />
          <Text style={[styles.claimedText, { color: C.success }]}>Claimed today — come back tomorrow</Text>
        </View>
      ) : (
        <PixelButton
          label={allDone ? `Claim +${ROUTINE_REWARD} Inkbits` : `Claim +${ROUTINE_REWARD} (finish the tasks)`}
          onPress={onClaim}
          disabled={!allDone || claiming}
          block
        >
          <CurrencyIcon size={16} />
        </PixelButton>
      )}

      {/* Evolution */}
      <View style={[styles.evolutionCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <View style={styles.evolutionHeader}>
          <Ionicons name="trending-up" size={15} color={C.primary} />
          <Text style={[styles.evolutionTitle, { color: C.navy }]}>Evolution</Text>
          <Text style={[styles.evolutionStage, { color: C.textMuted }]}>
            {STAGE_LABELS[currentStage]}
            {currentStage !== 'max' ? ` → ${STAGE_LABELS[nextStage]}` : ' (final)'}
          </Text>
        </View>
        <View style={[styles.growthTrack, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <View
            style={[
              styles.growthFill,
              {
                backgroundColor: C.primary,
                width: `${Math.min(100, Math.round((progress.gpCurrent / Math.max(1, progress.gpTarget)) * 100))}%`,
              },
            ]}
          />
        </View>
        <Text style={[styles.evolutionMeta, { color: C.textMuted }]} accessibilityLabel={`Growth points ${progress.gpCurrent} of ${progress.gpTarget}, care days ${careEntry?.careDays ?? 0} of ${progress.daysTarget}`}>
          {progress.gpCurrent}/{progress.gpTarget} Growth Points · {Math.min(careEntry?.careDays ?? 0, progress.daysTarget)}/{progress.daysTarget} care days
        </Text>
        {currentStage === 'max' ? (
          <Text style={[styles.evolutionMax, { color: C.success }]}>Fully evolved — the journey is complete.</Text>
        ) : (
          <Pressable
            onPress={onEvolve}
            disabled={!evolveReady || evolving}
            accessibilityRole="button"
            accessibilityLabel={evolveReady ? `Evolve to ${STAGE_LABELS[nextStage]}` : 'Not ready to evolve yet'}
            accessibilityState={{ disabled: !evolveReady }}
            style={({ pressed }) => [
              styles.evolveButton,
              pressed && styles.pressed,
              { backgroundColor: evolveReady ? C.primary : C.disabledBg, borderColor: C.outline },
            ]}
          >
            <Ionicons name="sparkles" size={16} color={evolveReady ? C.onFill : C.textMuted} />
            <Text style={[styles.evolveText, { color: evolveReady ? C.onFill : C.textMuted }]}>
              {evolveReady ? `Evolve to ${STAGE_LABELS[nextStage]}` : 'Keep caring to evolve'}
            </Text>
          </Pressable>
        )}
      </View>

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
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 24,
    },
    progressLabel: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flex: 1,
    },
    progressCount: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    capsLine: {
      fontFamily: FONT.semibold,
      fontSize: 10.5,
      marginTop: 2,
    },
    claimedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      minHeight: 50,
      marginTop: SPACING.md,
    },
    claimedText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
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
    evolutionCard: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      marginTop: SPACING.md,
      gap: 8,
    },
    evolutionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    evolutionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      flex: 1,
    },
    evolutionStage: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    growthTrack: {
      height: 12,
      borderRadius: 999,
      borderWidth: 1.5,
      overflow: 'hidden',
    },
    growthFill: {
      height: '100%',
      borderRadius: 999,
    },
    evolutionMeta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
    },
    evolutionMax: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    evolveButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      minHeight: 46,
    },
    evolveText: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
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
