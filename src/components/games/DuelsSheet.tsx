import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';

const SHEET_NATIVE_ID = 'duels-sheet';

const HOW_IT_WORKS = [
  'Pick a game and fly solo or duel friends.',
  'Every answer lifts your balloon - aim for rare ones.',
  'Highest altitude wins the local duel.',
];

/**
 * Duels game selection: SKYBOUND is playable now (solo or local pass-and-play
 * duel), while classic live-battle duels remain clearly labeled as coming
 * soon. The preview mock below is preserved from the original placeholder.
 */
export function DuelsSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const router = useRouter();
  const { playSfx } = useAudio();

  function openSkybound() {
    playSfx('tap');
    onClose();
    router.push('/skybound');
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Duels game selection"
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.coral, borderColor: C.outline }]}>
          <Ionicons name="flash" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Duels
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>
            Competitive games - fly alone or with friends
          </Text>
        </View>
      </View>

      {/* SKYBOUND - playable now */}
      <View style={[styles.gameCard, { backgroundColor: C.yellow, borderColor: C.outline }, neoShadow(4, C.shadow)]}>
        <View style={styles.gameRow}>
          <View style={[styles.gameIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="balloon" size={22} color={C.navy} />
          </View>
          <View style={styles.gameBody}>
            <Text style={[styles.gameName, { color: C.navy }]}>SKYBOUND</Text>
            <Text style={[styles.gameDesc, { color: C.navy }]}>
              Pixel-art balloon trivia. Rare answers fly higher - 7 prompts, 7,000 m.
            </Text>
            <View style={styles.pillRow}>
              <View style={[styles.pill, { backgroundColor: C.mint, borderColor: C.outline }]}>
                <Text style={[styles.pillText, { color: C.navy }]}>Playable now</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <Text style={[styles.pillText, { color: C.navy }]}>Solo or local duel</Text>
              </View>
            </View>
          </View>
        </View>
        <NeoButton
          label="Play SKYBOUND"
          icon="balloon"
          fullWidth
          onPress={openSkybound}
          style={{ marginTop: SPACING.md }}
        />
      </View>

      {/* Classic duels - still coming soon */}
      <View style={[styles.comingCard, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
        <View style={styles.gameRow}>
          <View style={[styles.gameIcon, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="sunny" size={20} color={C.textMuted} />
          </View>
          <View style={styles.gameBody}>
            <Text style={[styles.gameName, { color: C.textMuted }]}>Classic Duels</Text>
            <Text style={[styles.gameDesc, { color: C.textMuted }]}>
              Live 1v1 question battles between players.
            </Text>
          </View>
          <View style={[styles.previewBadge, { backgroundColor: C.lavender, borderColor: C.outline }]}>
            <Text style={[styles.previewBadgeText, { color: C.navy }]}>Coming soon</Text>
          </View>
        </View>
        {/* Static mock: topic chip + players + timer (preserved placeholder) */}
        <View style={[styles.mockCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={styles.playersRow}>
            <View style={[styles.playerSlot, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Ionicons name="person" size={13} color={C.navy} />
              <Text style={[styles.playerText, { color: C.navy }]} numberOfLines={1}>
                Player 1
              </Text>
            </View>
            <Text style={[styles.vsText, { color: C.textMuted }]}>vs</Text>
            <View style={[styles.playerSlot, { backgroundColor: C.coral, borderColor: C.outline }]}>
              <Ionicons name="person" size={13} color={C.navy} />
              <Text style={[styles.playerText, { color: C.navy }]} numberOfLines={1}>
                Player 2
              </Text>
            </View>
          </View>
          <View style={styles.placeholderBlock} />
        </View>
      </View>

      {/* How it works */}
      <Text style={[styles.sectionLabel, { color: C.navy }]}>How duels work</Text>
      <View style={styles.steps}>
        {HOW_IT_WORKS.map((step, index) => (
          <View key={step} style={styles.stepRow}>
            <View style={[styles.stepDot, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
              <Text style={[styles.stepDotText, { color: C.navy }]}>{index + 1}</Text>
            </View>
            <Text style={[styles.stepText, { color: C.textMuted }]}>{step}</Text>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerCount: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    gameCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    comingCard: {
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    gameRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    gameIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gameBody: {
      flex: 1,
      minWidth: 0,
    },
    gameName: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    gameDesc: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      marginTop: 2,
    },
    pillRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.sm,
    },
    pill: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    pillText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    previewBadge: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 3,
    },
    previewBadgeText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    mockCard: {
      marginTop: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      opacity: 0.8,
    },
    playersRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    playerSlot: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: RADIUS.md,
      paddingVertical: 8,
    },
    playerText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      flexShrink: 1,
    },
    vsText: {
      fontFamily: FONT.extrabold,
      fontSize: 11,
    },
    placeholderBlock: {
      marginTop: SPACING.sm,
      height: 26,
      borderRadius: RADIUS.sm,
      backgroundColor: C.lockedBg,
    },
    sectionLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      marginTop: SPACING.xs,
    },
    steps: {
      gap: SPACING.sm,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    stepDot: {
      width: 22,
      height: 22,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDotText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
    },
    stepText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
    },
  });
