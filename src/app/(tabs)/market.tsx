import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GamesActionTile } from '@/components/games/GamesActionTile';
import { ProfileSheet } from '@/components/games/ProfileSheet';
import { AvatarButton } from '@/components/market/AvatarButton';
import { ChestsModal } from '@/components/market/ChestsModal';
import { CollectionModal } from '@/components/market/CollectionModal';
import { CompanionMarketModal } from '@/components/market/CompanionMarketModal';
import { CourseUnlocksModal } from '@/components/market/CourseUnlocksModal';
import { HowToEarnSheet } from '@/components/market/MarketInfoSheets';
import { InkbitsAmount } from '@/components/market/InkbitsAmount';
import { WalletCard } from '@/components/market/WalletCard';
import { SkeletonTile } from '@/components/market/SkeletonTile';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAppState } from '@/state/AppStateProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { inkbitsA11yLabel } from '@/features/market/economy/currency';

/** Max content width so the hub stays centered on wide screens (matches Games). */
const CONTENT_MAX_WIDTH = 560;

/**
 * Market tab hub: title row (Prototype pill, wallet pill, profile avatar),
 * one compact wallet card and four uniform action tiles (Chests, Companion
 * Market, Course Unlocks, My Collection). Everything else lives in modals on
 * the shared BottomSheet shell. PROTOTYPE: wallet, inventory and purchases
 * are local-only demo state (see src/features/market/).
 */
export default function MarketScreen() {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { profile } = useAuth();
  const { state: appState } = useAppState();
  const { ready, data, actions } = useMarketStore();

  // --- Modals -----------------------------------------------------------
  const [chestsOpen, setChestsOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [unlocksOpen, setUnlocksOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [earnOpen, setEarnOpen] = useState(false);

  const displayName = profile?.display_name ?? 'Guest';

  // Cross-modal CTA from Collection/Sell empty states: switch to Chests.
  const openChests = useCallback(() => {
    setCollectionOpen(false);
    setMarketOpen(false);
    setChestsOpen(true);
  }, []);

  const closeMarket = useCallback(() => {
    setMarketOpen(false);
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 0 - Title row: title + Prototype pill | wallet pill + profile avatar */}
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <View style={styles.titleLine}>
                <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
                  Market
                </Text>
                <View
                  style={[styles.prototypePill, { backgroundColor: C.yellow, borderColor: C.outline }]}
                  accessibilityLabel="Prototype - nothing here is real yet"
                >
                  <Ionicons name="flask" size={10} color={C.navy} />
                  <Text style={[styles.prototypeText, { color: C.navy }]}>Prototype</Text>
                </View>
              </View>
              <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>
                Spend Inkbits on companions and courses.
              </Text>
            </View>
            {ready ? (
              <View
                style={[styles.walletPill, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}
                accessibilityLabel={`Wallet: ${inkbitsA11yLabel(data.balance)}`}
              >
                <InkbitsAmount value={data.balance} variant="inline" compact />
              </View>
            ) : (
              <View style={[styles.walletPill, styles.walletSkeleton, { backgroundColor: C.lockedBg, borderColor: C.outline }]} />
            )}
            <AvatarButton
              displayName={displayName}
              companionId={appState?.selectedCompanion ?? null}
              onPress={() => setProfileOpen(true)}
            />
          </View>
        </View>

        {/* 1 - Wallet card (ONE compact card) */}
        <View style={styles.walletWrap}>
          {ready ? (
            <WalletCard balance={data.balance} onHowToEarn={() => setEarnOpen(true)} />
          ) : (
            <View
              style={[styles.walletSkeletonCard, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
              accessibilityLabel="Loading wallet"
            />
          )}
        </View>

        {/* 2 - Action tiles */}
        <View style={styles.tiles}>
          {ready ? (
            <>
              <GamesActionTile
                label="Chests"
                description="Open chests for companions."
                icon="gift"
                tint={C.yellow}
                onPress={() => setChestsOpen(true)}
              />
              <GamesActionTile
                label="Companion Market"
                description="Buy and sell companions."
                icon="paw"
                tint={C.lavender}
                onPress={() => setMarketOpen(true)}
              />
              <GamesActionTile
                label="Course Unlocks"
                description="Unlock advanced courses."
                icon="school"
                tint={C.mint}
                onPress={() => setUnlocksOpen(true)}
              />
              <GamesActionTile
                label="My Collection"
                description="Your companions and items."
                icon="heart"
                tint={C.coral}
                countPill={`${data.owned.length} owned`}
                onPress={() => setCollectionOpen(true)}
              />
            </>
          ) : (
            <>
              <SkeletonTile />
              <SkeletonTile />
              <SkeletonTile />
              <SkeletonTile />
            </>
          )}
        </View>

        {/* Dev-only demo reset (hidden in production builds) */}
        {__DEV__ ? (
          <Pressable
            onPress={() => actions.resetDemo()}
            accessibilityRole="button"
            accessibilityLabel="Reset demo market data"
            style={({ pressed }) => [styles.devReset, pressed && styles.pressed]}
          >
            <Text style={[styles.devResetText, { color: C.textFaint }]}>Reset demo data (dev only)</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Modals (shared BottomSheet shell, above the bottom nav) */}
      <ChestsModal visible={chestsOpen} onClose={() => setChestsOpen(false)} />
      <CompanionMarketModal
        visible={marketOpen}
        onClose={closeMarket}
        onGoToChests={openChests}
      />
      <CourseUnlocksModal visible={unlocksOpen} onClose={() => setUnlocksOpen(false)} />
      <CollectionModal visible={collectionOpen} onClose={() => setCollectionOpen(false)} onGoToChests={openChests} />
      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <HowToEarnSheet visible={earnOpen} onClose={() => setEarnOpen(false)} />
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
      opacity: 0.9,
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
    },
    screenTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    prototypePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: 999,
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    prototypeText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    screenSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 1,
    },
    walletPill: {
      borderWidth: 2,
      borderRadius: 999,
      paddingHorizontal: 4,
      paddingVertical: 2,
      minHeight: 40,
      justifyContent: 'center',
    },
    walletSkeleton: {
      width: 96,
      height: 40,
    },
    walletWrap: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
    },
    walletSkeletonCard: {
      borderWidth: 2,
      borderRadius: 24,
      height: 118,
    },
    tiles: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      gap: SPACING.lg,
    },
    devReset: {
      alignSelf: 'center',
      marginTop: SPACING.lg,
      padding: SPACING.md,
      minHeight: 44,
      justifyContent: 'center',
    },
    devResetText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      textDecorationLine: 'underline',
    },
  });
