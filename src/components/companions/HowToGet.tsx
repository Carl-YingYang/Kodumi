/**
 * "How to get" block for the detail view: milestone requirement with a REAL
 * progress bar (from the user's progress data), chest drop rates, or the
 * Mythic's Legendary-Chest-only rule with pity. Every number comes from
 * constants, the catalog, or real progress data.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { MilestoneProgress } from './MilestoneProgress';
import { DropRateTable } from './DropRateTable';
import {
  MYTHIC_PITY_OPENS,
  MYTHIC_DROP_PERCENT,
} from '@/features/market/economy/constants';
import type { CompanionEntry } from '@/features/companions/catalog';
import { milestoneProgress } from '@/features/companions/milestones';
import type { AppState } from '@/types';

export function HowToGet({
  companion,
  appState,
  claimed,
  claiming,
  onClaim,
  onGoToChests,
}: {
  companion: CompanionEntry;
  /** Existing progress state (read-only). */
  appState: AppState | null;
  /** Milestone already claimed. */
  claimed: boolean;
  /** Claim button in-flight (atomic guard). */
  claiming: boolean;
  onClaim: () => void;
  onGoToChests: () => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const milestoneSource = companion.obtain.find((o) => o.type === 'milestone');
  const chestSource = companion.obtain.find((o) => o.type === 'chest');
  const starterSource = companion.obtain.find((o) => o.type === 'starter');

  return (
    <View style={styles.wrap}>
      <Text style={[styles.sectionTitle, { color: C.navy }]}>How to get</Text>

      {starterSource ? (
        <View style={[styles.noteRow, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          <Ionicons name="heart" size={15} color={C.navy} />
          <Text style={[styles.noteText, { color: C.navy }]}>
            Kodumi is every account&apos;s first friend - always by your side.
          </Text>
        </View>
      ) : null}

      {milestoneSource && milestoneSource.type === 'milestone' ? (
        appState ? (
          <View style={styles.stack}>
            <MilestoneProgress
              progress={milestoneProgress(milestoneSource.milestoneId, appState)}
              claimed={claimed}
            />
            {!claimed ? (
              <NeoButton
                label="Claim"
                icon="gift"
                fullWidth
                disabled={claiming || !milestoneProgress(milestoneSource.milestoneId, appState).complete}
                onPress={onClaim}
              />
            ) : null}
          </View>
        ) : (
          <View style={[styles.noteRow, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="time" size={15} color={C.textMuted} />
            <Text style={[styles.noteText, { color: C.textMuted }]}>
              {milestoneSource.hint} - keep learning!
            </Text>
          </View>
        )
      ) : null}

      {chestSource && chestSource.type === 'chest' ? (
        <View style={styles.stack}>
          <DropRateTable rarity={companion.rarity} />
          <NeoButton label="Go to Chests" icon="gift" variant="secondary" fullWidth onPress={onGoToChests} />
        </View>
      ) : null}

      {companion.rarity === 'mythic' ? (
        <View style={[styles.mythicBox, { backgroundColor: C.rarityMythicSoft, borderColor: C.rarityMythic }]}>
          <View style={styles.mythicHead}>
            <Ionicons name="planet" size={16} color={C.navy} />
            <Text style={[styles.mythicTitle, { color: C.navy }]}>Legendary Chest only</Text>
          </View>
          <Text style={[styles.mythicText, { color: C.navy }]}>
            Exact odds: {MYTHIC_DROP_PERCENT}% per Legendary Chest. Mythic is guaranteed within{' '}
            {MYTHIC_PITY_OPENS} Legendary Chest opens without one (hard pity).
          </Text>
          <View style={[styles.boundChip, { backgroundColor: C.surface, borderColor: C.rarityMythic }]}>
            <Ionicons name="lock-closed" size={12} color={C.navy} />
            <Text style={[styles.boundText, { color: C.navy }]}>Account-bound: can&apos;t be sold or traded.</Text>
          </View>
        </View>
      ) : null}

      {companion.bound && companion.rarity !== 'mythic' ? (
        <View style={[styles.noteRow, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <Ionicons name="lock-closed" size={15} color={C.textMuted} />
          <Text style={[styles.noteText, { color: C.textMuted }]}>Account-bound: can&apos;t be sold or traded.</Text>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.sm,
    },
    stack: {
      gap: SPACING.sm,
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    noteText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
    },
    mythicBox: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: SPACING.sm,
    },
    mythicHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    mythicTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    mythicText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    boundChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 4,
      alignSelf: 'flex-start',
    },
    boundText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
  });
