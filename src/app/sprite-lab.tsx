import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { PixelCompanion } from '@/components/companions/PixelCompanion';
import { CompanionStage } from '@/components/companions/CompanionStage';
import { RarityBadge } from '@/components/market/RarityBadge';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { useAppState } from '@/state/AppStateProvider';
import {
  COMPANION_CATALOG,
  RARITY_ORDER,
  type CompanionEntry,
} from '@/features/companions/catalog';
import { EXPRESSIONS } from '@/features/companions/expressions';
import { COURSE_OUTLINES } from '@/features/learning/courseRegistry';
import { milestoneProgress } from '@/features/companions/milestones';
import type { AppState } from '@/types';

/**
 * DEV-ONLY Sprite Lab: every companion x every expression, animation and
 * silhouette checks, plus QA tools (Unlock all / Lock all / simulate
 * milestone progress). Guarded by __DEV__ - never reachable in production
 * builds (the route renders nothing and the tab link only exists in dev).
 */
export default function SpriteLabScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { data, actions } = useMarketStore();
  const { state: appState } = useAppState();

  const [animated, setAnimated] = useState(false);
  const [silhouette, setSilhouette] = useState(false);
  const [sim, setSim] = useState<SimLevel>('none');

  const grouped = useMemo(() => {
    return RARITY_ORDER.map((rarity) => ({
      rarity,
      companions: COMPANION_CATALOG.filter((c) => c.rarity === rarity),
    }));
  }, []);

  // Simulated progress levels for QA of the milestone ladder (read-only;
  // synthetic in-memory state, never persisted).
  const simulated = useMemo(() => buildSimulatedState(appState, sim), [appState, sim]);

  // Dev guard AFTER all hooks: production renders nothing.
  if (!__DEV__) return null;

  const readyUnderSim = (entry: CompanionEntry): boolean => {
    const milestone = entry.obtain.find((o) => o.type === 'milestone');
    if (!milestone || milestone.type !== 'milestone' || !simulated) return false;
    return milestoneProgress(milestone.milestoneId, simulated).complete;
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back"
          style={({ pressed }) => [styles.back, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}>
          <Ionicons name="arrow-back" size={18} color={C.navy} />
        </Pressable>
        <Text style={[styles.title, { color: C.navy }]}>Sprite Lab (dev only)</Text>
      </View>

      <Text style={[styles.note, { color: C.textMuted }]}>
        All 20 companions x all expressions, animations and the locked silhouette. QA tools below
        mutate only the LOCAL prototype market store - never learning progress.
      </Text>

      {/* Dev-only: Sprite Bench for the PNG character feasibility study. */}
      <Pressable
        onPress={() => router.push('/sprite-bench')}
        accessibilityRole="button"
        accessibilityLabel="Open Sprite Bench (dev only)"
        style={({ pressed }) => [styles.benchLink, pressed && styles.pressed, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}
      >
        <Ionicons name="speedometer" size={15} color={C.navy} />
        <Text style={[styles.benchLinkText, { color: C.navy }]}>Sprite Bench — PNG performance proof (dev only)</Text>
      </Pressable>

      {/* Interactions demo */}
      <View style={[styles.section, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <Text style={[styles.sectionTitle, { color: C.navy }]}>Interaction check (tap / hold / poke)</Text>
        <CompanionStage companionId="kodumi" size={128} expression="happy" />
      </View>

      {/* Toggles */}
      <View style={styles.toggleRow}>
        <NeoButton
          label={animated ? 'Animations: ON' : 'Animations: OFF'}
          icon="play"
          size="sm"
          variant={animated ? 'primary' : 'secondary'}
          onPress={() => setAnimated((v) => !v)}
        />
        <NeoButton
          label={silhouette ? 'Silhouettes: ON' : 'Silhouettes: OFF'}
          icon="moon"
          size="sm"
          variant={silhouette ? 'primary' : 'secondary'}
          onPress={() => setSilhouette((v) => !v)}
        />
      </View>

      {/* QA tools */}
      <View style={[styles.section, { backgroundColor: C.surface, borderColor: C.outline }]}>
        <Text style={[styles.sectionTitle, { color: C.navy }]}>QA tools</Text>
        <View style={styles.toolWrap}>
          <NeoButton label="Unlock all (market store)" icon="key" size="sm" onPress={() => actions.devGrant(COMPANION_CATALOG.map((c) => c.id))} />
          <NeoButton label="Lock all (reset demo)" icon="lock-closed" size="sm" variant="secondary" onPress={() => actions.resetDemo()} />
        </View>
        <Text style={[styles.simTitle, { color: C.navy }]}>Simulate milestone progress</Text>
        <View style={styles.toolWrap}>
          {(['none', 'lessons-1', 'lessons-5', 'lessons-10', 'lessons-25', 'streak-7', 'units-2', 'courses-2'] as SimLevel[]).map(
            (level) => (
              <NeoButton
                key={level}
                label={SIM_LABELS[level]}
                size="sm"
                variant={sim === level ? 'primary' : 'secondary'}
                onPress={() => setSim(level)}
              />
            ),
          )}
        </View>
        <Text style={[styles.simNote, { color: C.textMuted }]}>
          Green cards below would show &quot;Reward ready&quot; under the simulated progress.
        </Text>
      </View>

      {/* The roster */}
      {grouped.map(({ rarity, companions }) => (
        <View key={rarity} style={styles.rankBlock}>
          <Text style={[styles.rankTitle, { color: C.navy }]}>{rarity.toUpperCase()}</Text>
          {companions.map((entry) => {
            const wouldBeReady = !data.owned.includes(entry.id) && readyUnderSim(entry);
            return (
              <View
                key={entry.id}
                style={[
                  styles.companionBlock,
                  { backgroundColor: C.surface, borderColor: wouldBeReady ? C.success : C.outline },
                ]}
              >
                <View style={styles.companionHead}>
                  <Text style={[styles.companionName, { color: C.navy }]}>
                    {entry.name} {entry.bound ? '(bound)' : ''}
                  </Text>
                  <RarityBadge rarity={entry.rarity} />
                </View>
                <View style={styles.expressionRow}>
                  {[...EXPRESSIONS, 'blink', 'dizzy'].map((expr) => (
                    <View key={expr} style={styles.expressionCell}>
                      <PixelCompanion
                        companionId={entry.id}
                        size={64}
                        expression={expr as never}
                        silhouette={silhouette}
                        animated={animated}
                        flair={!silhouette}
                      />
                      <Text style={[styles.expressionLabel, { color: C.textFaint }]} numberOfLines={1}>
                        {expr}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

type SimLevel =
  | 'none'
  | 'lessons-1'
  | 'lessons-5'
  | 'lessons-10'
  | 'lessons-25'
  | 'streak-7'
  | 'units-2'
  | 'courses-2';

const SIM_LABELS: Record<SimLevel, string> = {
  none: 'No sim',
  'lessons-1': '1 lesson',
  'lessons-5': '5 lessons',
  'lessons-10': '10 lessons',
  'lessons-25': '25 lessons',
  'streak-7': '7-day streak',
  'units-2': '2 units',
  'courses-2': '2 courses',
};

/** Builds a synthetic AppState for the simulator (never persisted). */
function buildSimulatedState(base: AppState | null | undefined, level: SimLevel): AppState | null {
  if (!base || level === 'none') return null;
  // Metadata-only lesson order from the outlines - no course content needed.
  const pythonOutline = COURSE_OUTLINES['python-foundations'];
  if (!pythonOutline) return base;
  const order = pythonOutline.modules.flatMap((m) => m.lessons);

  const lessons = (n: number) => order.slice(0, n);
  const courses: AppState['courses'] = {
    'python-foundations': {
      ...(base.courses['python-foundations'] ?? {
        courseId: 'python-foundations',
        completedLessonIds: [],
        testedOut: [],
        lastLessonId: null,
      }),
      completedLessonIds: [...new Set([...(base.courses['python-foundations']?.completedLessonIds ?? []), ...lessons(level === 'courses-2' ? 15 : level === 'units-2' ? 10 : level === 'lessons-25' ? 15 : Number(level.split('-')[1]) || 0)])],
    },
  };

  const streak =
    level === 'streak-7' ? 7 : level === 'units-2' || level === 'courses-2' ? 10 : base.streak;

  if (level === 'units-2' || level === 'courses-2') {
    // Mark whole modules complete via full lesson lists.
    courses['python-foundations'].completedLessonIds = [...order];
    if (level === 'courses-2') {
      const aiOutline = COURSE_OUTLINES['ai-foundations'];
      if (aiOutline) {
        courses['ai-foundations'] = {
          ...(base.courses['ai-foundations'] ?? {
            courseId: 'ai-foundations',
            completedLessonIds: [],
            testedOut: [],
            lastLessonId: null,
          }),
          completedLessonIds: aiOutline.modules.flatMap((m) => m.lessons),
        };
      }
    }
  }

  return { ...base, streak, courses };
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingHorizontal: SPACING.lg,
      paddingBottom: 120,
      gap: SPACING.lg,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    benchLink: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: 14,
      paddingVertical: 12,
    },
    benchLinkText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    back: {
      width: 44,
      height: 44,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      flex: 1,
    },
    note: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    section: {
      borderWidth: 2,
      borderRadius: 18,
      padding: SPACING.lg,
      gap: SPACING.md,
      alignItems: 'center',
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    toggleRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    toolWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      width: '100%',
    },
    simTitle: {
      fontFamily: FONT.bold,
      fontSize: 13,
      alignSelf: 'flex-start',
    },
    simNote: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      alignSelf: 'flex-start',
    },
    rankBlock: {
      gap: SPACING.sm,
    },
    rankTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      letterSpacing: 1,
    },
    companionBlock: {
      borderWidth: 2,
      borderRadius: 18,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    companionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    companionName: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    expressionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    expressionCell: {
      alignItems: 'center',
      width: 68,
      gap: 2,
    },
    expressionLabel: {
      fontFamily: FONT.semibold,
      fontSize: 9,
    },
  });
