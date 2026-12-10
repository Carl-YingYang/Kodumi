/**
 * SleepCard: the sleep status card shown while the companion is asleep
 * (Part D4). A compact themed card floating above the action dock (same
 * band and stacking rules as the FoodTray — Z.OVERLAY paired with the
 * ladder's Android elevation — so it stays visible above the room without
 * covering the companion's face).
 *
 * Content (all REAL care state, never a local countdown timer):
 *  - "Zzz... Resting" header (sleepStatusMessage);
 *  - "Energy: 68%" numeric readout;
 *  - the kit's PixelProgressBar (mana variant) at energy/100;
 *  - "Approximately 2h 18m until fully rested" (formatSleepEta of
 *    sleepRemainingMinutes(energy, SLEEP_ENERGY_PER_HOUR));
 *  - a clear Wake action wired to the room's EXISTING manual wake flow.
 * At 100 energy the message becomes "Fully rested! ..." with wake emphasis.
 * The companion is NEVER auto-woken here.
 *
 * The estimate recomputes on every care-store update (the room re-renders
 * when needs change; the store ticks on focus, on a 60s interval and on app
 * foreground), so the card always reflects the engine's restore rate.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PixelButton, PixelProgressBar } from '@/components/ui/pixel';
import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { Z, elevationFor } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import { SLEEP_ENERGY_PER_HOUR } from '@/features/care/careConstants';
import { formatSleepEta, sleepRemainingMinutes, sleepStatusMessage } from '@/features/care/sleepEstimate';

export function SleepCard({ energy, onWake }: { energy: number; /** The room's EXISTING manual wake flow (dock/tap toggle). */ onWake: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const minutes = useMemo(() => sleepRemainingMinutes(energy, SLEEP_ENERGY_PER_HOUR), [energy]);
  const fullyRested = minutes === 0;

  return (
    <View
      style={[styles.wrap, { backgroundColor: C.surface, borderColor: C.outline, ...neoShadow(4, C.shadow) }]}
      accessibilityLabel={`Sleep status. ${sleepStatusMessage(minutes)} Energy ${Math.round(energy)} percent${
        fullyRested ? '' : `, approximately ${formatSleepEta(minutes)} until fully rested`
      }`}
    >
      <View style={styles.header}>
        <Text style={[styles.status, { color: C.navy }]} accessibilityRole="header">
          {sleepStatusMessage(minutes)}
        </Text>
      </View>
      <Text style={[styles.energyLine, { color: C.textMuted }]}>
        Energy: <Text style={[styles.energyValue, { color: C.navy }]}>{Math.round(energy)}%</Text>
      </Text>
      <PixelProgressBar
        value={Math.max(0, Math.min(100, energy)) / 100}
        variant="mana"
        scale={2}
        width="100%"
        accessibilityLabel={`Energy ${Math.round(energy)} percent`}
      />
      {fullyRested ? (
        <Text style={[styles.eta, { color: C.success }]}>Ready to wake up — no more rest needed.</Text>
      ) : (
        <Text style={[styles.eta, { color: C.textMuted }]}>
          Approximately {formatSleepEta(minutes)} until fully rested
        </Text>
      )}
      <PixelButton
        label={fullyRested ? 'Wake up now!' : 'Wake up'}
        onPress={onWake}
        block
        style={styles.wakeButton}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 100,
      maxWidth: 420,
      alignSelf: 'center',
      borderWidth: 2.5,
      borderRadius: RADIUS.xl,
      padding: 12,
      gap: 8,
      // Same stacking contract as the FoodTray: floats over the stage with
      // the ladder's paired zIndex + Android elevation (constants/z.ts).
      zIndex: Z.OVERLAY,
      elevation: elevationFor('OVERLAY'),
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    status: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      flex: 1,
    },
    energyLine: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    energyValue: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    eta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    wakeButton: {
      marginTop: 2,
    },
  });
