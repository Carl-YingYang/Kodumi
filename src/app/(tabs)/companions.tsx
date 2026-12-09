import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileSheet } from '@/components/games/ProfileSheet';
import { ProfileButton } from '@/components/games/ProfileButton';
import { CompanionCard, type CompanionCardStatus } from '@/components/companions/CompanionCard';
import { CompanionDetailModal } from '@/components/companions/CompanionDetailModal';
import { CompanionHeroCard } from '@/components/companions/CompanionHeroCard';
import { CompanionSortMenu } from '@/components/companions/CompanionSortMenu';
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
 * Companion tab: collection hub for the 20-companion catalog. Hero card with
 * the equipped friend's interactive stage, tidy sort/filter row, a uniform
 * 2-column grid (locked companions are black silhouettes that still show
 * rarity/status), and a full detail modal on the shared BottomSheet shell.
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

  // --- Grid metrics (2 columns; 3 on wide screens like the old roster) ------
  const gridCols = windowWidth >= 520 ? 3 : 2;
  const gridGap = SPACING.md;
  const cardWidth = (Math.min(windowWidth, CONTENT_MAX_WIDTH) - 2 * SPACING.lg - (gridCols - 1) * gridGap) / gridCols;

  const detailCompanion = detailId ? getCatalogCompanion(detailId) ?? null : null;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 0 - Title row: title + collected pill | profile button */}
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <View style={styles.titleLine}>
                <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
                  Companions
                </Text>
                <View
                  style={[styles.countPill, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}
                  accessibilityLabel={`Collected ${collected} of ${COMPANION_CATALOG.length}`}
                >
                  <Ionicons name="heart" size={10} color={C.navy} />
                  <Text style={[styles.countText, { color: C.navy }]}>
                    Collected {collected}/{COMPANION_CATALOG.length}
                  </Text>
                </View>
              </View>
              <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>
                Meet, pet and equip your pixel friends.
              </Text>
            </View>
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
            {/* 1 - Hero card (equipped companion, defaults to Kodumi) */}
            <View style={styles.heroWrap}>
              <CompanionHeroCard equippedId={data.equipped} />
            </View>

            {/* 2 - Sort + rarity filter (persisted) */}
            <CompanionSortMenu sort={data.companionSort} filter={data.companionFilter} onChange={onChangePrefs} />

            {/* 3 - Uniform grid */}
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
              <View style={[styles.grid, { gap: gridGap }]}>
                {rows.map((companion) => (
                  <CompanionCard
                    key={companion.id}
                    companion={companion}
                    status={statusFor(companion)}
                    width={cardWidth}
                    onPress={() => setDetailId(companion.id)}
                  />
                ))}
              </View>
            )}

            {/* Dev-only: Sprite Lab for QA (never reachable in production) */}
            {__DEV__ ? (
              <Pressable
                onPress={() => router.push('/sprite-lab')}
                accessibilityRole="button"
                accessibilityLabel="Open sprite lab (dev only)"
                style={({ pressed }) => [styles.devLink, pressed && styles.pressed]}
              >
                <Ionicons name="construct" size={13} color={C.textFaint} />
                <Text style={[styles.devLinkText, { color: C.textFaint }]}>Sprite Lab (dev only)</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <View
              style={[styles.heroSkeleton, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
              accessibilityLabel="Loading companions"
            />
            <View style={[styles.grid, { gap: gridGap }]}>
              {COMPANION_CATALOG.slice(0, 6).map((companion) => (
                <View
                  key={companion.id}
                  style={[styles.cardSkeleton, { backgroundColor: C.lockedBg, borderColor: C.outline, width: cardWidth }]}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>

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
    titleText: {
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
    screenSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 1,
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
    grid: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      flexDirection: 'row',
      flexWrap: 'wrap',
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
    devLink: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: SPACING.lg,
      padding: SPACING.md,
      minHeight: 44,
    },
    devLinkText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      textDecorationLine: 'underline',
    },
  });
