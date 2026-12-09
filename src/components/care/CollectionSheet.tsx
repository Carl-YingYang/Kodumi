/**
 * CollectionSheet: the OLD Companion-tab collection experience, preserved
 * as-is behind one full-screen modal opened by the room's Collection button:
 * "Owned · N" / "Locked · N" sections, uniform cards with a single status
 * icon, the wrapping Sort/Filter sheet, and the detail modal with equip.
 * Reuses the existing components — nothing is rebuilt. (Phase 4 adds the
 * "Resting" hint in the detail view; the room owns everything else.)
 */
import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { CompanionCard, type CompanionCardStatus } from '@/components/companions/CompanionCard';
import { CompanionDetailModal } from '@/components/companions/CompanionDetailModal';
import { CompanionFilterSheet } from '@/components/companions/CompanionFilterSheet';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAppState } from '@/state/AppStateProvider';
import { useMarketStore } from '@/features/market/marketStore';
import {
  COMPANION_CATALOG,
  getCatalogCompanion,
  RARITY_ORDER,
  type CompanionEntry,
} from '@/features/companions/catalog';
import { milestoneProgress } from '@/features/companions/milestones';
import type { AppState } from '@/types';
import type { CompanionFilter, CompanionSort } from '@/features/market/types';

const CONTENT_MAX_WIDTH = 560;

export function CollectionSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width: windowWidth } = useWindowDimensions();
  const { state: appState } = useAppState();
  const { data, actions } = useMarketStore();

  const [detailId, setDetailId] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  const collected = data.owned.length;

  const onChangePrefs = useCallback(
    (sort: CompanionSort, filter: CompanionFilter) => actions.setCompanionPrefs(sort, filter),
    [actions],
  );

  const rows = useMemo(() => {
    const term = data.companionFilter;
    const filtered = term === 'all' ? [...COMPANION_CATALOG] : COMPANION_CATALOG.filter((c) => c.rarity === term);
    const rankOf = (c: CompanionEntry) => RARITY_ORDER.indexOf(c.rarity);
    const collectedAt = (c: CompanionEntry) => data.collectedAt[c.id] ?? '';
    const owned = (c: CompanionEntry) => data.owned.includes(c.id);
    return filtered.sort((a, b) => {
      switch (data.companionSort) {
        case 'rarity-asc':
          return rankOf(a) - rankOf(b) || a.name.localeCompare(b.name);
        case 'name':
          return a.name.localeCompare(b.name);
        case 'recent':
          return collectedAt(b).localeCompare(collectedAt(a)) || a.name.localeCompare(b.name);
        case 'collected-first':
          return Number(owned(b)) - Number(owned(a)) || a.name.localeCompare(b.name);
        case 'locked-first':
          return Number(owned(a)) - Number(owned(b)) || rankOf(b) - rankOf(a);
        case 'rarity-desc':
        default:
          return rankOf(b) - rankOf(a) || a.name.localeCompare(b.name);
      }
    });
  }, [data.companionFilter, data.companionSort, data.collectedAt, data.owned]);

  const statusFor = useCallback(
    (entry: CompanionEntry): CompanionCardStatus => {
      if (data.equipped === entry.id) return 'equipped';
      if (data.owned.includes(entry.id)) return 'owned';
      const milestone = entry.obtain.find((o) => o.type === 'milestone');
      if (
        !data.claimed.includes(entry.id) &&
        milestone &&
        milestone.type === 'milestone' &&
        appState &&
        milestoneProgress(milestone.milestoneId, appState as AppState).complete
      ) {
        return 'ready';
      }
      return 'locked';
    },
    [appState, data.claimed, data.equipped, data.owned],
  );

  const isOwned = useCallback(
    (entry: CompanionEntry) => data.owned.includes(entry.id) || data.equipped === entry.id,
    [data.owned, data.equipped],
  );
  const ownedRows = useMemo(() => rows.filter(isOwned), [rows, isOwned]);
  const lockedRows = useMemo(() => rows.filter((c) => !isOwned(c)), [rows, isOwned]);

  const gridCols = windowWidth >= 520 ? 3 : 2;
  const gridGap = SPACING.md;
  const cardWidth = (Math.min(windowWidth, CONTENT_MAX_WIDTH) - 2 * SPACING.lg - (gridCols - 1) * gridGap) / gridCols;

  const detailCompanion = detailId ? getCatalogCompanion(detailId) ?? null : null;

  const renderGrid = (entries: CompanionEntry[]) => (
    <View style={[styles.grid, { gap: gridGap }]}>
      {entries.map((companion) => (
        <CompanionCard
          key={companion.id}
          companion={companion}
          status={statusFor(companion)}
          width={cardWidth}
          onPress={() => setDetailId(companion.id)}
        />
      ))}
    </View>
  );

  const sectionHeader = (label: string, count: number, withSortButton: boolean) => (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: C.navy }]} accessibilityRole="header">
        {label} · {count}
      </Text>
      {withSortButton ? (
        <Pressable
          onPress={() => setFilterOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Sort and filter companions"
          style={({ pressed }) => [
            styles.filterButton,
            pressed && styles.pressed,
            { backgroundColor: C.surface, borderColor: C.outline },
          ]}
        >
          <Ionicons name="options" size={13} color={C.navy} />
          <Text style={[styles.filterButtonText, { color: C.navy }]}>Sort / Filter</Text>
          {data.companionFilter !== 'all' ? <View style={styles.activeDot} /> : null}
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top, backgroundColor: C.background }]}>
        {/* Header row */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close collection, back to the room"
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
          >
            <Ionicons name="chevron-back" size={20} color={C.navy} />
          </Pressable>
          <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
            Collection
          </Text>
          <View style={[styles.countPill, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
            <Ionicons name="heart" size={10} color={C.navy} />
            <Text style={[styles.countText, { color: C.navy }]}>
              {collected}/{COMPANION_CATALOG.length}
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.sections}>
            {rows.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="funnel" size={26} color={C.textMuted} />
                <Text style={[styles.emptyTitle, { color: C.navy }]}>No companions match</Text>
                <Pressable
                  onPress={() => onChangePrefs(data.companionSort, 'all')}
                  accessibilityRole="button"
                  accessibilityLabel="Clear filters"
                  style={({ pressed }) => [styles.clearButton, pressed && styles.pressed, { backgroundColor: C.surface, borderColor: C.outline }]}
                >
                  <Text style={[styles.clearText, { color: C.navy }]}>Clear filters</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {sectionHeader('Owned', ownedRows.length, true)}
                {ownedRows.length ? renderGrid(ownedRows) : null}
                {sectionHeader('Locked', lockedRows.length, ownedRows.length === 0)}
                {lockedRows.length ? renderGrid(lockedRows) : null}
              </>
            )}
          </View>
        </ScrollView>

        <CompanionFilterSheet
          visible={filterOpen}
          onClose={() => setFilterOpen(false)}
          sort={data.companionSort}
          filter={data.companionFilter}
          onChange={onChangePrefs}
        />
        <CompanionDetailModal
          companionId={detailId}
          visible={detailCompanion !== null}
          onClose={() => setDetailId(null)}
          onGoToChests={() => {
            setDetailId(null);
            onClose();
            router.navigate('/market');
          }}
        />
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.sm,
      minHeight: 52,
    },
    back: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      flex: 1,
    },
    countPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    countText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    content: {
      paddingBottom: 32,
    },
    sections: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
    },
    sectionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.sm,
      minHeight: 44,
    },
    sectionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    filterButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      minHeight: 36,
    },
    filterButtonText: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    activeDot: {
      width: 7,
      height: 7,
      borderRadius: 999,
      backgroundColor: C.primary,
    },
    grid: {
      width: '100%',
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingBottom: 4,
    },
    emptyState: {
      width: '100%',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: 24,
      borderStyle: 'dashed',
      borderColor: C.outline,
      backgroundColor: C.lockedBg,
      padding: SPACING.xl,
      marginTop: SPACING.lg,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    clearButton: {
      borderWidth: 2,
      borderRadius: 999,
      paddingHorizontal: 16,
      minHeight: 44,
      justifyContent: 'center',
    },
    clearText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
