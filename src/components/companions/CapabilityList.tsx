/** Perk lines + skill cards for a companion, with the fair-play one-liner. */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import {
  perkLines,
  displayPerk,
  type ActivePerk,
} from '@/features/companions/power';
import { getCatalogCompanion, type CompanionEntry } from '@/features/companions/catalog';

export function CapabilityList({
  companion,
  equippedId,
}: {
  companion: CompanionEntry;
  /** The currently equipped companion id (for the "vs equipped" line). */
  equippedId: string | null;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const perk: ActivePerk = displayPerk(companion);
  const lines = perkLines(companion.perk);
  const isEquipped = equippedId === companion.id;

  // "vs equipped": compare against the companion you currently have equipped.
  let vsLine: string | null = null;
  const equippedEntry = equippedId ? getCatalogCompanion(equippedId) : undefined;
  if (equippedEntry && !isEquipped) {
    const dInk = companion.perk.inkbitsPct - equippedEntry.perk.inkbitsPct;
    const dXp = companion.perk.xpPct - equippedEntry.perk.xpPct;
    if (dInk > 0 || dXp > 0) {
      const parts: string[] = [];
      if (dInk > 0) parts.push(`+${dInk}% Inkbits`);
      if (dXp > 0) parts.push(`+${dXp}% XP`);
      vsLine = `${parts.join(' and ')} compared to your equipped companion`;
    } else if (dInk < 0 || dXp < 0) {
      vsLine = 'Your equipped companion currently gives more';
    } else {
      vsLine = 'Same bonus as your equipped companion';
    }
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.sectionTitle, { color: C.navy }]}>Capabilities</Text>
      {lines.length > 0 ? (
        lines.map((line) => (
          <View key={line} style={[styles.perkRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="trending-up" size={15} color={C.success} />
            <Text style={[styles.perkText, { color: C.navy }]}>{line}</Text>
          </View>
        ))
      ) : (
        <View style={[styles.perkRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="information-circle" size={15} color={C.textMuted} />
          <Text style={[styles.perkText, { color: C.textMuted }]}>No numeric perk (Common rank)</Text>
        </View>
      )}

      {companion.skills.map((skill) => (
        <View key={skill.name} style={[styles.skillCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={styles.skillHead}>
            <Ionicons name="flash" size={14} color={C.navy} />
            <Text style={[styles.skillName, { color: C.navy }]}>{skill.name}</Text>
            <View style={[styles.cooldownChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
              <Text style={[styles.cooldownText, { color: C.navy }]}>{skill.cooldown}</Text>
            </View>
          </View>
          <Text style={[styles.skillDesc, { color: C.textMuted }]}>{skill.description}</Text>
        </View>
      ))}

      {vsLine ? (
        <Text style={[styles.vsLine, { color: C.textMuted }]}>{vsLine}</Text>
      ) : null}
      <View style={[styles.fairPlayNote, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
        <Ionicons name="game-controller" size={14} color={C.textMuted} />
        <Text style={[styles.fairPlayText, { color: C.textMuted }]}>
          Perks don&apos;t apply in Games. Only ONE equipped companion&apos;s perk counts (capped by{' '}
          {perk.inkbitsPct > 0 || perk.xpPct > 0 ? 'global caps' : 'rank rules'}).
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.sm,
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    perkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 44,
    },
    perkText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flex: 1,
    },
    skillCard: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 4,
    },
    skillHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    skillName: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      flex: 1,
    },
    cooldownChip: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    cooldownText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    skillDesc: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    vsLine: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      textAlign: 'center',
    },
    fairPlayNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    fairPlayText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
      flex: 1,
    },
  });
