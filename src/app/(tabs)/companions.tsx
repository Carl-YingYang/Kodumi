import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { CompanionCard } from '@/components/cards/CompanionCard';
import { CompanionDetailsModal } from "@/components/companions/CompanionDetailsModal";
import { NeoCard, SectionTitle } from "@/components/ui/primitives";
import { FONT, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { COMPANIONS, isCompanionUnlocked, unlockedCompanionIds } from '@/features/companions/companions';
import { useAppState } from '@/state/AppStateProvider';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { CompanionId, CompanionInfo } from '@/types';

/** Companions roster: summary of the equipped friend plus a compact grid of
 *  all five companions. Personality and equipping live in the details modal. */
export default function CompanionsScreen() {
  const { state } = useAppState();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [activeCompanion, setActiveCompanion] = useState<CompanionInfo | null>(null);
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  if (!state) return null;

  const unlockedIds = unlockedCompanionIds(state);
  const equipped = COMPANIONS.find((c) => c.id === state.selectedCompanion);

  const gridCols = windowWidth >= 520 ? 3 : 2;
  const gridGap = SPACING.md;
  const cardWidth =
    (windowWidth - 2 * SPACING.lg - (gridCols - 1) * gridGap) / gridCols;

  const activeId: CompanionId | null = activeCompanion?.id ?? null;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Companions"
        subtitle="Your chosen friend appears in lessons, exams and celebrations."
      />

      {/* Currently equipped summary */}
      {equipped ? (
        <NeoCard bg={accents[equipped.accent] ?? C.secondaryBlue} style={styles.equippedCard}>
          <View style={styles.equippedRow}>
            <AnimatedSprite companion={equipped.id} size="md" float />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.equippedKicker, { color: C.primary }]}>Currently equipped</Text>
              <Text style={[styles.equippedName, { color: C.navy }]}>{equipped.name}</Text>
              <Text style={[styles.equippedRole, { color: C.navy }]}>{equipped.role}</Text>
            </View>
            <View style={[styles.equippedStar, { backgroundColor: C.primary, borderColor: C.outline }]}>
              <Ionicons name="star" size={14} color={C.onFill} />
            </View>
          </View>
        </NeoCard>
      ) : null}

      <Text style={[styles.unlockSummary, { color: C.textMuted }]}>
        {unlockedIds.length} of {COMPANIONS.length} unlocked
      </Text>

      {/* Roster grid - tap a card to open its details */}
      <View style={[styles.grid, { gap: gridGap }]}>
        {COMPANIONS.map((companion) => (
          <CompanionCard
            key={companion.id}
            companion={companion}
            unlocked={isCompanionUnlocked(companion.id, state)}
            selected={state.selectedCompanion === companion.id}
            onPress={() => setActiveCompanion(companion)}
            cardWidth={cardWidth}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        Keep learning to meet them all - each companion unlocks through a different milestone.
      </Text>

      {/* Details bottom sheet */}
      <CompanionDetailsModal
        companion={activeCompanion}
        visible={activeId !== null}
        unlocked={Boolean(activeId && isCompanionUnlocked(activeId, state))}
        selected={Boolean(activeId && state.selectedCompanion === activeId)}
        onEquipped={() => setActiveCompanion(null)}
        onClose={() => setActiveCompanion(null)}
      />
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    equippedCard: {
      gap: SPACING.md,
    },
    equippedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    equippedKicker: {
      fontFamily: FONT.bold,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    equippedName: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    equippedRole: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      opacity: 0.8,
    },
    equippedStar: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unlockSummary: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      marginTop: -SPACING.sm,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
    },
  });
