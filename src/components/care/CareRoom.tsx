/**
 * CareRoom: the Companion tab itself — a cozy pixel room where the EQUIPPED
 * companion lives. No hero card, no grid on the main screen.
 *
 * Layout (top to bottom):
 *  1. Slim top overlay: Inkbits pill (CurrencyIcon + balance), care-streak
 *     chip, Collection button (grid icon + "3/20"), profile button. One row,
 *     nothing nested; compact so the stage stays the hero.
 *  2. Name + stage badge (+"n/3" while playing), then the need meters
 *     (pixel-kit bars + numeric %, Part D3).
 *  3. The stage: the companion at the largest crisp integer scale (pixel-perfect
 *     helper), gentle idle float, crossfade on equip swap, thought bubbles,
 *     the interactive care stage (tap/hold/drag), the play toy with a 1/3
 *     catch-progress chip row (Part D6), the sleep dim.
 *  4. ActionDock: Feed / Play / Sleep / Daily (with "n/3" badge) + FoodTray;
 *     while asleep the Sleep status card floats above it with the live ETA
 *     and a Wake action (Part D4 — no local countdown, never auto-wakes).
 *
 * Interactions:
 *  - Stage: tap = poke, hold = pet (hearts + one capped care pet), drag =
 *    8-way look-around, low-energy idle yawns. Sleeping companion wakes on tap.
 *  - Feed: tap a food (fallback) OR drag it onto the companion — eating
 *    animation + crumbs, input locked ~1.5s; full = crossed bubble, no cost.
 *  - Play: a draggable toy ball; the companion looks at it; 3 catches complete
 *    one play session (the store gates the effective ones).
 *  - Sleep: lights-off dim + Zzz + SleepCard; wake via the dock button, the
 *    card's Wake action, or tapping.
 *
 * Performance: the room is static except the sprite (shared ticker, paused
 * when blurred) and short particle bursts; ball position lives on shared
 * values (UI thread); no per-frame React state in parents.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { ProfileButton } from '@/components/games/ProfileButton';
import { ProfileSheet } from '@/components/games/ProfileSheet';
import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { ActionDock, type DockAction } from './ActionDock';
import { CareStage, type CareStageHandle } from './CareStage';
import { CollectionSheet } from './CollectionSheet';
import { FoodTray, FOOD_SPRITE } from './FoodTray';
import { NeedMeters } from './NeedMeters';
import { RoomBackdrop } from './RoomBackdrop';
import { RoutineSheet } from './RoutineSheet';
import { SleepCard } from './SleepCard';
import { ThoughtBubble, type BubbleIcon } from './ThoughtBubble';
import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { Z, elevationFor } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { useCareStore } from '@/features/care/careStore';
import {
  COMPANION_CATALOG,
  getCatalogCompanion,
  STARTER_COMPANION_ID,
} from '@/features/companions/catalog';
import { directionFromTouch } from '@/components/characters/PixelCharacter';
import type { CharacterAnimState, CharacterDirection } from '@/features/companions/characterManifest';
import { computeMood } from '@/features/care/careEngine';
import { NEED_LOW_THRESHOLD, PLAY_SESSION_INTERACTIONS, STAGE_LABELS } from '@/features/care/careConstants';
import type { CareNeeds, FeedId, MoodResult, NeedKey } from '@/features/care/careTypes';

const NEED_TO_BUBBLE: Record<NeedKey, BubbleIcon> = {
  hunger: 'hunger',
  happiness: 'ball',
  energy: 'energy',
};

/** Safe stand-in until the care store hydrates ("full-ish", never sad). */
const FALLBACK_NEEDS: CareNeeds = { hunger: 85, happiness: 85, energy: 85 };

/** Release movement below this counts as a tap (food tap-to-feed fallback). */
const TAP_SLOP_PX = 10;

/** Catches needed to complete one play session — the ENGINE's constant
 *  (PLAY_SESSION_INTERACTIONS) so the UI can never drift from the rule. */
const PLAY_CATCHES = PLAY_SESSION_INTERACTIONS;

/** Eating bite duration (input locked, crumbs, then a happy pulse). */
const EAT_MS = 1500;

interface BubbleState {
  icon: BubbleIcon;
  denied: boolean;
  seq: number;
}

interface FoodGhost {
  foodId: FeedId;
  x: number;
  y: number;
}

export function CareRoom() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const isFocused = useIsFocused();
  const { profile } = useAuth();
  const { playSfx } = useAudio();
  const { data: market } = useMarketStore();
  const { ready: careReady, data: care, actions: careActions } = useCareStore();

  const [profileOpen, setProfileOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [routineOpen, setRoutineOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [feeding, setFeeding] = useState(false);
  const [eating, setEating] = useState(false);
  const [bubble, setBubble] = useState<BubbleState | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eatTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stageRef = useRef<CareStageHandle>(null);
  const stageAreaRef = useRef<React.ElementRef<typeof View> | null>(null);
  /** Stage area rect in window coords (food-drop + toy anchor resolution). */
  const stageRect = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  const measureStage = useCallback(() => {
    stageAreaRef.current?.measureInWindow((x, y, width, height) => {
      stageRect.current = { x, y, width, height };
    });
  }, []);

  const equippedId = market.equipped ?? STARTER_COMPANION_ID;
  const companion = getCatalogCompanion(equippedId) ?? getCatalogCompanion(STARTER_COMPANION_ID)!;
  const companionCare = care.companions[companion.id];
  const sleeping = companionCare?.sleeping ?? false;
  const needs = useMemo(() => companionCare?.needs ?? FALLBACK_NEEDS, [companionCare?.needs]);
  const mood: MoodResult = useMemo(() => computeMood(needs, sleeping), [needs, sleeping]);
  const stage = companionCare?.stage ?? 'baby';
  const energyLow = needs.energy <= NEED_LOW_THRESHOLD;

  // --- Coarse needs tick while the tab is focused ---------------------------
  useEffect(() => {
    if (!isFocused) return;
    careActions.tick();
    const timer = setInterval(() => careActions.tick(), 60_000);
    return () => clearInterval(timer);
  }, [isFocused, careActions]);

  // --- Thought bubbles -------------------------------------------------------
  const showBubble = useCallback((icon: BubbleIcon, denied: boolean, ms: number) => {
    if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
    setBubble({ icon, denied, seq: Date.now() });
    bubbleTimer.current = setTimeout(() => {
      bubbleTimer.current = null;
      setBubble(null);
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (bubbleTimer.current) clearTimeout(bubbleTimer.current);
      if (eatTimer.current) clearTimeout(eatTimer.current);
    };
  }, []);

  // Low-need reminder loop: while sad, show the lowest need's icon briefly
  // every ~15s (auto-hide; never any text, never guilt).
  useEffect(() => {
    if (mood.mood !== 'sad' || !mood.lowest) return undefined;
    const icon = NEED_TO_BUBBLE[mood.lowest];
    const first = setTimeout(() => showBubble(icon, false, 4000), 50);
    const interval = setInterval(() => showBubble(icon, false, 4000), 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [mood.mood, mood.lowest, showBubble]);

  // --- Crossfade on equip swap ----------------------------------------------
  const fade = useSharedValue(1);
  const [displayId, setDisplayId] = useState(equippedId);
  useEffect(() => {
    if (equippedId === displayId) return;
    if (!reducedMotion) {
      fade.value = withTiming(0, { duration: 150, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System });
    }
    const timer = setTimeout(() => {
      setDisplayId(equippedId);
      if (!reducedMotion) {
        fade.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
      }
    }, reducedMotion ? 0 : 160);
    return () => clearTimeout(timer);
  }, [equippedId, displayId, fade, reducedMotion]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  // --- Stage size -------------------------------------------------------------
  // The BOX is generous so the pixel-perfect helper can reach the opt-in
  // x8 baked set (upscaleTo={8} below): the companion renders ~33% larger
  // than the old k=6 ceiling while staying exactly on the pixel grid. The
  // stage area keeps the companion centered; meters/dock layout untouched.
  const stageBox = useMemo(
    () => Math.max(170, Math.min(Math.round(windowWidth * 0.88), Math.round(windowHeight * 0.52))),
    [windowWidth, windowHeight],
  );

  // --- Eating animation --------------------------------------------------------
  const startEating = useCallback(() => {
    setEating(true);
    setFeeding(true); // input lock for the whole bite
    if (eatTimer.current) clearTimeout(eatTimer.current);
    eatTimer.current = setTimeout(() => {
      setEating(false);
      setFeeding(false);
      stageRef.current?.cheer(); // happy + sparkles after the bite
    }, EAT_MS);
  }, []);

  const feedNow = useCallback(
    (foodId: FeedId) => {
      if (feeding || sleeping) return;
      const result = careActions.feed(foodId);
      if (result.effective) {
        playSfx('correct');
        setTrayOpen(false);
        startEating();
      } else if (result.reason === 'not_needed') {
        // A feed whose needs are all above their thresholds: crossed bubble,
        // nothing spent, nothing restored (the friendly "not needed" case).
        setTrayOpen(false);
        showBubble('hunger', true, 2600);
        playSfx('wrong');
      } else if (result.reason === 'insufficient_inkbits') {
        playSfx('wrong');
      } else if (result.reason === 'sleeping') {
        showBubble('hunger', true, 2000);
      }
    },
    [careActions, feeding, playSfx, showBubble, sleeping, startEating],
  );

  // --- Food drag (drag-to-mouth with tap fallback) ----------------------------
  const dragFood = useRef<FeedId | null>(null);
  const dragStart = useRef<{ x: number; y: number; at: number } | null>(null);
  const [ghost, setGhost] = useState<FoodGhost | null>(null);

  const onFoodDragStart = useCallback(
    (foodId: FeedId, e: GestureResponderEvent) => {
      if (feeding || sleeping) return;
      dragFood.current = foodId;
      dragStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
      measureStage();
      setGhost({ foodId, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
    },
    [feeding, measureStage, sleeping],
  );

  const onFoodDragMove = useCallback((e: GestureResponderEvent) => {
    if (!dragFood.current) return;
    const pageX = e.nativeEvent.pageX;
    const pageY = e.nativeEvent.pageY;
    setGhost((prev) => {
      if (prev && Math.abs(prev.x - pageX) < 4 && Math.abs(prev.y - pageY) < 4) return prev; // skip micro-moves
      return { foodId: dragFood.current as FeedId, x: pageX, y: pageY };
    });
  }, []);

  const onFoodDragEnd = useCallback(
    (foodId: FeedId, e: GestureResponderEvent) => {
      const started = dragStart.current;
      dragFood.current = null;
      dragStart.current = null;
      setGhost(null);
      if (feeding || sleeping) return;
      // Tap fallback: a clean short press without movement feeds directly.
      const isTap =
        Boolean(started) &&
        Math.abs(e.nativeEvent.pageX - (started?.x ?? 0)) < TAP_SLOP_PX &&
        Math.abs(e.nativeEvent.pageY - (started?.y ?? 0)) < TAP_SLOP_PX &&
        Date.now() - (started?.at ?? 0) < 600;
      const rect = stageRect.current;
      const droppedOnCompanion =
        Boolean(rect) &&
        e.nativeEvent.pageX >= (rect?.x ?? 0) - 24 &&
        e.nativeEvent.pageX <= (rect?.x ?? 0) + (rect?.width ?? 0) + 24 &&
        e.nativeEvent.pageY >= (rect?.y ?? 0) - 24 &&
        e.nativeEvent.pageY <= (rect?.y ?? 0) + (rect?.height ?? 0) + 24;
      if (isTap || droppedOnCompanion) {
        feedNow(foodId);
      }
    },
    [feeding, feedNow, sleeping],
  );

  // --- Play mode (toy ball) ----------------------------------------------------
  const [playMode, setPlayMode] = useState(false);
  const [catches, setCatches] = useState(0);
  const catchesRef = useRef(0);
  const [ballActive, setBallActive] = useState(false);
  const [lookDirection, setLookDirection] = useState<CharacterDirection | null>(null);
  const ballX = useSharedValue(0);
  const ballY = useSharedValue(0);
  const ballStart = useRef<{ x: number; y: number; at: number } | null>(null);
  const ballPrev = useRef<{ x: number; y: number; at: number } | null>(null);
  const catchingRef = useRef(false);

  const enterPlayMode = useCallback(() => {
    if (sleeping || feeding) return;
    measureStage();
    catchesRef.current = 0;
    setCatches(0);
    catchingRef.current = false;
    setPlayMode(true);
    // One beat so the measure callback has landed before placing the ball.
    setTimeout(() => {
      const rect = stageRect.current;
       
      ballX.value = rect ? rect.width * 0.74 : 120;
       
      ballY.value = rect ? rect.height * 0.62 : 160;
      setBallActive(true);
    }, 30);
  }, [ballX, ballY, feeding, measureStage, sleeping]);

  const exitPlayMode = useCallback(() => {
    setPlayMode(false);
    setBallActive(false);
    setLookDirection(null);
  }, []);

  const completePlaySession = useCallback(() => {
    const result = careActions.play();
    if (result.effective) {
      playSfx('correct');
      showBubble('ball', false, 2400);
    } else if (result.reason === 'too_happy') {
      showBubble('ball', true, 2400);
      playSfx('tap');
    } else if (result.reason === 'too_tired') {
      showBubble('energy', false, 2400);
    } else {
      showBubble('ball', false, 1800);
    }
    exitPlayMode();
  }, [careActions, exitPlayMode, playSfx, showBubble]);

  const onBallGrant = useCallback((e: GestureResponderEvent) => {
    ballStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
    ballPrev.current = ballStart.current;
  }, []);

  const onBallMove = useCallback(
    (e: GestureResponderEvent) => {
      const rect = stageRect.current;
      if (!rect) return;
      // Ball coords are relative to the stage area (the ball's parent).
      const px = Math.max(8, Math.min(rect.width - 52, e.nativeEvent.pageX - rect.x - 22));
      const py = Math.max(8, Math.min(rect.height - 52, e.nativeEvent.pageY - rect.y - 22));
      // Reanimated's documented API: shared values are written from event
      // handlers on the JS thread. The immutability lint rule can't see that
      // these are shared values, not frozen captures.
      // eslint-disable-next-line react-hooks/immutability
      ballX.value = px;
      // eslint-disable-next-line react-hooks/immutability
      ballY.value = py;
      // The companion looks toward the toy (8-way, dead zone).
      const dx = px - rect.width / 2;
      const dy = py - rect.height / 2;
      const dir = directionFromTouch(dx, dy, 24);
      if (dir) setLookDirection(dir);
      ballPrev.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
    },
    [ballX, ballY],
  );

  const onBallRelease = useCallback(
    (e: GestureResponderEvent) => {
      if (catchingRef.current) return;
      const rect = stageRect.current;
      const prev = ballPrev.current;
      // Flick: recent fast movement throws the ball to the companion.
      const dt = Math.max(16, Date.now() - (prev?.at ?? Date.now()));
      const vx = prev ? (e.nativeEvent.pageX - prev.x) / dt : 0;
      const vy = prev ? (e.nativeEvent.pageY - prev.y) / dt : 0;
      const flick = Math.hypot(vx, vy) > 0.9;
      const withinCatch =
        Boolean(rect) &&
        Math.hypot(
          e.nativeEvent.pageX - (rect?.x ?? 0) - (rect?.width ?? 0) / 2,
          e.nativeEvent.pageY - (rect?.y ?? 0) - (rect?.height ?? 0) / 2,
        ) <
          stageBox * 0.5;
      if (flick || withinCatch) {
        catchingRef.current = true;
        const targetX = rect ? rect.width / 2 - 22 : 0;
        const targetY = rect ? rect.height / 2 - 30 : 0;
        // eslint-disable-next-line react-hooks/immutability
        ballX.value = withTiming(targetX, { duration: flick ? 260 : 140, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
        // eslint-disable-next-line react-hooks/immutability
        ballY.value = withTiming(targetY, { duration: flick ? 260 : 140, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
        setTimeout(() => {
          stageRef.current?.petPulse(); // happy + hearts on the catch
          catchingRef.current = false;
          catchesRef.current += 1;
          setCatches(catchesRef.current);
          if (catchesRef.current >= PLAY_CATCHES) {
            catchesRef.current = 0;
            completePlaySession();
          } else {
            // Clear per-catch feedback: a light tap sound + the dots advance.
            playSfx('tap');
            // Reset the ball to its start corner for the next catch.
            const r = stageRect.current;
             
            ballX.value = r ? r.width * 0.74 : 120;
             
            ballY.value = r ? r.height * 0.62 : 160;
          }
          setLookDirection(null);
        }, flick ? 280 : 160);
      } else {
        setLookDirection(null);
      }
      ballStart.current = null;
      ballPrev.current = null;
    },
    [ballX, ballY, completePlaySession, playSfx, stageBox],
  );

  const ballStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: ballX.value }, { translateY: ballY.value }],
  }));

  // --- Sleep dim overlay (lights off) -----------------------------------------
  const dim = useSharedValue(sleeping ? 1 : 0);
  useEffect(() => {
    dim.value = withTiming(sleeping ? 1 : 0, { duration: 320, reduceMotion: ReduceMotion.System });
  }, [sleeping, dim]);
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.value * 0.45 }));

  // --- Evolution celebration: white flash + sparkles (reduced motion: instant)
  const flash = useSharedValue(0);
  const onEvolved = useCallback(() => {
    stageRef.current?.cheer(); // happy + sparkle burst in the room
    if (reducedMotion) return;
    // eslint-disable-next-line react-hooks/immutability -- shared value write (reanimated API)
    flash.value = withSequence(
      withTiming(0.9, { duration: 90, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
      withTiming(0, { duration: 480, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System }),
    );
  }, [flash, reducedMotion]);
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));

  // --- Dock actions ----------------------------------------------------------
  const onDockPress = useCallback(
    (action: DockAction) => {
      switch (action) {
        case 'feed':
          if (sleeping) {
            showBubble('hunger', true, 2000);
            return;
          }
          setTrayOpen((prev) => !prev);
          return;
        case 'play':
          if (playMode) {
            exitPlayMode();
            return;
          }
          if (sleeping) {
            showBubble('ball', true, 2000);
            return;
          }
          enterPlayMode();
          return;
        case 'sleep': {
          const result = careActions.toggleSleep();
          if (result.sleeping) {
            playSfx('tap');
            setTrayOpen(false);
          } else if (result.napCounted) {
            playSfx('correct');
          }
          return;
        }
        case 'daily':
          setTrayOpen(false);
          setRoutineOpen(true);
          return;
      }
    },
    [careActions, enterPlayMode, exitPlayMode, playMode, playSfx, showBubble, sleeping],
  );

  const onWakeRequest = useCallback(() => {
    const result = careActions.toggleSleep();
    if (result.napCounted) playSfx('correct');
  }, [careActions, playSfx]);

  const routineDone = care.routine.done;
  const dailyDone = [routineDone.feed, routineDone.play, routineDone.sleep].filter(Boolean).length;
  const collectedCount = Math.min(market.owned.length, COMPANION_CATALOG.length);

  const disabledActions: DockAction[] = sleeping || feeding ? ['feed', 'play'] : [];
  const disabledHint = sleeping ? 'Your companion is sleeping' : feeding ? 'Your companion is eating' : undefined;

  const displayName = profile?.display_name ?? 'Guest';

  // The resting sprite state is IDLE — mood never replaces it (no permanent
  // happy/sad loop; low needs speak through NeedMeters + thought bubbles).
  const baseStageState: CharacterAnimState = eating ? 'eating' : sleeping ? 'sleeping' : 'idle';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <RoomBackdrop />

      {/* 1 - Slim top overlay: wallet / streak / collection / profile */}
      <View style={styles.topRow} pointerEvents="box-none">
        <View style={[styles.walletPill, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
          <CurrencyIcon size={16} />
          <Text style={[styles.walletText, { color: C.navy }]} numberOfLines={1}>
            {market.balance.toLocaleString('en-US')}
          </Text>
        </View>
        <View
          style={[styles.streakChip, { backgroundColor: C.surface, borderColor: C.outline }]}
          accessibilityLabel={`Care streak ${care.careStreak.current} days, best ${care.careStreak.best}`}
        >
          <Ionicons name="flame" size={14} color={C.gold} />
          <Text style={[styles.streakText, { color: C.navy }]}>{care.careStreak.current}</Text>
        </View>
        <Pressable
          onPress={() => setCollectionOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Open collection, ${collectedCount} of ${COMPANION_CATALOG.length} collected`}
          hitSlop={6}
          style={({ pressed }) => [styles.collectionButton, pressed && styles.pressed, { backgroundColor: C.surface, borderColor: C.outline }]}
        >
          <Ionicons name="grid" size={14} color={C.navy} />
          <Text style={[styles.collectionText, { color: C.navy }]}>
            {collectedCount}/{COMPANION_CATALOG.length}
          </Text>
        </Pressable>
        <ProfileButton displayName={displayName} onPress={() => setProfileOpen(true)} />
      </View>

      {/* 2 - Name + stage badge, then meters */}
      <View style={styles.identityRow} pointerEvents="box-none">
        <Pressable
          onLongPress={() => {
            if (__DEV__) router.push('/care-debug');
          }}
          accessibilityLabel={`${companion.name}, ${STAGE_LABELS[stage]} stage${sleeping ? ', sleeping' : `, hunger ${Math.round(needs.hunger)}, happiness ${Math.round(needs.happiness)}, energy ${Math.round(needs.energy)}`}`}
          accessibilityRole="text"
          style={styles.nameRow}
        >
          <View style={[styles.namePill, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Text style={[styles.name, { color: C.navy }]} numberOfLines={1}>
              {companion.name}
            </Text>
            <View style={[styles.stageBadge, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Text style={[styles.stageText, { color: C.navy }]}>{STAGE_LABELS[stage]}</Text>
            </View>
            {playMode ? (
              <View style={[styles.stageBadge, { backgroundColor: C.yellow, borderColor: C.outline }]}>
                <Text style={[styles.stageText, { color: C.navy }]}>
                  {Math.min(catches, PLAY_CATCHES)}/{PLAY_CATCHES}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>
      <View style={styles.metersRow} pointerEvents="none">
        <NeedMeters needs={needs} />
      </View>

      {/* 3 - Stage */}
      <View ref={stageAreaRef} style={styles.stageArea} onLayout={measureStage} pointerEvents="box-none">
        <View style={styles.stageWrap} pointerEvents="box-none">
          <Animated.View style={[styles.stageSprite, fadeStyle]}>
            {careReady ? (
              <CareStage
                key={companion.id}
                ref={stageRef}
                companionId={companion.id}
                stage={stage}
                box={stageBox}
                upscaleTo={8}
                baseState={baseStageState}
                sleeping={sleeping}
                energyLow={energyLow}
                paused={!isFocused}
                inputLocked={feeding || playMode}
                lookDirection={playMode ? lookDirection : null}
                onPetEffective={() => careActions.pet()}
                onWakeRequest={onWakeRequest}
                a11yLabel={`Play with ${companion.name}. Currently ${sleeping ? 'sleeping' : mood.mood === 'sad' ? 'sad' : 'content'}.`}
              />
            ) : (
              <View
                style={[styles.skeleton, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
                accessibilityLabel="Loading your companion"
              />
            )}
          </Animated.View>
          {bubble ? <ThoughtBubble key={bubble.seq} icon={bubble.icon} denied={bubble.denied} visible /> : null}
        </View>

        {/* Play catch progress (Part D6): 1/3 -> 2/3 -> 3/3 dots + count. */}
        {playMode ? (
          <View pointerEvents="none" style={[styles.playProgress, { backgroundColor: C.surface, borderColor: C.outline }]}>
            {Array.from({ length: PLAY_CATCHES }).map((_, i) => {
              const done = i < Math.min(catches, PLAY_CATCHES);
              return (
                <View
                  key={i}
                  style={[styles.catchDot, done && styles.catchDotDone, { borderColor: C.outline, backgroundColor: done ? C.primary : C.lockedBg }]}
                />
              );
            })}
            <Text style={[styles.playProgressText, { color: C.navy }]}>
              {Math.min(catches, PLAY_CATCHES)}/{PLAY_CATCHES}
            </Text>
          </View>
        ) : null}

        {/* Toy ball (play mode) */}
        {playMode && ballActive ? (
          <Animated.View
            style={[styles.ball, ballStyle, { backgroundColor: C.primary, borderColor: C.navy }]}
            onStartShouldSetResponder={() => true}
            onResponderGrant={onBallGrant}
            onResponderMove={onBallMove}
            onResponderRelease={onBallRelease}
            onResponderTerminate={onBallRelease}
            accessibilityRole="button"
            accessibilityLabel={`Play ball. Drag or flick it toward ${companion.name}. ${Math.min(catches, PLAY_CATCHES)} of ${PLAY_CATCHES} catches.`}
          >
            <View style={styles.ballBand} />
          </Animated.View>
        ) : null}
      </View>

      {/* Sleep dim (lights off) */}
      <Animated.View pointerEvents="none" style={[styles.dim, dimStyle, { backgroundColor: C.silhouette }]} />

      {/* Evolution flash */}
      <Animated.View pointerEvents="none" style={[styles.dim, flashStyle, { backgroundColor: C.surface }]} />

      {/* Food drag ghost */}
      {ghost ? (
        <View
          pointerEvents="none"
          style={[styles.ghost, { left: ghost.x - 21, top: ghost.y - 21, backgroundColor: C.surface, borderColor: C.outline }]}
        >
          <Image source={FOOD_SPRITE[ghost.foodId]} style={styles.ghostSprite} contentFit="fill" />
        </View>
      ) : null}

      {/* 4 - Action dock */}
      <ActionDock
        onPress={onDockPress}
        disabledActions={disabledActions}
        disabledHint={disabledHint}
        dailyDone={dailyDone}
        dailyTotal={3}
        sleeping={sleeping}
      />

      {/* Sleep status card (Part D4): live ETA + wake, derived from care
          state on every render — no local countdown, never auto-wakes. */}
      {sleeping ? <SleepCard energy={needs.energy} onWake={onWakeRequest} /> : null}

      {/* Sheets + overlays */}
      <FoodTray
        visible={trayOpen}
        balance={market.balance}
        needs={needs}
        onClose={() => setTrayOpen(false)}
        onFeed={feedNow}
        busy={feeding}
        onFoodDragStart={onFoodDragStart}
        onFoodDragMove={onFoodDragMove}
        onFoodDragEnd={onFoodDragEnd}
      />
      <RoutineSheet visible={routineOpen} onClose={() => setRoutineOpen(false)} onEvolved={onEvolved} />
      <CollectionSheet visible={collectionOpen} onClose={() => setCollectionOpen(false)} />
      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      overflow: 'hidden',
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 6,
      minHeight: 48,
    },
    walletPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      minHeight: 34,
    },
    walletText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    streakChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      minHeight: 34,
    },
    streakText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    collectionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      minHeight: 34,
      marginLeft: 'auto',
      marginRight: 4,
    },
    collectionText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    identityRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 4,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      maxWidth: '90%',
    },
    // Surface pill: the name + stage badge sit on a themed opaque surface so
    // they stay readable on BOTH the day and the night room art.
    namePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingLeft: 12,
      paddingRight: 6,
      paddingVertical: 4,
      maxWidth: '100%',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      flexShrink: 1,
      minWidth: 0,
    },
    stageBadge: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    stageText: {
      fontFamily: FONT.bold,
      fontSize: 9.5,
    },
    metersRow: {
      alignItems: 'center',
      marginTop: 5,
    },
    stageArea: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stageWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    stageSprite: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    skeleton: {
      width: 180,
      height: 180,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
    },
    ball: {
      position: 'absolute',
      left: 0,
      top: 0,
      width: 44,
      height: 44,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: Z.FLOATING + 1,
    },
    ballBand: {
      width: 30,
      height: 5,
      borderRadius: 999,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.outline,
    },
    dim: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: Z.OVERLAY,
    },
    ghost: {
      position: 'absolute',
      width: 42,
      height: 42,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      // Above the food tray (Z.OVERLAY) so the dragged food stays visible
      // while it leaves the tray; still below the RN Modal sheets (Z.CONFIRM).
      zIndex: Z.OVERLAY + 2,
      elevation: elevationFor('OVERLAY') + 1,
    },
    ghostSprite: {
      width: 26,
      height: 26,
    },
    playProgress: {
      position: 'absolute',
      top: 2,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 4,
      zIndex: Z.FLOATING,
    },
    catchDot: {
      width: 10,
      height: 10,
      borderRadius: 999,
      borderWidth: 2,
    },
    catchDotDone: {
      borderColor: C.navy,
    },
    playProgressText: {
      fontFamily: FONT.extrabold,
      fontSize: 11,
      marginLeft: 1,
    },
  });
