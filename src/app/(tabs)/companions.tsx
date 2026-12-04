import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompanionCard } from '@/components/cards/CompanionCard';
import { CompanionDetailsModal } from '@/components/companions/CompanionDetailsModal';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { ACCENT_BG, NeoCard, SectionTitle } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/Toast';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { COMPANIONS, isCompanionUnlocked, unlockedCompanionIds } from '@/features/companions/companions';
import { useAppState } from '@/state/AppStateProvider';
import { CompanionId, CompanionInfo } from '@/types';

export default function CompanionsScreen() {
  const { state, actions } = useAppState();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { show } = useToast();
  const [detailId, setDetailId] = useState<CompanionId | null>(null);

  // Brief, restrained pulse on the equipped summary whenever it changes.
  const selectedId = state?.selectedCompanion ?? null;
  const pulse = useSharedValue(1);
  const lastEquipped = useRef<string | null>(null);
  useEffect(() => {
    if (selectedId === null) return;
    if (lastEquipped.current !== null && lastEquipped.current !== selectedId) {
      pulse.value = withSequence(
        withTiming(1.05, { duration: 130 }),
        withSpring(1, { damping: 5, stiffness: 220 })
      );
    }
    lastEquipped.current = selectedId;
  }, [selectedId, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  if (!state) return null;

  const equipped = COMPANIONS.find((c) => c.id === state.selectedCompanion) ?? COMPANIONS[0];
  const unlockedCount = unlockedCompanionIds(state).length;

  // Responsive roster: two columns on phone widths, three when there is room.
  const cols = width >= 700 ? 3 : 2;
  const gridGap = SPACING.md;
  const tileWidth = (width - SPACING.lg * 2 - gridGap * (cols - 1)) / cols;

  const detailCompanion = detailId ? COMPANIONS.find((c) => c.id === detailId) ?? null : null;

  const handleEquip = async (companion: CompanionInfo) => {
    await actions.selectCompanion(companion.id);
    show(`${companion.name} will join your lessons!`, 'happy');
    setDetailId(null);
  };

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
        <NeoCard style={styles.equippedCard}>
          <Text style={styles.equippedOverline}>Currently equipped</Text>
          <View style={styles.equippedRow}>
            <Animated.View
              style={[styles.equippedSpriteWrap, { backgroundColor: ACCENT_BG[equipped.accent] ?? COLORS.secondaryBlue }, pulseStyle]}
            >
              <AnimatedSprite companion={equipped.id} size="md" float />
            </Animated.View>
            <View style={styles.equippedInfo}>
              <Text style={styles.equippedName}>{equipped.name}</Text>
              <Text style={styles.equippedRole}>{equipped.role}</Text>
            </View>
          </View>
        </NeoCard>
      ) : null}

      {/* Compact collection grid */}
      <View style={styles.grid}>
        {COMPANIONS.map((companion) => {
          const unlocked = isCompanionUnlocked(companion.id, state);
          return (
            <CompanionCard
              key={companion.id}
              companion={companion}
              unlocked={unlocked}
              equipped={state.selectedCompanion === companion.id}
              onPress={() => setDetailId(companion.id)}
              style={{ width: tileWidth }}
            />
          );
        })}
      </View>

      {/* Collection summary */}
      <View style={styles.collectionRow}>
        <View style={styles.collectionBadge}>
          <Text style={styles.collectionText}>
            {unlockedCount} of {COMPANIONS.length} unlocked
          </Text>
        </View>
        <Text style={styles.footnote}>
          Keep learning to meet them all - each companion unlocks through a different milestone.
        </Text>
      </View>

      <CompanionDetailsModal
        visible={detailId !== null}
        companion={detailCompanion}
        unlocked={detailCompanion ? isCompanionUnlocked(detailCompanion.id, state) : false}
        equipped={detailCompanion ? state.selectedCompanion === detailCompanion.id : false}
        onClose={() => setDetailId(null)}
        onEquip={(companion) => {
          void handleEquip(companion);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  equippedCard: {
    gap: SPACING.md,
  },
  equippedOverline: {
    fontFamily: FONT.bold,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: COLORS.textFaint,
  },
  equippedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  equippedSpriteWrap: {
    width: 104,
    height: 104,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
    ...neoShadow(3, COLORS.shadow),
  },
  equippedInfo: {
    flex: 1,
    gap: 4,
  },
  equippedName: {
    fontFamily: FONT.extrabold,
    fontSize: 18,
    color: COLORS.navy,
  },
  equippedRole: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  collectionRow: {
    alignItems: 'center',
    gap: SPACING.md,
  },
  collectionBadge: {
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.secondaryBlue,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 6,
  },
  collectionText: {
    fontFamily: FONT.bold,
    fontSize: 12.5,
    color: COLORS.navy,
  },
  footnote: {
    fontFamily: FONT.semibold,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.md,
  },
});