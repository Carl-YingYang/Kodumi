import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeInDown,
  ReduceMotion,
  ZoomIn,
} from 'react-native-reanimated';

import { DuelLeaderboard } from '@/components/skybound/DuelLeaderboard';
import { SkyboundResults } from '@/components/skybound/SkyboundResults';
import { SkyboundShareCard } from '@/components/skybound/SkyboundShareCard';
import { PixelSprite } from '@/components/companions/PixelSprite';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { LANDMARK_SPRITES } from '@/features/skybound/data/art';
import { consumeLastMatch } from '@/features/skybound/sessionStore';
import type { SkyboundMatchResult } from '@/features/skybound/types';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';

/**
 * SKYBOUND results: honest totals, the seven-round breakdown, the local duel
 * leaderboard (2+ players only), the galaxy secret reward sequence, and the
 * share card with a copy fallback.
 */

const CONTENT_MAX_WIDTH = 560;
const GALAXY_MESSAGE =
  'You made it beyond the clouds, beyond the moon, and into the stars. The sky was never the limit.';

export default function SkyboundResultsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { playSfx } = useAudio();
  const [match, setMatch] = useState<SkyboundMatchResult | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Consume the handoff exactly once; an empty state renders when entered
    // directly (no completed match).
    setMatch(consumeLastMatch());
    setLoaded(true);
  }, []);

  const main = match?.players[0] ?? null;
  const reachedGalaxy = (match?.players ?? []).some((player) => player.totalScore >= 630);
  const galaxySprite = LANDMARK_SPRITES.goldenstar;
  const galaxyPalette = LANDMARK_SPRITES.galaxy.palette;

  useEffect(() => {
    if (loaded && match && reachedGalaxy) playSfx('celebrate');
  }, [loaded, match, reachedGalaxy, playSfx]);

  const goIntro = useCallback(() => {
    playSfx('tap');
    router.replace('/skybound');
  }, [playSfx, router]);

  const flyAgain = useCallback(() => {
    playSfx('tap');
    router.replace({ pathname: '/skybound/play', params: { mode: 'practice', players: 'You' } });
  }, [playSfx, router]);

  const isDuel = match?.mode === 'duel';
  const isPractice = match?.mode === 'practice';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <NeoButton
          label="SKYBOUND home"
          icon="chevron-back"
          variant="secondary"
          size="sm"
          onPress={goIntro}
        />

        {loaded && !match ? (
          <View style={[styles.emptyCard, { backgroundColor: C.surface }]}>
            <Ionicons name="cloud-outline" size={30} color={C.textMuted} />
            <Text style={[styles.emptyTitle, { color: C.navy }]}>No flight to show</Text>
            <Text style={[styles.emptyBody, { color: C.textMuted }]}>
              Start a flight from the SKYBOUND home and your results will land here.
            </Text>
            <NeoButton label="Go to SKYBOUND" icon="airplane" onPress={goIntro} style={{ marginTop: SPACING.lg }} />
          </View>
        ) : null}

        {match && main ? (
          <Animated.View entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)}>
            {/* Galaxy secret reward - only from a genuine 630+ score */}
            {reachedGalaxy ? (
              <Animated.View entering={ZoomIn.duration(420).reduceMotion(ReduceMotion.System)} style={[styles.galaxyCard, { backgroundColor: C.gold }]}>
                {galaxySprite ? (
                  <PixelSprite rows={galaxySprite.rows} palette={galaxyPalette} size={110} />
                ) : null}
                <Text style={[styles.galaxyTitle, { color: C.navy }]}>GALAXY REACHER</Text>
                <Text style={[styles.galaxyBody, { color: C.navy }]}>{GALAXY_MESSAGE}</Text>
              </Animated.View>
            ) : null}

            {/* Practice honesty banner */}
            {isPractice ? (
              <View style={[styles.practiceBanner, { backgroundColor: C.lockedBg }]}>
                <Ionicons name="information-circle" size={15} color={C.textMuted} />
                <Text style={[styles.practiceText, { color: C.textMuted }]}>
                  Practice flight - this result never replaces an official daily attempt.
                </Text>
              </View>
            ) : null}

            {/* Primary player breakdown */}
            <SkyboundResults result={main} mode={match.mode} />

            {/* Duel leaderboard (hidden for solo - no fake opponents) */}
            <DuelLeaderboard players={match.players} />

            {/* Share card */}
            <SkyboundShareCard result={main} />

            {/* Actions */}
            <View style={styles.actions}>
              <NeoButton label="Fly again (practice)" icon="refresh" fullWidth onPress={flyAgain} />
              <NeoButton
                label="Back to SKYBOUND"
                icon="home"
                variant="secondary"
                fullWidth
                onPress={goIntro}
                style={{ marginTop: SPACING.md }}
              />
            </View>
          </Animated.View>
        ) : null}
      </ScrollView>
      <StatusBarScrim insetTop={insets.top} />
    </View>
  );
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
      maxWidth: CONTENT_MAX_WIDTH,
      width: '100%',
      alignSelf: 'center',
    },
    emptyCard: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.xl,
      alignItems: 'center',
      ...neoShadow(4, C.shadow),
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      marginTop: SPACING.sm,
    },
    emptyBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      textAlign: 'center',
      marginTop: SPACING.xs,
    },
    galaxyCard: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.xl,
      alignItems: 'center',
      ...neoShadow(6, C.shadow),
    },
    galaxyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      letterSpacing: 2,
      marginTop: SPACING.md,
    },
    galaxyBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 19,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    practiceBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.lg,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    practiceText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      flex: 1,
    },
    actions: {
      marginBottom: SPACING.lg,
    },
  });
