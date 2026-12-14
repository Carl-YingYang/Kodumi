import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Easing,
  ReduceMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AltitudeHUD } from '@/components/skybound/AltitudeHUD';
import { BalloonSprite } from '@/components/skybound/BalloonSprite';
import { LandmarkCallout } from '@/components/skybound/LandmarkCallout';
import { QuestionPanel } from '@/components/skybound/QuestionPanel';
import { RarityReveal } from '@/components/skybound/RarityReveal';
import { animateAscent, SkyScene } from '@/components/skybound/SkyScene';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { hapticError, hapticSuccess, hapticTap } from '@/features/feedback/haptics';
import { useSkyboundGame } from '@/features/skybound/hooks/useSkyboundGame';
import { SKYBOUND_RULES } from '@/features/skybound/constants';
import { RARITY_TIERS } from '@/features/skybound/data/rarityTiers';
import { setLastMatch } from '@/features/skybound/sessionStore';
import type { RarityTier } from '@/features/skybound/types';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';

/**
 * The SKYBOUND flight screen: question -> reveal (the balloon ascends
 * through the world) -> next round -> duel handoff / results. The scene and
 * camera live here; all rules live in the game hook.
 */

const SFX_BY_TIER: Record<RarityTier, 'correct' | 'xp' | 'achievement' | 'celebrate'> = {
  feather: 'correct',
  kite: 'correct',
  gust: 'xp',
  jetstream: 'achievement',
  starbound: 'celebrate',
};

const ASCENT_BASE_MS = 1100;
const ASCENT_MAX_MS = 2300;

export default function SkyboundPlayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C, insets.bottom), [C, insets.bottom]);
  const { playSfx } = useAudio();
  const params = useLocalSearchParams<{ mode?: string; players?: string }>();

  const mode =
    params.mode === 'daily' || params.mode === 'duel' || params.mode === 'practice'
      ? params.mode
      : 'practice';
  const players = useMemo<string[]>(() => {
    const raw = typeof params.players === 'string' ? params.players.split('|') : [];
    const cleaned = raw.map((name) => name.trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : ['You'];
  }, [params.players]);

  const game = useSkyboundGame({ mode, playerNames: players });
  const altitudeValue = useSharedValue(0);
  const flameValue = useSharedValue(0.2);
  const [quitVisible, setQuitVisible] = useState(false);
  const navigatedRef = useRef(false);
  const initialAltitudeSet = useRef(false);

  // Resumed daily attempt: start the camera at the restored altitude instead
  // of replaying the whole climb from the ground.
  useEffect(() => {
    if (game.ready && !initialAltitudeSet.current) {
      initialAltitudeSet.current = true;
      altitudeValue.value = game.altitude;
    }
  }, [game.ready, game.altitude, altitudeValue]);

  // Local duel: each new participant starts their climb from the ground.
  useEffect(() => {
    altitudeValue.value = 0;
  }, [game.duel?.activeIndex, altitudeValue]);

  // Fire the ascent animation when a reveal arrives.
  useEffect(() => {
    if (game.phase !== 'reveal' || !game.reveal) return;
    const tier = game.reveal.outcome.tier;
    if (tier) {
      playSfx(SFX_BY_TIER[tier]);
      hapticSuccess();
    } else {
      playSfx('wrong');
      hapticError();
    }
    const intensity = tier ? RARITY_TIERS[tier].intensity : 0.15;
    const duration = Math.round(ASCENT_BASE_MS + (ASCENT_MAX_MS - ASCENT_BASE_MS) * intensity);
    flameValue.value = withTiming(tier ? Math.max(0.4, intensity) : 0.1, {
      duration: 250,
      easing: Easing.out(Easing.quad),
      reduceMotion: ReduceMotion.System,
    });
    animateAscent(altitudeValue, game.totalScore * SKYBOUND_RULES.metersPerPoint, duration);
  }, [game.phase, game.reveal, game.totalScore, altitudeValue, flameValue, playSfx]);

  // Match finished -> hand the result to the results screen exactly once.
  useEffect(() => {
    if (game.phase !== 'results' || !game.matchResult) return;
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    setLastMatch(game.matchResult);
    router.replace({ pathname: '/skybound/results' });
  }, [game.phase, game.matchResult]);

  const isLastRound = game.roundNumber >= SKYBOUND_RULES.promptsPerMatch;

  const submitCurrent = useCallback(() => {
    hapticTap();
    game.submit();
  }, [game]);

  // Duel handoff: an interstitial card between participants.
  if (game.phase === 'handoff') {
    const nextName = game.duel?.players[game.duel.activeIndex] ?? 'Player';
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.centerWrap}>
          <NeoCard bg={C.lavender}>
            <Text style={[styles.handoffTitle, { color: C.navy }]}>Pass the device</Text>
            <Text style={[styles.handoffBody, { color: C.navy }]}>
              {nextName}, it&apos;s your flight. Same seven prompts - do your best!
            </Text>
            <NeoButton
              label={`I'm ${nextName} - start flying`}
              icon="airplane"
              fullWidth
              onPress={() => {
                playSfx('tap');
                game.beginNextPlayer();
              }}
            />
          </NeoCard>
        </View>
        <StatusBarScrim insetTop={insets.top} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Vertical world */}
      <SkyScene altitudeValue={altitudeValue} altitude={game.altitude} />

      {/* Balloon holds near center */}
      <View style={styles.balloonLayer} pointerEvents="none">
        <BalloonSprite
          size={148}
          flame={
            game.phase === 'reveal' && game.reveal?.outcome.tier
              ? RARITY_TIERS[game.reveal.outcome.tier].intensity
              : 0.25
          }
          shake={game.reveal?.outcome.tier === 'jetstream' || game.reveal?.outcome.tier === 'starbound'}
        />
      </View>

      {/* HUD */}
      <AltitudeHUD
        roundNumber={game.roundNumber}
        totalRounds={game.totalRounds}
        totalScore={game.totalScore}
        altitude={game.altitude}
        sectionName={game.sectionName}
        playerName={mode === 'duel' ? game.activePlayerName : undefined}
      />

      {/* Quit (small, out of the way) */}
      <View style={styles.quitRow} pointerEvents="box-none">
        <NeoButton
          label="Leave"
          icon="exit"
          variant="secondary"
          size="sm"
          onPress={() => setQuitVisible(true)}
        />
      </View>

      {/* Landmark callout */}
      <LandmarkCallout message={game.callout} onDismiss={game.dismissCallout} />

      {/* Question phase */}
      {game.phase === 'question' && game.question ? (
        <View style={styles.panelLayer}>
          <QuestionPanel
            question={game.question}
            remaining={game.remaining}
            totalSeconds={SKYBOUND_RULES.secondsPerPrompt}
            locked={false}
            onSubmit={submitCurrent}
            onChangeText={game.setText}
          />
        </View>
      ) : null}

      {/* Reveal phase */}
      {game.phase === 'reveal' && game.reveal ? (
        <RarityReveal
          reveal={game.reveal}
          onContinue={() => {
            playSfx('tap');
            game.advance();
          }}
          isLastRound={isLastRound}
        />
      ) : null}

      <ConfirmDialog
        visible={quitVisible}
        title="Leave the flight?"
        message={
          mode === 'daily'
            ? "Your daily attempt keeps the rounds you've already answered - leaving won't grant a fresh attempt today."
            : 'This flight ends early. Practice flights can be restarted any time.'
        }
        confirmLabel="Keep flying"
        cancelLabel="Leave"
        onConfirm={() => setQuitVisible(false)}
        onCancel={() => {
          setQuitVisible(false);
          router.back();
        }}
      />
      <StatusBarScrim insetTop={insets.top} />
    </View>
  );
}

const makeStyles = (C: Palette, bottomInset: number) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    balloonLayer: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingTop: '38%',
    },
    quitRow: {
      position: 'absolute',
      right: SPACING.md,
      top: 88,
    },
    panelLayer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: SPACING.md,
      paddingBottom: bottomInset + SPACING.md,
    },
    centerWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    handoffTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      textAlign: 'center',
    },
    handoffBody: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 19,
      textAlign: 'center',
      marginTop: SPACING.sm,
      marginBottom: SPACING.lg,
    },
  });
