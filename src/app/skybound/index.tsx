import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BalloonSprite } from '@/components/skybound/BalloonSprite';
import { DuelSetupSheet } from '@/components/skybound/DuelSetupSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, NeoCard } from '@/components/ui/primitives';
import { BORDER_WIDTH, FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { localDateStr } from '@/utils/date';
import {
  loadDailyState,
  loadStats,
} from '@/features/skybound/persistence/skyboundStore';
import type { SkyboundDailyState, SkyboundStats } from '@/features/skybound/types';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';

/**
 * SKYBOUND intro: mode select (Daily Challenge / Practice / Local Duel),
 * honest personal stats, and how-to-play. The balloon is the visual hero.
 */

const CONTENT_MAX_WIDTH = 560;

export default function SkyboundIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { playSfx } = useAudio();

  const [daily, setDaily] = useState<SkyboundDailyState | null>(null);
  const [stats, setStats] = useState<SkyboundStats | null>(null);
  const [duelOpen, setDuelOpen] = useState(false);

  const loadStatus = useCallback(async () => {
    const [dailyState, statsState] = await Promise.all([loadDailyState(), loadStats()]);
    setDaily(dailyState);
    setStats(statsState);
  }, []);

  useEffect(() => {
    // One-time status load (also refreshed when returning via back nav).
    void loadStatus();
  }, [loadStatus]);

  const today = localDateStr();
  const dailyDone = daily?.date === today && daily?.completed;

  function start(mode: 'daily' | 'practice', names?: string[]) {
    playSfx('tap');
    router.push({
      pathname: '/skybound/play',
      params: { mode, players: names ? names.join('|') : 'You' },
    });
  }

  function startDuel(names: string[]) {
    setDuelOpen(false);
    playSfx('tap');
    router.push({
      pathname: '/skybound/play',
      params: { mode: 'duel', players: names.join('|') },
    });
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <NeoButton
          label="Back to Duels"
          icon="chevron-back"
          variant="secondary"
          size="sm"
          onPress={() => {
            playSfx('tap');
            router.back();
          }}
        />

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.heroArt}>
            <BalloonSprite size={132} flame={0.2} />
          </View>
          <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
            SKYBOUND
          </Text>
          <Text style={[styles.tagline, { color: C.textMuted }]}>
            Every answer takes you higher.
          </Text>
        </View>

        {/* Daily challenge */}
        <NeoCard bg={dailyDone ? C.mint : C.yellow}>
          <View style={styles.cardRow}>
            <Ionicons name={dailyDone ? 'checkmark-circle' : 'sunny'} size={20} color={C.navy} />
            <View style={styles.cardBody}>
              <Text style={[styles.cardTitle, { color: C.navy }]}>Daily Challenge</Text>
              <Text style={[styles.cardText, { color: C.navy }]}>
                {dailyDone
                  ? `Today's flight is done - ${daily?.result?.totalScore ?? 0} / 700. Come back tomorrow!`
                  : 'One official flight per day. Same seven prompts for everyone.'}
              </Text>
            </View>
            <Chip label={dailyDone ? 'Done' : 'Open'} bg={C.surface} />
          </View>
          <NeoButton
            label={dailyDone ? 'Fly again (practice)' : 'Start daily flight'}
            icon={dailyDone ? 'refresh' : 'flame'}
            fullWidth
            onPress={() => start(dailyDone ? 'practice' : 'daily')}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>

        {/* Practice */}
        <NeoCard bg={C.secondaryBlue}>
          <View style={styles.cardRow}>
            <Ionicons name="paper-plane" size={20} color={C.navy} />
            <View style={styles.cardBody}>
              <Text style={[styles.cardTitle, { color: C.navy }]}>Practice Flight</Text>
              <Text style={[styles.cardText, { color: C.navy }]}>
                Free flight, never touches your daily attempt.
              </Text>
            </View>
          </View>
          <NeoButton
            label="Practice now"
            icon="play"
            variant="secondary"
            fullWidth
            onPress={() => start('practice')}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>

        {/* Local duel */}
        <NeoCard bg={C.lavender}>
          <View style={styles.cardRow}>
            <Ionicons name="people" size={20} color={C.navy} />
            <View style={styles.cardBody}>
              <Text style={[styles.cardTitle, { color: C.navy }]}>Local Duel</Text>
              <Text style={[styles.cardText, { color: C.navy }]}>
                Pass one device, compare altitudes. 1 pilot is fine too.
              </Text>
            </View>
          </View>
          <NeoButton
            label="Set up duel"
            icon="people"
            variant="lavender"
            fullWidth
            onPress={() => {
              playSfx('tap');
              setDuelOpen(true);
            }}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>

        {/* Honest stats */}
        <View style={[styles.statsCard, { backgroundColor: C.surface }]}>
          <Text style={[styles.statsTitle, { color: C.navy }]}>Your flight log</Text>
          <View style={styles.statsRow}>
            <View style={[styles.statBox, { backgroundColor: C.background }]}>
              <Text style={[styles.statValue, { color: C.navy }]}>
                {(stats?.personalBestScore ?? 0).toLocaleString('en-US')}
              </Text>
              <Text style={[styles.statLabel, { color: C.textMuted }]}>Best score</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: C.background }]}>
              <Text style={[styles.statValue, { color: C.navy }]}>
                {(stats?.personalBestAltitude ?? 0).toLocaleString('en-US')} m
              </Text>
              <Text style={[styles.statLabel, { color: C.textMuted }]}>Best altitude</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: C.background }]}>
              <Text style={[styles.statValue, { color: C.navy }]}>{stats?.dailyStreak ?? 0}</Text>
              <Text style={[styles.statLabel, { color: C.textMuted }]}>Day streak</Text>
            </View>
          </View>
          <Text style={[styles.statsNote, { color: C.textFaint }]}>
            Ranks vs other players appear when shared leaderboards exist - no fake
            numbers here.
          </Text>
        </View>

        {/* How to play */}
        <View style={[styles.howCard, { backgroundColor: C.surface }]}>
          <Text style={[styles.statsTitle, { color: C.navy }]}>How it works</Text>
          {[
            'Seven prompts. Twenty-five seconds each.',
            'Uncommon, accurate answers earn more lift.',
            'Points = altitude: 1 point per 10 meters, max 7,000 m.',
            'A wrong answer never lowers the balloon - it just stalls.',
          ].map((line) => (
            <View key={line} style={styles.howRow}>
              <Ionicons name="chevron-forward" size={13} color={C.textMuted} />
              <Text style={[styles.howText, { color: C.textMuted }]}>{line}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <DuelSetupSheet visible={duelOpen} onClose={() => setDuelOpen(false)} onStart={startDuel} />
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
    hero: {
      alignItems: 'center',
      paddingTop: SPACING.sm,
    },
    heroArt: {
      backgroundColor: C.secondaryBlue,
      borderWidth: BORDER_WIDTH,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.lg,
      ...neoShadow(5, C.shadow),
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 30,
      letterSpacing: 4,
      marginTop: SPACING.lg,
    },
    tagline: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      marginTop: 2,
    },
    cardRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    cardBody: {
      flex: 1,
      minWidth: 0,
    },
    cardTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    cardText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      marginTop: 2,
    },
    statsCard: {
      borderWidth: BORDER_WIDTH,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      ...neoShadow(4, C.shadow),
    },
    statsTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    statsRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    statBox: {
      flex: 1,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.lg,
      paddingVertical: SPACING.sm,
      alignItems: 'center',
      minWidth: 0,
    },
    statValue: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    statLabel: {
      fontFamily: FONT.semibold,
      fontSize: 10,
      marginTop: 1,
    },
    statsNote: {
      fontFamily: FONT.regular,
      fontSize: 11,
      lineHeight: 16,
      marginTop: SPACING.md,
    },
    howCard: {
      borderWidth: BORDER_WIDTH,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.sm,
      ...neoShadow(4, C.shadow),
      marginBottom: SPACING.lg,
    },
    howRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    howText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      flex: 1,
    },
  });
