/**
 * DEV-ONLY Care debug sheet: tune the care engine live to test decay,
 * evolution and streaks. Reachable from Settings's Developer row or a
 * long-press on the companion's name in the room — NEVER from the main
 * screen's UI. Production renders nothing (__DEV__ guard, same pattern as
 * sprite-lab / sprite-bench). Every control goes through the care store's
 * debug actions; no production path is affected.
 */
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useCareStore } from '@/features/care/careStore';
import { useMarketStore } from '@/features/market/marketStore';
import { getCatalogCompanion, STARTER_COMPANION_ID } from '@/features/companions/catalog';
import { canEvolve, stageProgress } from '@/features/care/careEngine';
import { NEED_LOW_THRESHOLD } from '@/features/care/careConstants';
import {
  getDayNightOverride,
  nightFactorFromHours,
  setDayNightOverride,
  subscribeDayNightOverride,
} from '@/features/care/dayNight';
import { NeoSlider } from '@/components/ui/NeoSlider';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: C.navy }]} numberOfLines={2}>
        {label}
      </Text>
      <View style={styles.rowButtons}>{children}</View>
    </View>
  );
}

function Chip({
  label,
  onPress,
  tone = 'normal',
}: {
  label: string;
  onPress: () => void;
  tone?: 'normal' | 'danger' | 'accent';
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.chip,
        pressed && styles.pressed,
        {
          backgroundColor: tone === 'danger' ? C.coral : tone === 'accent' ? C.primary : C.surface,
          borderColor: C.outline,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: tone === 'accent' ? C.onFill : C.navy }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function CareDebugScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width } = useWindowDimensions();
  const { data, actions } = useCareStore();
  const { data: market } = useMarketStore();
  const [testFailures, setTestFailures] = useState<string[] | null>(null);
  // Dev-only day/night override (mirrors the dayNight singleton so the
  // slider stays in sync when the room clears/sets it).
  const [skyOverride, setSkyOverride] = useState<number | null>(() => getDayNightOverride());
  useEffect(() => subscribeDayNightOverride(() => setSkyOverride(getDayNightOverride())), []);

  const equippedId = market.equipped ?? STARTER_COMPANION_ID;
  const companion = getCatalogCompanion(equippedId);
  const care = data.companions[equippedId];
  const needs = care?.needs ?? { hunger: 85, happiness: 85, energy: 85 };
  const progress = care ? stageProgress(care) : null;
  const evolveReady = care ? canEvolve(care) : false;
  const isNarrow = width < 380;

  if (!__DEV__) return null;

  const setNeeds = (key: 'hunger' | 'happiness' | 'energy', delta: number) => {
    const next = { ...needs, [key]: Math.min(100, Math.max(0, Math.round(needs[key] + delta))) };
    actions.debugSetNeeds?.(next);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, backgroundColor: C.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close care debug"
          hitSlop={8}
          style={({ pressed }) => [styles.back, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="chevron-back" size={20} color={C.navy} />
        </Pressable>
        <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
          Care debug
        </Text>
      </View>

      <ScrollView contentContainerStyle={[styles.content, isNarrow && styles.contentNarrow]}>
        {/* State summary */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>
            {companion?.name ?? equippedId} — stage {care?.stage ?? 'baby'}
          </Text>
          <Text style={[styles.mono, { color: C.textMuted }]}>
            needs h/{Math.round(needs.hunger)} · hap/{Math.round(needs.happiness)} · en/{Math.round(needs.energy)}
            {'\n'}
            GP {care?.growthPoints ?? 0}
            {progress ? ` / ${progress.gpTarget}` : ''} · care days {care?.careDays ?? 0}
            {progress ? ` / ${progress.daysTarget}` : ''} {evolveReady ? '· EVOLVE READY' : ''}
            {'\n'}
            sleeping {String(care?.sleeping ?? false)} · today GP {care?.today.gpToday ?? 0}
            {'\n'}
            routine {data.routine.date}: f/{Number(data.routine.done.feed)} p/{Number(data.routine.done.play)} s/{Number(data.routine.done.sleep)} claimed {Number(data.routine.claimed)}
            {'\n'}
            streak {data.careStreak.current} (best {data.careStreak.best}) · low threshold {NEED_LOW_THRESHOLD}
          </Text>
        </View>

        {/* Needs */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>Needs (equipped only)</Text>
          <Row label="Hunger">
            <Chip label="-25" onPress={() => setNeeds('hunger', -25)} />
            <Chip label="+25" onPress={() => setNeeds('hunger', 25)} />
          </Row>
          <Row label="Happiness">
            <Chip label="-25" onPress={() => setNeeds('happiness', -25)} />
            <Chip label="+25" onPress={() => setNeeds('happiness', 25)} />
          </Row>
          <Row label="Energy">
            <Chip label="-25" onPress={() => setNeeds('energy', -25)} />
            <Chip label="+25" onPress={() => setNeeds('energy', 25)} />
          </Row>
        </View>

        {/* Sky (day/night) */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>Sky (day/night preview)</Text>
          <Text style={[styles.mono, { color: C.textMuted }]}>
            {skyOverride === null
              ? 'Using the real device clock'
              : `Forced local time ${String(Math.floor(skyOverride)).padStart(2, '0')}:${String(
                  Math.round((skyOverride % 1) * 60),
                ).padStart(2, '0')} — night factor ${nightFactorFromHours(skyOverride).toFixed(2)}`}
          </Text>
          <NeoSlider
            value={(skyOverride ?? new Date().getHours() + new Date().getMinutes() / 60) / 24}
            onChange={(v) => setDayNightOverride(Math.min(24, Math.max(0, v * 24)))}
            label="Force time of day for the room sky"
          />
          <View style={styles.testRow}>
            <Chip label="Noon" onPress={() => setDayNightOverride(12)} />
            <Chip label="Dusk 18:00" onPress={() => setDayNightOverride(18)} />
            <Chip label="Night 22:00" onPress={() => setDayNightOverride(22)} />
            <Chip label="Dawn 06:00" onPress={() => setDayNightOverride(6)} />
          </View>
          <View style={styles.testRow}>
            <Chip label="Use real time" tone="accent" onPress={() => setDayNightOverride(null)} />
          </View>
        </View>

        {/* Time + growth */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>Fast-forward & growth</Text>
          <Row label="Fast-forward time">
            <Chip label="+1h" onPress={() => actions.debugFastForward?.(3_600_000)} />
            <Chip label="+6h" onPress={() => actions.debugFastForward?.(6 * 3_600_000)} />
            <Chip label="+1d" onPress={() => actions.debugFastForward?.(24 * 3_600_000)} />
            <Chip label="+7d" onPress={() => actions.debugFastForward?.(7 * 24 * 3_600_000)} />
          </Row>
          <Row label="Add Growth Points">
            <Chip label="+50" onPress={() => actions.debugAddGrowthPoints?.(50)} />
            <Chip label="+500" onPress={() => actions.debugAddGrowthPoints?.(500)} />
            <Chip label="+1500" onPress={() => actions.debugAddGrowthPoints?.(1500)} />
          </Row>
          <Row label="Care days">
            <Chip label="+1 day" onPress={() => actions.debugAddCareDays?.(1)} />
            <Chip label="+3 days" onPress={() => actions.debugAddCareDays?.(3)} />
            <Chip label="+10 days" onPress={() => actions.debugAddCareDays?.(10)} />
            <Chip label="+30 days" onPress={() => actions.debugAddCareDays?.(30)} />
          </Row>
        </View>

        {/* Routine + streak */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>Routine & streak</Text>
          <Row label="Routine">
            <Chip label="Fill tasks" onPress={() => actions.debugFillRoutine?.()} />
          </Row>
          <Row label="Streak">
            <Chip label="= 2" onPress={() => actions.debugSetStreak?.(2, Math.max(2, data.careStreak.best))} />
            <Chip label="= 6" onPress={() => actions.debugSetStreak?.(6, Math.max(6, data.careStreak.best))} />
            <Chip label="= 13" onPress={() => actions.debugSetStreak?.(13, Math.max(13, data.careStreak.best))} />
            <Chip label="= 29" onPress={() => actions.debugSetStreak?.(29, Math.max(29, data.careStreak.best))} />
          </Row>
        </View>

        {/* Tests + reset */}
        <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.cardTitle, { color: C.navy }]}>Engine tests</Text>
          <View style={styles.testRow}>
            <Chip
              label="Run care tests"
              tone="accent"
              onPress={() => setTestFailures(actions.runTests?.() ?? [])}
            />
            <Chip
              label="Reset care data"
              tone="danger"
              onPress={() => {
                actions.debugResetCare?.();
                setTestFailures(null);
              }}
            />
          </View>
          {testFailures !== null ? (
            <View style={styles.testResult}>
              {testFailures.length === 0 ? (
                <Text style={[styles.testOk, { color: C.success }]}>All assertions passed.</Text>
              ) : (
                testFailures.map((f) => (
                  <Text key={f} style={[styles.testFail, { color: C.danger }]}>
                    - {f}
                  </Text>
                ))
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.sm,
    },
    back: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    content: {
      padding: SPACING.lg,
      paddingBottom: 48,
      gap: SPACING.md,
    },
    contentNarrow: {
      paddingHorizontal: SPACING.md,
    },
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    cardTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    row: {
      gap: SPACING.xs,
    },
    rowLabel: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    rowButtons: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    chip: {
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: 'center',
    },
    chipText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    testRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    testResult: {
      gap: 3,
    },
    testOk: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    testFail: {
      fontFamily: FONT.regular,
      fontSize: 11.5,
    },
    mono: {
      fontFamily: FONT.mono,
      fontSize: 11,
      lineHeight: 17,
    },
  });
