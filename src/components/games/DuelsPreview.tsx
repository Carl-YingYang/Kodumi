import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

const SHEET_NATIVE_ID = 'duels-preview-sheet';

const HOW_IT_WORKS = [
  'Pick a topic from your courses.',
  'Join a room with your opponent.',
  'Answer fast to win the battle.',
];

/**
 * Duels placeholder (coming soon): a clearly labeled, non-interactive mock
 * of the planned live-battle screen using neutral placeholders only - no
 * fake usernames, scores or stats. Lives in its own component so the real
 * feature can swap in later without touching the Games hub.
 */
export function DuelsPreview({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Duels, coming soon preview"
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
            Live question battles between players
          </Text>
        </View>
        <View style={[styles.previewBadge, { backgroundColor: C.lavender, borderColor: C.outline }]}>
          <Text style={[styles.previewBadgeText, { color: C.navy }]}>Preview</Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={[styles.pitch, { color: C.textMuted }]}>
          Kahoot-style battles where players race to answer questions on a chosen topic - 1v1 duels
          or room battles.
        </Text>

        {/* Static mock: topic chip + players */}
        <View style={[styles.mockCard, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(3, C.shadow)]}>
          <View style={styles.mockRow}>
            <View style={[styles.topicChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
              <Ionicons name="bookmark" size={11} color={C.navy} />
              <Text style={[styles.topicChipText, { color: C.navy }]}>Topic</Text>
            </View>
            <View style={[styles.timerPill, { backgroundColor: C.yellow, borderColor: C.outline }]}>
              <Ionicons name="timer" size={11} color={C.navy} />
              <Text style={[styles.topicChipText, { color: C.navy }]}>0:00</Text>
            </View>
          </View>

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

          {/* Static question card with answer options */}
          <View style={[styles.questionCard, { backgroundColor: C.background, borderColor: C.outline }]}>
            <View style={styles.questionLine} />
            <View style={[styles.questionLine, { width: '62%' }]} />
            {['A', 'B', 'C', 'D'].map((letter) => (
              <View
                key={letter}
                style={[styles.answerOption, { backgroundColor: C.surface, borderColor: C.outline }]}
              >
                <View style={[styles.answerKey, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                  <Text style={[styles.answerKeyText, { color: C.textMuted }]}>{letter}</Text>
                </View>
                <View style={[styles.answerLine, { backgroundColor: C.lockedBg }]} />
              </View>
            ))}
          </View>

          {/* Scoreboard shape */}
          <View style={styles.scoreRow}>
            <View style={[styles.scoreSlot, { backgroundColor: C.lockedBg, borderColor: C.outline }]} />
            <View style={[styles.scoreSlot, { backgroundColor: C.lockedBg, borderColor: C.outline }]} />
          </View>
        </View>

        {/* How it will work */}
        <Text style={[styles.sectionLabel, { color: C.navy }]}>How it will work</Text>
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

        <NeoButton
          label="Coming soon"
          icon="hourglass"
          variant="secondary"
          fullWidth
          disabled
          onPress={() => {}}
        />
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
    body: {
      flex: 1,
      minHeight: 0,
      gap: SPACING.md,
    },
    pitch: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    mockCard: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.md,
      opacity: 0.95,
    },
    mockRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    topicChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    topicChipText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
    timerPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 4,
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
    questionCard: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    questionLine: {
      height: 10,
      borderRadius: 5,
      width: '84%',
      backgroundColor: C.lockedBg,
      marginBottom: 2,
    },
    answerOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 7,
    },
    answerKey: {
      width: 20,
      height: 20,
      borderRadius: 7,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    answerKeyText: {
      fontFamily: FONT.bold,
      fontSize: 9.5,
    },
    answerLine: {
      flex: 1,
      height: 8,
      borderRadius: 4,
      opacity: 0.8,
    },
    scoreRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    scoreSlot: {
      flex: 1,
      height: 18,
      borderRadius: 6,
      borderWidth: 1.5,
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
