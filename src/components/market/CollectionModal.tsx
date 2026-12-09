import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { playEquipJingle } from '@/features/companions/sound/soundEngine';

import { CompanionArt } from './CompanionArt';
import { CurrencyIcon } from './CurrencyIcon';
import { RarityBadge, RarityText } from './RarityBadge';
import { SheetHeader } from './MarketInfoSheets';
import { useMarketStore } from '@/features/market/marketStore';
import {
  STARTER_COMPANION_ID,
  getCatalogCompanion,
  RARITY_LABELS,
  type CompanionEntry,
} from '@/features/companions/catalog';
import { perkLine } from '@/features/companions/power';
import { formatInkbits } from '@/features/market/economy/currency';

/** Double-tap guard window for the equip toggle (one jingle per action). */
const EQUIP_GUARD_MS = 300;

/**
 * My Collection modal: every owned companion with rarity frames, the active
 * "Equipped" badge and an Equip/Unequip action (one at a time). Also lists
 * the user's own market listings with status and a cancel action. Counts are
 * real (from the local market store only).
 */
export function CollectionModal({
  visible,
  onClose,
  onGoToChests,
}: {
  visible: boolean;
  onClose: () => void;
  /** Empty-state CTA: opens the Chests modal (parent switches). */
  onGoToChests: () => void;
}) {
  const { data, actions } = useMarketStore();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width: windowWidth } = useWindowDimensions();
  const [detailId, setDetailId] = useState<string | null>(null);

  const owned = useMemo(
    () =>
      data.owned
        .map((id) => getCatalogCompanion(id))
        .filter((c): c is CompanionEntry => Boolean(c)),
    [data.owned],
  );

  const detail = detailId ? getCatalogCompanion(detailId) ?? null : null;
  const gridCols = windowWidth >= 500 ? 3 : 2;
  const gridGap = SPACING.md;
  const gridWidth = (windowWidth - 2 * SPACING.lg - (gridCols - 1) * gridGap) / gridCols;

  // Equip/Unequip with a one-jingle-per-action guard (phase 6b): the jingle
  // plays for the companion that ends up equipped (unequip -> starter).
  const lastEquipAt = useRef(0);
  const handleEquipToggle = useCallback(() => {
    if (!detail) return;
    const now = Date.now();
    if (now - lastEquipAt.current < EQUIP_GUARD_MS) return;
    lastEquipAt.current = now;
    const targetId = data.equipped === detail.id ? STARTER_COMPANION_ID : detail.id;
    actions.equip(targetId);
    playEquipJingle(targetId);
  }, [actions, data.equipped, detail]);

  const handleStepBack = useCallback(() => {
    if (detail) {
      setDetailId(null);
    } else {
      onClose();
    }
  }, [detail, onClose]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onStepBack={handleStepBack}
      accessibilityLabel="My Collection"
      nativeId="collection-modal"
    >
      <SheetHeader
        icon="heart"
        title="My Collection"
        subtitle={detail ? 'Companion details' : `${owned.length} companion${owned.length === 1 ? '' : 's'} owned`}
        onClose={onClose}
      />

      {detail ? (
        <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={[styles.detailCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <View style={styles.detailHead}>
              <Pressable
                onPress={() => setDetailId(null)}
                accessibilityRole="button"
                accessibilityLabel="Back to collection"
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
              >
                <Ionicons name="arrow-back" size={18} color={C.navy} />
              </Pressable>
              <View style={{ flex: 1 }} />
            </View>
            <CompanionArt companionId={detail.id} rarity={detail.rarity} size={120} equipped={data.equipped === detail.id} />
            <Text style={[styles.detailName, { color: C.navy }]}>{detail.name}</Text>
            <RarityBadge rarity={detail.rarity} tone="solid" />
            <Text style={[styles.detailBlurb, { color: C.textMuted }]}>{detail.blurb}</Text>
            <View style={[styles.perkBox, { borderColor: C.outline, backgroundColor: C.lockedBg }]}>
              <Text style={[styles.perkTitle, { color: C.navy }]}>Active perk</Text>
              <Text style={[styles.perkText, { color: C.navy }]}>{perkLine(detail.id)}</Text>
              <Text style={[styles.perkTitle, { color: C.navy, marginTop: 6 }]}>Skill</Text>
              {detail.skills.length > 0 ? (
                detail.skills.map((skill) => (
                  <Text key={skill.name} style={[styles.perkText, { color: C.navy }]}>
                    {skill.name} ({skill.cooldown})
                  </Text>
                ))
              ) : (
                <Text style={[styles.perkText, { color: C.navy }]}>No skill</Text>
              )}
            </View>
            {data.equipped === detail.id ? (
              <Text style={[styles.activeNote, { color: C.success }]}>
                Equipped - its perk is the only one that applies.
              </Text>
            ) : null}
            <NeoButton
              label={
                data.equipped === detail.id
                  ? detail.id === STARTER_COMPANION_ID
                    ? 'Equipped'
                    : 'Unequip'
                  : 'Equip'
              }
              icon={data.equipped === detail.id ? 'star-outline' : 'star'}
              variant={data.equipped === detail.id ? 'secondary' : 'primary'}
              fullWidth
              disabled={data.equipped === detail.id && detail.id === STARTER_COMPANION_ID}
              onPress={handleEquipToggle}
            />
          </View>
        </ScrollView>
      ) : (
        <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {owned.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="heart-outline" size={28} color={C.textMuted} />
              <Text style={[styles.emptyTitle, { color: C.navy }]}>No companions yet</Text>
              <Text style={[styles.emptyBody, { color: C.textMuted }]}>Open chests to collect companions.</Text>
              <NeoButton label="Open Chests" icon="gift" onPress={onGoToChests} />
            </View>
          ) : (
            <View style={[styles.grid, { gap: gridGap }]}>
              {owned.map((companion) => (
                <Pressable
                  key={companion.id}
                  onPress={() => setDetailId(companion.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${companion.name}, ${RARITY_LABELS[companion.rarity]}${data.equipped === companion.id ? ', equipped' : ''}, view details`}
                  style={({ pressed }) => [
                    styles.gridCard,
                    pressed && styles.pressed,
                    { backgroundColor: C.surface, borderColor: C.outline, width: gridWidth },
                  ]}
                >
                  <CompanionArt companionId={companion.id} rarity={companion.rarity} size={72} equipped={data.equipped === companion.id} />
                  <Text style={[styles.gridName, { color: C.navy }]} numberOfLines={1}>
                    {companion.name}
                  </Text>
                  <RarityText rarity={companion.rarity} />
                  {data.equipped === companion.id ? (
                    <View style={[styles.equippedBadge, { backgroundColor: C.primary, borderColor: C.outline }]}>
                      <Ionicons name="checkmark" size={9} color={C.onFill} />
                      <Text style={[styles.equippedText, { color: C.onFill }]}>Equipped</Text>
                    </View>
                  ) : null}
                </Pressable>
              ))}
            </View>
          )}

          {data.listings.length > 0 ? (
            <View style={styles.listingsBlock}>
              <Text style={[styles.listingsTitle, { color: C.navy }]}>Listed on the market</Text>
              {data.listings.map((listing) => {
                const companion = getCatalogCompanion(listing.companionId);
                if (!companion) return null;
                return (
                  <View key={listing.id} style={[styles.listingRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                    <CompanionArt companionId={companion.id} rarity={companion.rarity} size={44} />
                    <View style={styles.listingBody}>
                      <View style={styles.listingTitleRow}>
                        <Text style={[styles.listingName, { color: C.navy }]} numberOfLines={1}>
                          {companion.name}
                        </Text>
                        <View style={[styles.listedChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                          <Text style={[styles.listedText, { color: C.navy }]}>Listed</Text>
                        </View>
                      </View>
                      <View style={styles.priceRow}>
                        <CurrencyIcon size={16} />
                        <Text style={[styles.listingPriceText, { color: C.navy }]}>{formatInkbits(listing.price)}</Text>
                      </View>
                    </View>
                    <NeoButton label="Cancel" size="sm" variant="coral" onPress={() => actions.cancelListing(listing.id)} />
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    fill: {
      flex: 1,
      minHeight: 0,
    },
    content: {
      gap: SPACING.lg,
      paddingBottom: SPACING.xl,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    detailHead: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'stretch',
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailCard: {
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    detailName: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
    },
    detailBlurb: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
    },
    perkBox: {
      alignSelf: 'stretch',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    perkTitle: {
      fontFamily: FONT.bold,
      fontSize: 11,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    perkText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    activeNote: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    gridCard: {
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      minHeight: 132,
    },
    gridName: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      maxWidth: '100%',
    },
    equippedBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    equippedText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    listingsBlock: {
      gap: SPACING.md,
    },
    listingsTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    listingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    listingBody: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    listingTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    listingName: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      flexShrink: 1,
      minWidth: 0,
    },
    listedChip: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    listedText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    listingPriceText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    emptyState: {
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      borderStyle: 'dashed',
      borderColor: C.outline,
      backgroundColor: C.lockedBg,
      padding: SPACING.xl,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    emptyBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      textAlign: 'center',
    },
  });
