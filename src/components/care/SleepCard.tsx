/**
 * SleepCard: the sleep status card shown while the companion is asleep.
 * Restored to the clean Neo look (wooden kit pieces removed): a COMPACT
 * themed card floating directly above the action dock (same band and
 * stacking rules as the FoodTray — Z.OVERLAY paired with the ladder's
 * Android elevation), so it never covers the companion — the companion's
 * face, the meters and the thought bubbles all stay visible above it.
 *
 * Content (all REAL care state, never a local countdown timer):
 *  - "Zzz... Resting" header (sleepStatusMessage);
 *  - one compact row: "Energy 68%" + the animated Neo ProgressBar;
 *  - "About 6 min until fully rested" ("Almost ready" under 1 min);
 *  - a clear Neo "Wake up" action wired to the room's EXISTING manual wake
 *    flow. At 100 energy the message becomes "Fully rested! ...".
 * The companion is NEVER auto-woken from the card itself.
 *
 * The estimate recomputes on every care-store update (the room re-renders
 * when needs change; the store ticks on focus, on a 60s interval and on app
 * foreground), so the card always reflects the engine's restore rate.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { ProgressBar } from '@/components/ui/primitives';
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
  const etaLabel = fullyRested
    ? 'Ready to wake up — no more rest needed.'
    : minutes < 1
      ? 'Almost ready — waking up any moment now.'
      : `About ${formatSleepEta(minutes)} until fully rested`;

  return (
    <View
      style={[styles.wrap, { backgroundColor: C.surface, borderColor: C.outline, ...neoShadow(4, C.shadow) }]}
      accessibilityLabel={`Sleep status. ${sleepStatusMessage(minutes)} Energy ${Math.round(energy)} percent${
        fullyRested ? '' : `, about ${formatSleepEta(minutes)} until fully rested`
      }`}
    >
      <View style={styles.row}>
        <Text style={[styles.status, { color: C.navy }]} accessibilityRole="header">
          {sleepStatusMessage(minutes)}
        </Text>
        <Text style={[styles.energy, { color: C.textMuted }]}>
          Energy <Text style={[styles.energyValue, { color: C.navy }]}>{Math.round(energy)}%</Text>
        </Text>
      </View>
      <ProgressBar value={Math.max(0, Math.min(100, energy))} max={100} color={C.primary} height={10} />
      <View style={styles.bottomRow}>
        <Text style={[styles.eta, { color: fullyRested ? C.success : C.textMuted }]} numberOfLines={2}>
          {etaLabel}
        </Text>
        <NeoButton
          label="Wake up"
          icon="sunny"
          variant="yellow"
          size="sm"
          onPress={onWake}
        />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 96,
      maxWidth: 420,
      alignSelf: 'center',
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      paddingVertical: 10,
      paddingHorizontal: 12,
      gap: 7,
      // Same stacking contract as the FoodTray: floats over the stage's
      // LOWER band only (docked just above the action dock) with the
      // ladder's paired zIndex + Android elevation (constants/z.ts).
      zIndex: Z.OVERLAY,
      elevation: elevationFor('OVERLAY'),
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    status: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      flex: 1,
      minWidth: 0,
    },
    energy: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    energyValue: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    eta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flex: 1,
      minWidth: 0,
    },
  });
