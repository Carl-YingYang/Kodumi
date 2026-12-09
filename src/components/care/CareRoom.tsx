/**
 * CareRoom: the Companion tab itself — a cozy pixel room where the EQUIPPED
 * companion lives. No hero card, no grid on the main screen.
 *
 * Layout (top to bottom):
 *  1. Slim top overlay: Inkbits pill, care-streak chip, Collection button
 *     (grid icon + "3/20"), profile button. One row, nothing nested.
 *  2. Name + stage badge, then the three compact need meters.
 *  3. The stage: the companion at the largest crisp integer scale (pixel-perfect
 *     helper), gentle idle float, crossfade on equip swap, thought bubbles.
 *  4. ActionDock: Feed / Play / Sleep / Daily (with "n/3" badge).
 *
 * Performance: the room is static except the sprite (shared ticker, paused
 * when the tab is blurred) and short particle bursts. Needs meters re-render
 * only on care-store commits (actions + coarse tick), never per frame.
 * Reduced motion: no float loop, no pulse.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ProfileButton } from '@/components/games/ProfileButton';
import { ProfileSheet } from '@/components/games/ProfileSheet';
import { ActionDock, type DockAction } from './ActionDock';
import { CollectionSheet } from './CollectionSheet';
import { FoodTray } from './FoodTray';
import { NeedMeters } from './NeedMeters';
import { RoomBackdrop } from './RoomBackdrop';
import { RoutineSheet } from './RoutineSheet';
import { ThoughtBubble, type BubbleIcon } from './ThoughtBubble';
import { CompanionArt } from '@/components/companions/CompanionArt';
import { FONT, RADIUS, type Palette } from '@/constants/theme';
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
import { computeMood } from '@/features/care/careEngine';
import { STAGE_LABELS } from '@/features/care/careConstants';
import type { CareNeeds, FeedId, MoodResult, NeedKey } from '@/features/care/careTypes';

const NEED_TO_BUBBLE: Record<NeedKey, BubbleIcon> = {
  hunger: 'hunger',
  happiness: 'ball',
  energy: 'energy',
};

/** Safe stand-in until the care store hydrates ("full-ish", never sad). */
const FALLBACK_NEEDS: CareNeeds = { hunger: 85, happiness: 85, energy: 85 };

interface BubbleState {
  icon: BubbleIcon;
  denied: boolean;
  seq: number;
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
  const [bubble, setBubble] = useState<BubbleState | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const equippedId = market.equipped ?? STARTER_COMPANION_ID;
  const companion = getCatalogCompanion(equippedId) ?? getCatalogCompanion(STARTER_COMPANION_ID)!;
  const companionCare = care.companions[companion.id];
  const sleeping = companionCare?.sleeping ?? false;
  const needs = useMemo(
    () => companionCare?.needs ?? FALLBACK_NEEDS,
    [companionCare?.needs],
  );
  const mood: MoodResult = useMemo(() => computeMood(needs, sleeping), [needs, sleeping]);
  const stage = companionCare?.stage ?? 'baby';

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
    };
  }, []);

  // Low-need reminder loop: while sad, show the lowest need's icon briefly
  // every ~15s (auto-hide; never any text, never guilt). The first show goes
  // through a timer so the effect never calls setState synchronously.
  useEffect(() => {
    if (mood.mood !== 'sad' || !mood.lowest) {
      return undefined;
    }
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
    // Swap happens in a timer (never synchronously in the effect body); the
    // fade-out leads, the swap lands, the fade-in follows. Reduced motion
    // swaps instantly (delay 0).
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

  // --- Stage size (pixel-perfect helper caps the scale internally) -----------
  const stageBox = useMemo(
    () => Math.max(140, Math.min(Math.round(windowWidth * 0.66), Math.round(windowHeight * 0.44))),
    [windowWidth, windowHeight],
  );

  // --- Dock actions ----------------------------------------------------------
  const onFeedFood = useCallback(
    (foodId: FeedId) => {
      if (feeding) return;
      setFeeding(true);
      const result = careActions.feed(foodId);
      if (result.effective) {
        playSfx('correct');
        setTrayOpen(false);
        // Eating feedback lands with the interactions phase; for now the
        // meters + mood update through the store commit.
      } else if (result.reason === 'not_hungry') {
        setTrayOpen(false);
        showBubble('hunger', true, 2600);
        playSfx('wrong');
      } else if (result.reason === 'insufficient_inkbits') {
        playSfx('wrong');
      }
      setFeeding(false);
    },
    [careActions, feeding, playSfx, showBubble],
  );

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
        case 'play': {
          if (sleeping) {
            showBubble('ball', true, 2000);
            return;
          }
          // Full play interactions land with the interactions phase; the store
          // action already gates effective sessions.
          const result = careActions.play();
          if (result.effective) {
            playSfx('correct');
            showBubble('ball', false, 2200);
          } else if (result.reason === 'too_happy') {
            showBubble('ball', true, 2400);
            playSfx('tap');
          } else if (result.reason === 'too_tired') {
            showBubble('energy', false, 2400);
          }
          return;
        }
        case 'sleep': {
          const result = careActions.toggleSleep();
          if (result.sleeping) {
            playSfx('tap');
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
    [careActions, playSfx, showBubble, sleeping],
  );

  const routineDone = care.routine.done;
  const dailyDone = [routineDone.feed, routineDone.play, routineDone.sleep].filter(Boolean).length;
  const collectedCount = Math.min(market.owned.length, COMPANION_CATALOG.length);

  const disabledActions: DockAction[] = sleeping ? ['feed', 'play'] : [];
  const disabledHint = sleeping ? 'Your companion is sleeping' : undefined;

  const displayName = profile?.display_name ?? 'Guest';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <RoomBackdrop />

      {/* 1 - Slim top overlay */}
      <View style={styles.topRow} pointerEvents="box-none">
        <View style={[styles.walletPill, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="water" size={13} color={C.inkbit} />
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
          <Text style={[styles.name, { color: C.navy }]} numberOfLines={1}>
            {companion.name}
          </Text>
          <View style={[styles.stageBadge, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Text style={[styles.stageText, { color: C.navy }]}>{STAGE_LABELS[stage]}</Text>
          </View>
        </Pressable>
      </View>
      <View style={styles.metersRow} pointerEvents="none">
        <NeedMeters needs={needs} />
      </View>

      {/* 3 - Stage */}
      <View style={styles.stageArea}>
        <View
          style={styles.stageWrap}
          accessibilityRole={sleeping ? 'button' : 'none'}
          accessibilityLabel={sleeping ? `${companion.name} is sleeping. Tap to gently wake.` : undefined}
          onStartShouldSetResponder={() => sleeping}
          onResponderRelease={() => {
            if (!sleeping) return;
            const result = careActions.toggleSleep();
            if (result.napCounted) playSfx('correct');
          }}
        >
          <Animated.View style={[styles.stageSprite, fadeStyle]}>
            {careReady ? (
              <CompanionArt
                companionId={companion.id}
                stage={stage}
                size={stageBox}
                animate={!reducedMotion}
                paused={!isFocused}
                floating={mood.mood === 'idle' || mood.mood === 'happy'}
                state={sleeping ? 'sleeping' : mood.mood === 'sad' ? 'sad' : mood.mood === 'happy' ? 'happy' : 'idle'}
              />
            ) : (
              <View
                style={[styles.skeleton, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
                accessibilityLabel="Loading your companion"
              />
            )}
          </Animated.View>
          {bubble ? (
            <ThoughtBubble key={bubble.seq} icon={bubble.icon} denied={bubble.denied} visible />
          ) : null}
        </View>
      </View>

      {/* 4 - Action dock */}
      <ActionDock
        onPress={onDockPress}
        disabledActions={disabledActions}
        disabledHint={disabledHint}
        dailyDone={dailyDone}
        dailyTotal={3}
        sleeping={sleeping}
      />

      {/* Sheets + overlays */}
      <FoodTray visible={trayOpen} balance={market.balance} onClose={() => setTrayOpen(false)} onFeed={onFeedFood} busy={feeding} />
      <RoutineSheet visible={routineOpen} onClose={() => setRoutineOpen(false)} />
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
      gap: 7,
      maxWidth: '90%',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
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
  });
