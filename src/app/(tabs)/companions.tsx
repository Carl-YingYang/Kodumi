import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileSheet } from '@/components/games/ProfileSheet';
import { ProfileButton } from '@/components/games/ProfileButton';
import { CompanionCard, type CompanionCardStatus } from '@/components/companions/CompanionCard';
import { CompanionDetailModal } from '@/components/companions/CompanionDetailModal';
import { CompanionFilterSheet } from '@/components/companions/CompanionFilterSheet';
import { CompanionHeroCard } from '@/components/companions/CompanionHeroCard';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { useAuth } from '@/state/AuthProvider';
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

/** Max content width so the hub stays centered on wide screens (matches Games/Market). */
const CONTENT_MAX_WIDTH = 560;

/**
 * Companion tab, decluttered:
 *  1. Title row — title + "3/20" count pill + sound toggle + profile button.
 *  2. ONE clean hero (equipped companion, no buttons — interactions live on
 *     the stage; tapping the name opens the detail view).
 *  3. COLLECTION split into "Owned · N" and "Locked · N" (no filter chips on
 *     the screen; one compact Sort / Filter button opens the wrapping sheet).
 *  4. Uniform cards with a single corner status icon — the equipped companion
 *     STAYS in the Owned list, highlighted, so nothing looks duplicated.
 * Counts and statuses are REAL: they come from the local market store and the
 * existing progress data.
 */
export default function CompanionsScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width: windowWidth } = useWindowDimensions();
  const { profile } = useAuth();
  const { state: appState } = useAppState();
  const { ready, data, actions } = useMarketStore();
  const { prefs: audioPrefs, updatePrefs } = useAudio();
  const voiceEnabled = audioPrefs.companionVoiceEnabled;

  const [detailId, setDetailId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);

  const displayName = profile?.display_name ?? 'Guest';
  const collected = data.owned.length;

  // --- Filtering + sorting (persisted per user/guest via the market store) --
  const onChangePrefs = useCallback(
    (sort: CompanionSort, filter: CompanionFilter) => {
      actions.setCompanionPrefs(sort, filter);
    },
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

  // --- Collection split: the equipped companion stays in Owned (highlighted),
  //     so the hero and the grid never look like duplicates. Locked section
  //     also holds "reward ready" companions (not owned yet, gift chip). ---
  const isOwned = useCallback(
    (entry: CompanionEntry) => data.owned.includes(entry.id) || data.equipped === entry.id,
    [data.owned, data.equipped],
  );
  const ownedRows = useMemo(() => rows.filter(isOwned), [rows, isOwned]);
  const lockedRows = useMemo(() => rows.filter((c) => !isOwned(c)), [rows, isOwned]);

  // --- Grid metrics (2 columns; 3 on wide screens like the old roster) ------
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
          {data.companionFilter !== 'all' ? (
            <View style={styles.activeDot} accessibilityLabel="Rarity filter active" />
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 0 - Title row: title + count pill | sound toggle | profile button */}
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <Pressable
              onLongPress={() => {
                if (__DEV__) router.push('/sprite-lab');
              }}
              accessibilityRole="header"
              accessibilityLabel={`Companions, collected ${collected} of ${COMPANION_CATALOG.length}`}
              style={styles.titleTouch}
            >
              <View style={styles.titleLine}>
                <Text style={[styles.screenTitle, { color: C.navy }]}>Companions</Text>
                <View
                  style={[styles.countPill, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}
                >
                  <Ionicons name="heart" size={10} color={C.navy} />
                  <Text style={[styles.countText, { color: C.navy }]}>
                    {collected}/{COMPANION_CATALOG.length}
                  </Text>
                </View>
              </View>
            </Pressable>
            <Pressable
              onPress={() => updatePrefs({ companionVoiceEnabled: !voiceEnabled })}
              accessibilityRole="button"
              accessibilityLabel="Toggle companion sounds"
              accessibilityState={{ checked: voiceEnabled }}
              hitSlop={4}
              style={({ pressed }) => [
                styles.voiceToggle,
                pressed && styles.pressed,
                { backgroundColor: C.surface, borderColor: C.outline },
              ]}
            >
              <Ionicons name={voiceEnabled ? 'volume-high' : 'volume-mute'} size={18} color={C.navy} />
            </Pressable>
            <ProfileButton
              displayName={displayName}
              onPress={() => setProfileOpen(true)}
            />
          </View>
        </View>

        {ready ? (
          <>
            {/* 1 - Hero card (equipped companion, no buttons) */}
            <View style={styles.heroWrap}>
              <CompanionHeroCard equippedId={data.equipped} onOpenDetail={setDetailId} />
            </View>

            {/* 2 - COLLECTION: Owned first, then Locked. No filter chips on
                the screen — one compact Sort / Filter button instead. */}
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
              <View style={styles.sections}>
                {sectionHeader('Owned', ownedRows.length, true)}
                {ownedRows.length ? renderGrid(ownedRows) : null}
                {sectionHeader('Locked', lockedRows.length, ownedRows.length === 0)}
                {lockedRows.length ? renderGrid(lockedRows) : null}
              </View>
            )}
          </>
        ) : (
          <>
            <View
              style={[styles.heroSkeleton, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
              accessibilityLabel="Loading companions"
            />
            <View style={styles.sections}>
              <View style={[styles.grid, { gap: gridGap, paddingTop: SPACING.lg }]}>
                {COMPANION_CATALOG.slice(0, 6).map((companion) => (
                  <View
                    key={companion.id}
                    style={[styles.cardSkeleton, { backgroundColor: C.lockedBg, borderColor: C.outline, width: cardWidth }]}
                  />
                ))}
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {/* Sort / Filter sheet (wrapping chips — nothing clips) */}
      <CompanionFilterSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        sort={data.companionSort}
        filter={data.companionFilter}
        onChange={onChangePrefs}
      />

      {/* Detail modal on the shared shell */}
      <CompanionDetailModal
        companionId={detailId}
        visible={detailCompanion !== null}
        onClose={() => setDetailId(null)}
        onGoToChests={() => {
          setDetailId(null);
          router.navigate('/market');
        }}
      />
      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingBottom: 160,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    titleBlock: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    titleTouch: {
      flex: 1,
      minWidth: 0,
    },
    titleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    screenTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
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
    voiceToggle: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    heroWrap: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
    },
    heroSkeleton: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      marginHorizontal: SPACING.lg,
      height: 300,
      borderWidth: 2,
      borderRadius: 24,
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
    cardSkeleton: {
      height: 172,
      borderWidth: 2,
      borderRadius: 18,
      marginBottom: SPACING.md,
    },
    emptyState: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      marginHorizontal: SPACING.lg,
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
