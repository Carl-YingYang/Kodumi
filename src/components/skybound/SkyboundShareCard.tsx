import { useMemo, useState } from 'react';
import { Share, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { highestLandmarkForScore } from '@/features/skybound/data/environments';
import type { SkyboundPlayerResult } from '@/features/skybound/types';

/**
 * Compact share card in the game's own visual identity + a copy/share-ready
 * text fallback. Uses the existing Share API; no external social services.
 */

export interface SkyboundShareCardProps {
  result: SkyboundPlayerResult;
}

function shareText(result: SkyboundPlayerResult): string {
  const landmark = highestLandmarkForScore(result.totalScore);
  return [
    `I REACHED ${result.altitude.toLocaleString('en-US')} METERS!`,
    '',
    'SKYBOUND',
    `${result.altitude.toLocaleString('en-US')} METERS`,
    `Score: ${result.totalScore} / 700`,
    `Highest landmark: ${(landmark?.title ?? 'Ground Explorer').toUpperCase()}`,
    '',
    'Seven rounds. One balloon. How high can you go?',
  ].join('\n');
}

export function SkyboundShareCard({ result }: SkyboundShareCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [copied, setCopied] = useState(false);
  const landmark = highestLandmarkForScore(result.totalScore);

  async function share() {
    const text = shareText(result);
    try {
      await Share.share({ message: text });
      return;
    } catch {
      // Share sheet unavailable (e.g. web without support) -> clipboard below.
    }
    try {
      const { Clipboard } = await import('react-native');
      await Clipboard.setString(text);
      setCopied(true);
      if (ToastAndroid) ToastAndroid.show('Share text copied!', ToastAndroid.SHORT);
    } catch {
      setCopied(false);
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: C.lavender }]}>
      <View style={styles.headerRow}>
        <Ionicons name="paper-plane" size={16} color={C.navy} />
        <Text style={[styles.header, { color: C.navy }]}>Share your flight</Text>
      </View>
      <View style={[styles.miniCard, { backgroundColor: C.surface }]}>
        <Text style={[styles.miniTitle, { color: C.navy }]}>SKYBOUND</Text>
        <Text style={[styles.miniAltitude, { color: C.navy }]}>
          {result.altitude.toLocaleString('en-US')} METERS
        </Text>
        <Text style={[styles.miniScore, { color: C.success }]}>Score: {result.totalScore} / 700</Text>
        <Text style={[styles.miniLandmark, { color: C.navy }]}>
          {(landmark?.title ?? 'Ground Explorer').toUpperCase()}
        </Text>
        <Text style={[styles.miniTagline, { color: C.textMuted }]}>
          Seven rounds. One balloon. How high can you go?
        </Text>
      </View>
      <NeoButton
        label={copied ? 'Copied!' : 'Share result'}
        icon="share-social"
        variant="secondary"
        fullWidth
        onPress={() => void share()}
        style={{ marginTop: SPACING.md }}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      ...neoShadow(4, C.shadow),
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    header: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    miniCard: {
      marginTop: SPACING.md,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      alignItems: 'center',
      gap: 2,
    },
    miniTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
      letterSpacing: 3,
    },
    miniAltitude: {
      fontFamily: FONT.extrabold,
      fontSize: 26,
    },
    miniScore: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    miniLandmark: {
      fontFamily: FONT.bold,
      fontSize: 11,
      letterSpacing: 1,
      marginTop: 6,
    },
    miniTagline: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      marginTop: 4,
    },
  });
