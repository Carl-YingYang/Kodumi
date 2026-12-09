/**
 * DEV-ONLY Sprite Bench: feasibility + performance proof for the 6 PNG
 * pixel companions. Reachable from Sprite Lab (dev only). Production renders
 * nothing (__DEV__ guard, same pattern as sprite-lab).
 *
 * Scenarios (each runs 10s, Start/Stop):
 *  1. hero         — 1 animated companion at x4 + float, idle @8fps
 *  2. grid-static  — all 20 catalog cards (6 PNG static, 14 code-drawn), scrollable
 *  3. grid-mixed   — the 6 PNG companions animated at x2, 8fps
 *  4. stress-12    — 12 animated sprites at x2, 8fps
 *  5. stress-24    — 24 animated sprites at x2, 8fps (find the limit)
 *  6. state-churn  — one companion switching state every 400ms
 *  7. cold-start   — time from scenario start to first painted hero frame
 *
 * Metrics: UI-thread FPS via reanimated useFrameCallback (true vsync frames),
 * JS-thread lag via a 16ms interval drift sampler, dropped frames (>25ms UI
 * frame), bucketed p95, mounted/animated sprite counts, decoded memory
 * estimate, JS heap when the engine exposes it. Report copies to clipboard.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, PixelRatio } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';

import { PixelCharacter, getAnimatedPixelCharacterCount, getMountedPixelCharacterCount, getTotalCharacterMemoryEstimate } from '@/components/characters/PixelCharacter';
import { getPixelPerfectSize } from '@/components/characters/pixelSize';
import { CompanionCard } from '@/components/companions/CompanionCard';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { COMPANION_CATALOG } from '@/features/companions/catalog';
import { CHARACTER_ART, CHARACTER_ART_IDS, CHARACTER_STATES, type CharacterAnimState } from '@/features/companions/characterManifest';

const RUN_MS = 10000;

type ScenarioId = 'hero' | 'grid-static' | 'grid-mixed' | 'stress-12' | 'stress-24' | 'state-churn' | 'cold-start';

interface ScenarioDef {
  id: ScenarioId;
  label: string;
  detail: string;
  /** UI FPS target; null = informational only. */
  targetFps: number | null;
}

const SCENARIOS: ScenarioDef[] = [
  { id: 'hero', label: '1 · Hero only', detail: '1 animated companion (pixel-perfect, k up to 6) + float, idle @ 8fps', targetFps: 55 },
  { id: 'grid-static', label: '2 · Grid static', detail: 'all 20 catalog cards (6 PNG, 14 code-drawn) — scroll during the run', targetFps: 55 },
  { id: 'grid-mixed', label: '3 · Grid mixed', detail: '6 PNG companions animated at k=2, 8fps', targetFps: 55 },
  { id: 'stress-12', label: '4 · Stress 12', detail: '12 animated sprites at k=2, 8fps', targetFps: 50 },
  { id: 'stress-24', label: '5 · Stress 24', detail: '24 animated sprites at k=2, 8fps (informational)', targetFps: null },
  { id: 'state-churn', label: '6 · State churn', detail: 'one companion switching state every 400ms (swap/preload hitches)', targetFps: null },
  { id: 'cold-start', label: '7 · Cold start', detail: 'scenario start -> first painted hero frame (target < 400ms)', targetFps: null },
];

const BUCKET_EDGES = [16.7, 20, 25, 33.3, 50, 83.3, 125, Infinity];

interface RunResult {
  scenario: ScenarioId;
  label: string;
  seconds: number;
  uiFps: number;
  uiAvgMs: number;
  uiP95Ceiling: number;
  uiMaxMs: number;
  uiDropped: number;
  jsAvgLagMs: number;
  jsMaxLagMs: number;
  jsDropped: number;
  mounted: number;
  animated: number;
  heapMb: number | null;
  coldStartMs: number | null;
  passed: boolean | null;
  verdict: string;
}

interface AccShape {
  count: number;
  total: number;
  min: number;
  max: number;
  dropped: number;
  buckets: number[];
}

const EMPTY_ACC: AccShape = { count: 0, total: 0, min: Infinity, max: 0, dropped: 0, buckets: [0, 0, 0, 0, 0, 0, 0, 0] };

function heapUsedMb(): number | null {
  const perf = (globalThis as { performance?: { memory?: { usedJSHeapSize?: number } } }).performance;
  const bytes = perf?.memory?.usedJSHeapSize;
  return typeof bytes === 'number' && bytes > 0 ? bytes / 1024 / 1024 : null;
}

// ---------------------------------------------------------------------------
// Scenario layouts
// ---------------------------------------------------------------------------

function HeroScenario({ onFirstPaint }: { onFirstPaint?: () => void }) {
  const size = (CHARACTER_ART.kodumi?.size.w ?? 64) * 6;
  return (
    <View style={benchStyles.centerStage}>
      <PixelCharacter companionId="kodumi" state="idle" size={size} fps={8} floating animate onFirstPaint={onFirstPaint} />
    </View>
  );
}

function GridStaticScenario() {
  // Mirrors the real companions tab: a wrap grid mounting ALL cards (no
  // windowing) — 20 catalog cards x 3 repeats = 60, 6 PNG static + 54
  // code-drawn. Scrolling happens through the page ScrollView.
  const windowWidth = useWindowDimensions().width;
  const data = useMemo(() => [...COMPANION_CATALOG, ...COMPANION_CATALOG, ...COMPANION_CATALOG], []);
  const cols = windowWidth >= 520 ? 3 : 2;
  const cardWidth = (Math.min(windowWidth, 560) - 2 * 16 - (cols - 1) * 8) / cols;
  return (
    <View style={benchStyles.grid}>
      {data.map((entry, index) => (
        <CompanionCard
          key={`${entry.id}-${index}`}
          companion={entry}
          status={index % 3 === 0 ? 'equipped' : 'owned'}
          width={cardWidth}
          onPress={() => {}}
        />
      ))}
    </View>
  );
}

function AnimatedGrid({ repeat }: { repeat: number }) {
  const ids = useMemo(() => {
    const all = [...CHARACTER_ART_IDS];
    const out: string[] = [];
    for (let i = 0; i < repeat; i++) out.push(...all);
    return out;
  }, [repeat]);
  return (
    <View style={benchStyles.wrap}>
      {ids.map((id, index) => (
        <PixelCharacter
          key={`${id}-${index}`}
          companionId={id}
          state="idle"
          size={(CHARACTER_ART[id]?.size.w ?? 64) * 2}
          maxScaleK={2}
          fps={8}
          animate
        />
      ))}
    </View>
  );
}

const CHURN_CYCLE: CharacterAnimState[] = [...CHARACTER_STATES];

function StateChurnScenario() {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % CHURN_CYCLE.length), 400);
    return () => clearInterval(id);
  }, []);
  return (
    <View style={benchStyles.centerStage}>
      <PixelCharacter companionId="kodumi" state={CHURN_CYCLE[index]} size={256} fps={8} animate />
      <Text style={benchStyles.churnLabel}>state: {CHURN_CYCLE[index]}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Dev-only crispness A/B: the OLD rendering method (raw base-canvas image in a
// square contain box — fractional scale, smoothed) vs the NEW pixel-perfect
// renderer. Same sprite, same frame, same box — the difference is visible.
// ---------------------------------------------------------------------------

function CrispnessAB() {
  const C = useThemeColors();
  const art = CHARACTER_ART.kodumi;
  if (!art) return null;
  const base = art.rotations.south as number;
  const dpr = PixelRatio.get();
  const hero = getPixelPerfectSize(art.size.w, art.size.h, 128);
  const card = getPixelPerfectSize(art.size.w, art.size.h, 76);
  return (
    <View style={[benchStyles.abCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Text style={[benchStyles.abTitle, { color: C.navy }]}>
        Crispness A/B — device density {dpr.toFixed(2)}x
      </Text>
      <View style={benchStyles.abRow}>
        <View style={benchStyles.abCell}>
          <View style={[benchStyles.abBox, { width: 128, height: 128, borderColor: C.outline }]}>
            {/* OLD: base-canvas source stretched by contentFit=contain into a
                square box — 128dp is NOT an integer multiple of the canvas. */}
            <Image source={base} style={{ width: 128, height: 128 }} contentFit="contain" cachePolicy="memory" transition={0} />
          </View>
          <Text style={[benchStyles.abLabel, { color: C.textMuted }]}>
            OLD · 128dp contain box
          </Text>
          <Text style={[benchStyles.abSub, { color: C.textFaint }]}>
            fractional scale, bilinear-smoothed
          </Text>
        </View>
        <View style={benchStyles.abCell}>
          <View style={[benchStyles.abBox, { width: 128, height: 128, borderColor: C.primary }]}>
            <PixelCharacter companionId="kodumi" size={128} animate={false} />
          </View>
          <Text style={[benchStyles.abLabel, { color: C.navy }]}>
            NEW · k={hero.k} → {Math.round(hero.widthDp)}×{Math.round(hero.heightDp)}dp (x{hero.set} set)
          </Text>
          <Text style={[benchStyles.abSub, { color: C.textFaint }]}>
            integer physical scale, exact set
          </Text>
        </View>
      </View>
      <View style={benchStyles.abRow}>
        <View style={benchStyles.abCell}>
          <View style={[benchStyles.abBoxCard, { width: 76, height: 76, borderColor: C.outline }]}>
            <Image source={base} style={{ width: 76, height: 76 }} contentFit="contain" cachePolicy="memory" transition={0} />
          </View>
          <Text style={[benchStyles.abLabel, { color: C.textMuted }]}>OLD · 76dp card box</Text>
        </View>
        <View style={benchStyles.abCell}>
          <View style={[benchStyles.abBoxCard, { width: 76, height: 76, borderColor: C.primary }]}>
            <PixelCharacter companionId="kodumi" size={76} animate={false} />
          </View>
          <Text style={[benchStyles.abLabel, { color: C.navy }]}>
            NEW · k={card.k} → {Math.round(card.widthDp)}×{Math.round(card.heightDp)}dp
          </Text>
        </View>
      </View>
      <Text style={[benchStyles.abNote, { color: C.textFaint }]}>
        The art itself is AI-generated with anti-aliased edges; crisp scaling
        removes the smoothing blur but cannot add pixels that were never drawn.
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function SpriteBenchScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [running, setRunning] = useState<ScenarioId | null>(null);
  const [live, setLive] = useState<string>('');
  const [results, setResults] = useState<RunResult[]>([]);
  const [copied, setCopied] = useState(false);

  // UI-thread frame metrics (reanimated shared values, readable from JS).
  const acc = useSharedValue<AccShape>({ ...EMPTY_ACC, buckets: [...EMPTY_ACC.buckets] });
  const runningShared = useSharedValue(false);

  // JS-thread lag sampler state.
  const jsStats = useRef({ count: 0, total: 0, max: 0, dropped: 0 });
  const startedAt = useRef(0);
  const coldStartMs = useRef<number | null>(null);
  const coldStartDone = useRef(false);

  useFrameCallback((info) => {
    'worklet';
    if (!runningShared.value) return;
    const dt = info.timeSincePreviousFrame;
    if (dt == null || dt <= 0) return;
    const a = acc.value;
    const buckets = [...a.buckets];
    let b = 0;
    while (b < BUCKET_EDGES.length - 1 && dt > BUCKET_EDGES[b]) b++;
    buckets[b] += 1;
    acc.value = {
      count: a.count + 1,
      total: a.total + dt,
      min: Math.min(a.min, dt),
      max: Math.max(a.max, dt),
      dropped: a.dropped + (dt > 25 ? 1 : 0),
      buckets,
    };
  }, true);

  /** Assembles the result for the scenario that just ran (called by the
   *  auto-stop timer and the Stop button). The frame gate is turned off by
   *  the run-lifecycle effect cleanup (shared values are written in effect
   *  scope, not here). */
  const finish = useCallback(
    (scenario: ScenarioId) => {
      const a = acc.value;
      const seconds = (Date.now() - startedAt.current) / 1000;
      const j = jsStats.current;
      // Bucketed p95 ceiling: smallest bucket edge containing >=95% of frames.
      let cumulative = 0;
      let p95Ceiling = BUCKET_EDGES[BUCKET_EDGES.length - 1];
      for (let b = 0; b < BUCKET_EDGES.length; b++) {
        cumulative += a.buckets[b] ?? 0;
        if (cumulative >= a.count * 0.95) {
          p95Ceiling = BUCKET_EDGES[b];
          break;
        }
      }
      const uiFps = seconds > 0 ? a.count / seconds : 0;
      const def = SCENARIOS.find((s) => s.id === scenario)!;
      let passed: boolean | null = null;
      let verdict = 'informational';
      if (def.targetFps !== null) {
        passed = uiFps >= def.targetFps;
        verdict = passed ? `PASS (>= ${def.targetFps} UI fps)` : `FAIL (< ${def.targetFps} UI fps)`;
      } else if (scenario === 'state-churn') {
        passed = a.dropped === 0;
        verdict = passed ? 'PASS (no dropped frames during churn)' : `FAIL (${a.dropped} dropped frames)`;
      } else if (scenario === 'cold-start') {
        passed = coldStartMs.current !== null && coldStartMs.current < 400;
        verdict =
          coldStartMs.current === null
            ? 'FAIL (no first-paint event)'
            : passed
              ? 'PASS (< 400ms)'
              : `FAIL (>= 400ms)`;
      }
      const result: RunResult = {
        scenario,
        label: def.label,
        seconds,
        uiFps,
        uiAvgMs: a.count > 0 ? a.total / a.count : 0,
        uiP95Ceiling: p95Ceiling,
        uiMaxMs: a.max,
        uiDropped: a.dropped,
        jsAvgLagMs: j.count > 0 ? j.total / j.count : 0,
        jsMaxLagMs: j.max,
        jsDropped: j.dropped,
        mounted: getMountedPixelCharacterCount(),
        animated: getAnimatedPixelCharacterCount(),
        heapMb: heapUsedMb(),
        coldStartMs: scenario === 'cold-start' ? coldStartMs.current : null,
        passed,
        verdict,
      };
      setResults((prev) => [result, ...prev].slice(0, 12));
      setRunning(null);
      setLive('');
    },
    [acc],
  );

  /** Start button handler: only flips run state; every metric reset happens
   *  in the run-lifecycle effect below (shared values / refs are written in
   *  effect scope). */
  const startScenario = useCallback((id: ScenarioId) => {
    setCopied(false);
    setRunning(id);
  }, []);

  // Run lifecycle: resets + timers. Shared-value writes live here (effect
  // scope) — the frame gate flips on when a run starts and off in cleanup.
  useEffect(() => {
    if (!running) return;
    startedAt.current = Date.now();
    coldStartDone.current = running !== 'cold-start';
    coldStartMs.current = null;
    jsStats.current = { count: 0, total: 0, max: 0, dropped: 0 };
    // Reanimated shared values are mutable by design; the React-compiler
    // lint cannot see the useFrameCallback worklet that consumes them.
    // eslint-disable-next-line react-hooks/immutability
    acc.value = { ...EMPTY_ACC, buckets: [...EMPTY_ACC.buckets] };
    // eslint-disable-next-line react-hooks/immutability
    runningShared.value = true;

    const jsExpected = { at: Date.now() + 16 };
    const jsTimer = setInterval(() => {
      const now = Date.now();
      const drift = now - jsExpected.at;
      jsExpected.at += 16;
      const j = jsStats.current;
      j.count += 1;
      j.total += drift;
      if (drift > j.max) j.max = drift;
      if (drift > 25) j.dropped += 1;
    }, 16);

    const liveTimer = setInterval(() => {
      const elapsed = (Date.now() - startedAt.current) / 1000;
      const a = acc.value;
      const fps = elapsed > 0.4 ? a.count / elapsed : 0;
      const avg = a.count > 0 ? a.total / a.count : 0;
      setLive(`${running} · ${elapsed.toFixed(1)}s · UI ${fps.toFixed(1)} fps · avg ${avg.toFixed(1)}ms · dropped ${a.dropped} · mounted ${getMountedPixelCharacterCount()} (animated ${getAnimatedPixelCharacterCount()})`);
    }, 500);

    const stopTimer = setTimeout(() => finish(running), RUN_MS);

    return () => {
      clearInterval(jsTimer);
      clearInterval(liveTimer);
      clearTimeout(stopTimer);
      runningShared.value = false;
    };
  }, [running, finish, acc, runningShared]);

  const handleFirstPaint = useCallback(() => {
    if (!coldStartDone.current && running === 'cold-start') {
      coldStartDone.current = true;
      coldStartMs.current = Date.now() - startedAt.current;
    }
  }, [running]);

  const buildReport = useCallback((): string => {
    const lines: string[] = [];
    lines.push('Kodumi Sprite Bench — report');
    lines.push(`date: ${new Date().toISOString()}`);
    lines.push(`decoded memory (est, all 6 PNG companions): ${(getTotalCharacterMemoryEstimate() / 1024 / 1024).toFixed(2)} MB`);
    lines.push(`engine heap: ${heapUsedMb() === null ? 'unavailable (Hermes does not expose performance.memory)' : `${heapUsedMb()!.toFixed(1)} MB`}`);
    lines.push('');
    for (const r of results) {
      lines.push(`## ${r.label}`);
      lines.push(`duration: ${r.seconds.toFixed(1)}s`);
      lines.push(`UI: ${r.uiFps.toFixed(1)} fps · avg ${r.uiAvgMs.toFixed(1)}ms · p95<=${r.uiP95Ceiling.toFixed(1)}ms · max ${r.uiMaxMs.toFixed(1)}ms · dropped(>25ms): ${r.uiDropped}`);
      lines.push(`JS lag (16ms tick): avg ${r.jsAvgLagMs.toFixed(1)}ms · max ${r.jsMaxLagMs.toFixed(1)}ms · dropped ${r.jsDropped}`);
      lines.push(`sprites: ${r.mounted} mounted / ${r.animated} animated (shared ticker subscribers)`);
      if (r.coldStartMs !== null) lines.push(`first paint: ${r.coldStartMs}ms`);
      lines.push(`verdict: ${r.verdict}`);
      lines.push('');
    }
    if (!results.length) lines.push('(no runs yet)');
    lines.push('device: <FILL IN> · Android version: <FILL IN> · mode: release/dev: <FILL IN>');
    return lines.join('\n');
  }, [results]);

  const copyReport = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(buildReport());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — ignore
    }
  }, [buildReport]);

  // Dev guard AFTER all hooks: production renders nothing.
  if (!__DEV__) return null;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={({ pressed }) => [styles.back, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}>
            <Ionicons name="arrow-back" size={18} color={C.navy} />
          </Pressable>
          <Text style={[styles.title, { color: C.navy }]}>Sprite Bench (dev only)</Text>
        </View>

        <Text style={[styles.note, { color: C.textMuted }]}>
          Performance proof for the 6 PNG companions. Run one scenario at a time (10s each), then copy the report.
          UI fps comes from the reanimated frame callback (true vsync); JS lag from a 16ms drift sampler.
        </Text>

        <View style={[styles.metaCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.metaText, { color: C.navy }]}>
            Decoded memory (est): {(getTotalCharacterMemoryEstimate() / 1024 / 1024).toFixed(2)} MB for all 6 companions
          </Text>
          <Text style={[styles.metaText, { color: C.navy }]}>
            Mounted now: {getMountedPixelCharacterCount()} · animated: {getAnimatedPixelCharacterCount()}
          </Text>
          <Text style={[styles.metaText, { color: C.navy }]}>JS heap: {heapUsedMb() === null ? 'unavailable (Hermes)' : `${heapUsedMb()!.toFixed(1)} MB`}</Text>
        </View>

        {running ? (
          <View style={[styles.liveCard, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]} pointerEvents="none">
            <Text style={[styles.liveText, { color: C.navy }]}>{live || `${running} · starting…`}</Text>
          </View>
        ) : null}

        <View style={styles.scenarioList}>
          {SCENARIOS.map((scenario) => {
            const isRunning = running === scenario.id;
            return (
              <View key={scenario.id} style={[styles.scenarioRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <View style={styles.scenarioInfo}>
                  <Text style={[styles.scenarioLabel, { color: C.navy }]}>{scenario.label}</Text>
                  <Text style={[styles.scenarioDetail, { color: C.textMuted }]}>{scenario.detail}</Text>
                  <Text style={[styles.scenarioTarget, { color: C.textFaint }]}>
                    target: {scenario.targetFps !== null ? `>= ${scenario.targetFps} UI fps` : scenario.id === 'cold-start' ? '< 400ms' : 'informational'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => (isRunning ? finish(scenario.id) : startScenario(scenario.id))}
                  disabled={running !== null && !isRunning}
                  accessibilityRole="button"
                  accessibilityLabel={`${isRunning ? 'Stop' : 'Start'} scenario ${scenario.label}`}
                  style={({ pressed }) => [
                    styles.runButton,
                    pressed && styles.pressed,
                    { backgroundColor: isRunning ? C.danger : C.primary, borderColor: C.outline, opacity: running !== null && !isRunning ? 0.4 : 1 },
                  ]}
                >
                  <Text style={[styles.runButtonText, { color: C.onFill }]}>{isRunning ? 'Stop' : 'Start'}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <Pressable
          onPress={copyReport}
          disabled={!results.length}
          accessibilityRole="button"
          accessibilityLabel="Copy bench report to clipboard"
          style={({ pressed }) => [styles.copyButton, pressed && styles.pressed, { backgroundColor: C.secondaryBlue, borderColor: C.outline, opacity: results.length ? 1 : 0.4 }]}
        >
          <Ionicons name="copy-outline" size={15} color={C.navy} />
          <Text style={[styles.copyText, { color: C.navy }]}>{copied ? 'Copied!' : 'Copy report'}</Text>
        </Pressable>

        {running === 'hero' || running === 'cold-start' ? <HeroScenario onFirstPaint={handleFirstPaint} /> : null}
        {running === 'grid-static' ? <View style={styles.scenarioStage}><GridStaticScenario /></View> : null}

        {/* Crispness A/B: OLD vs NEW rendering, always visible (dev only). */}
        <CrispnessAB />

        {running === 'grid-mixed' ? (
          <View style={styles.scenarioStage}>
            <AnimatedGrid repeat={1} />
          </View>
        ) : null}
        {running === 'stress-12' ? (
          <View style={styles.scenarioStage}>
            <AnimatedGrid repeat={2} />
          </View>
        ) : null}
        {running === 'stress-24' ? (
          <View style={styles.scenarioStage}>
            <AnimatedGrid repeat={4} />
          </View>
        ) : null}
        {running === 'state-churn' ? (
          <View style={styles.scenarioStage}>
            <StateChurnScenario />
          </View>
        ) : null}

        {results.length ? (
          <View style={styles.results}>
            <Text style={[styles.resultsTitle, { color: C.navy }]}>Results (newest first)</Text>
            {results.map((r, i) => (
              <View key={`${r.scenario}-${i}`} style={[styles.resultRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <Text style={[styles.resultHead, { color: C.navy }]}>
                  {r.label} — {r.verdict}
                </Text>
                <Text style={[styles.resultLine, { color: C.textMuted }]}>
                  UI {r.uiFps.toFixed(1)} fps · avg {r.uiAvgMs.toFixed(1)}ms · p95≤{r.uiP95Ceiling.toFixed(1)}ms · max {r.uiMaxMs.toFixed(1)}ms · dropped {r.uiDropped}
                </Text>
                <Text style={[styles.resultLine, { color: C.textMuted }]}>
                  JS lag avg {r.jsAvgLagMs.toFixed(1)}ms · max {r.jsMaxLagMs.toFixed(1)}ms · dropped {r.jsDropped} · sprites {r.mounted} ({r.animated} animated)
                  {r.coldStartMs !== null ? ` · first paint ${r.coldStartMs}ms` : ''}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={[styles.hintText, { color: C.textFaint }]}>
          Run on a physical mid-range Android device (release build preferred) for honest numbers. Emulator/web numbers are not
          representative. Scenarios render through the pixel-perfect pipeline (integer k, pre-scaled sets); stress scenarios cap
          k=2 to match the old grid sizing. Cold start reflects the asset cache warm-up from earlier runs — for a true cold
          measurement, restart the app and run scenario 7 first.
        </Text>
      </ScrollView>
    </View>
  );
}

const benchStyles = StyleSheet.create({
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    minHeight: 300,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  churnLabel: {
    fontFamily: FONT.bold,
    fontSize: 12,
    marginTop: 8,
  },
  abCard: {
    borderWidth: 2,
    borderRadius: 14,
    padding: SPACING.md,
    gap: 10,
  },
  abTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 13.5,
  },
  abRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 8,
  },
  abCell: {
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  abBox: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 8,
    borderStyle: 'dashed',
  },
  abBoxCard: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 8,
    borderStyle: 'dashed',
  },
  abLabel: {
    fontFamily: FONT.bold,
    fontSize: 11,
    textAlign: 'center',
  },
  abSub: {
    fontFamily: FONT.semibold,
    fontSize: 10,
    textAlign: 'center',
  },
  abNote: {
    fontFamily: FONT.semibold,
    fontSize: 10.5,
    lineHeight: 14,
  },
});

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      padding: SPACING.lg,
      paddingBottom: SPACING.xl,
      gap: SPACING.md,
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
    },
    note: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
    },
    metaCard: {
      borderWidth: 2,
      borderRadius: 14,
      padding: SPACING.md,
      gap: 4,
    },
    metaText: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    liveCard: {
      borderWidth: 2,
      borderRadius: 14,
      padding: SPACING.md,
    },
    liveText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    scenarioList: {
      gap: 8,
    },
    scenarioRow: {
      flexDirection: 'row',
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: 14,
      padding: SPACING.md,
      gap: SPACING.md,
    },
    scenarioInfo: {
      flex: 1,
      gap: 2,
    },
    scenarioLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    scenarioDetail: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
    },
    scenarioTarget: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    runButton: {
      borderWidth: 2,
      borderRadius: 12,
      paddingHorizontal: 18,
      paddingVertical: 10,
      minWidth: 74,
      alignItems: 'center',
    },
    runButtonText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    copyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: 14,
      paddingVertical: 12,
    },
    copyText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    scenarioStage: {
      borderWidth: 2,
      borderRadius: 14,
      borderColor: 'transparent',
      maxHeight: 420,
      overflow: 'hidden',
    },
    results: {
      gap: 8,
    },
    resultsTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    resultRow: {
      borderWidth: 2,
      borderRadius: 12,
      padding: SPACING.md,
      gap: 3,
    },
    resultHead: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    resultLine: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      lineHeight: 14,
    },
    hintText: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      lineHeight: 15,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
  });
