import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoInput } from '@/components/ui/NeoInput';
import { Chip } from '@/components/ui/primitives';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { SKYBOUND_RULES } from '@/features/skybound/constants';

/**
 * Local duel setup (pass-and-play on one device): 1-4 participants with
 * names. ONE PLAYER IS VALID - a one-player duel behaves exactly like solo.
 * The adapter boundary keeps this honest: no online sync is claimed.
 */

const SHEET_NATIVE_ID = 'skybound-duel-setup';
const MAX_PLAYERS = 4;

export interface DuelSetupSheetProps {
  visible: boolean;
  onClose: () => void;
  onStart: (playerNames: string[]) => void;
}

export function DuelSetupSheet({ visible, onClose, onStart }: DuelSetupSheetProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [count, setCount] = useState(1);
  const [names, setNames] = useState<string[]>(['', '', '', '']);

  const trimmed = Array.from({ length: count }, (_, i) => names[i].trim() || `Player ${i + 1}`);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Local duel setup"
      nativeId={SHEET_NATIVE_ID}
    >
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.coral, borderColor: C.outline }]}>
          <Text style={styles.headerIconText}>SB</Text>
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]}>Local Duel</Text>
          <Text style={[styles.headerSub, { color: C.textMuted }]}>
            Same device, same seven prompts, honest scoreboard.
          </Text>
        </View>
      </View>

      <Text style={[styles.sectionLabel, { color: C.navy }]}>How many pilots?</Text>
      <View style={styles.countRow}>
        {[1, 2, 3, 4].map((n) => (
          <NeoButton
            key={n}
            label={String(n)}
            icon={n === 1 ? 'person' : n === 2 ? 'people' : 'people'}
            variant={count === n ? 'primary' : 'secondary'}
            onPress={() => setCount(n)}
            style={styles.countButton}
          />
        ))}
      </View>
      {count === 1 ? (
        <Text style={[styles.note, { color: C.textMuted }]}>
          One player works - the duel simply runs as a solo flight.
        </Text>
      ) : (
        <Text style={[styles.note, { color: C.textMuted }]}>
          Pass the device after each player finishes. Answers stay hidden until the reveal.
        </Text>
      )}

      <Text style={[styles.sectionLabel, { color: C.navy }]}>Pilot names</Text>
      <View style={styles.nameList}>
        {Array.from({ length: count }, (_, i) => (
          <NeoInput
            key={i}
            value={names[i]}
            onChangeText={(value) =>
              setNames((previous) => {
                const next = [...previous];
                next[i] = value;
                return next;
              })
            }
            placeholder={`Player ${i + 1}`}
            autoCapitalize="words"
            accessibilityLabel={`Name for player ${i + 1}`}
          />
        ))}
      </View>

      <View style={styles.footerRow}>
        <Chip label={`${SKYBOUND_RULES.promptsPerMatch} prompts`} bg={C.secondaryBlue} />
        <Chip label={`${SKYBOUND_RULES.secondsPerPrompt}s each`} bg={C.yellow} />
        <Chip label="Same questions" bg={C.mint} />
      </View>

      <NeoButton
        label="Start duel"
        icon="play"
        fullWidth
        size="lg"
        onPress={() => onStart(trimmed)}
        style={{ marginTop: SPACING.lg }}
      />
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
    headerIconText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      color: C.navy,
    },
    headerBody: {
      flex: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
    },
    headerSub: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      marginTop: 1,
    },
    sectionLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
      marginTop: SPACING.md,
    },
    countRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.sm,
    },
    countButton: {
      flex: 1,
    },
    note: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      marginTop: SPACING.sm,
    },
    nameList: {
      gap: SPACING.sm,
      marginTop: SPACING.sm,
    },
    footerRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
  });
