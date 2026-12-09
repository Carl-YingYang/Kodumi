import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoInput } from '@/components/ui/NeoInput';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from './CurrencyIcon';
import { CompanionArt } from './CompanionArt';
import { RarityBadge, RarityText } from './RarityBadge';
import {
  SheetHeader,
  RarityGuideSheet,
  HowSellingWorksSheet,
} from './MarketInfoSheets';
import { useMarketStore } from '@/features/market/marketStore';
import { MARKET_LISTINGS, type MarketListing } from '@/features/market/mock/listings';
import {
  getCatalogCompanion,
  RARITY_LABELS,
  RARITY_ORDER,
  type CompanionEntry,
  type Rarity,
} from '@/features/companions/catalog';
import { perkLine, effectiveMarketTaxRate } from '@/features/companions/power';
import { MARKET_TAX_RATE } from '@/features/market/economy/constants';
import { formatInkbits, inkbitsA11yLabel } from '@/features/market/economy/currency';
import { marketStats, suggestedListingPrice, listingFloor, listingCeiling } from '@/features/market/economy/pricing';
import { listingBreakdown, quickSellPayout, validateListingPrice } from '@/features/market/economy/trade';

type Tab = 'buy' | 'sell';
type Sort = 'price-asc' | 'price-desc' | 'rarity';

/**
 * Small pill marking an economy figure as SIMULATED (demand/supply come from
 * the deterministic local pricing model, not real players - see
 * economy/pricing.ts). Matches the existing chip/badge styles.
 */
function SimulatedChip({ styles, C }: PanelStyles) {
  return (
    <View style={[styles.simChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
      <Ionicons name="flask" size={9} color={C.navy} />
      <Text style={[styles.simChipText, { color: C.navy }]}>Simulated</Text>
    </View>
  );
}

/**
 * Companion Market modal: Buy tab (search, rarity filter, sort, listing
 * detail + confirm) and Sell tab (quick sell vs listing with the 10% tax
 * breakdown, price bands, cancel listing). Equipped companions cannot be
 * sold until unequipped. Prototype: listings have no buyers; the prototype
 * never fakes sales.
 */
export function CompanionMarketModal({
  visible,
  onClose,
  onGoToChests,
}: {
  visible: boolean;
  onClose: () => void;
  /** Empty-sell-state CTA: opens the Chests modal (parent switches). */
  onGoToChests: () => void;
}) {
  const { data, actions } = useMarketStore();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [tab, setTab] = useState<Tab>('buy');
  const [search, setSearch] = useState('');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const [sort, setSort] = useState<Sort>('price-asc');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [sellId, setSellId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sellingInfoOpen, setSellingInfoOpen] = useState(false);
  const [buyError, setBuyError] = useState<string | null>(null);
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);

  // Nested-sheet guard: while a confirm/guide sheet is on top, Esc/back must
  // close THAT sheet first, not a level underneath it.
  const nestedOpenRef = useRef(false);

  const buyListing = detailId ? MARKET_LISTINGS.find((l) => l.id === detailId) ?? null : null;
  const buyCompanion = buyListing ? getCatalogCompanion(buyListing.companionId) ?? null : null;
  const sellCompanion = sellId ? getCatalogCompanion(sellId) ?? null : null;
  // Simulated market figures for the buy-detail view (pricing module).
  const detailStats = buyCompanion ? marketStats(buyCompanion.id) : null;

  const ownedSellable = useMemo(
    () =>
      data.owned
        .map((id) => getCatalogCompanion(id))
        .filter((c): c is CompanionEntry => Boolean(c))
        .sort(
          (a, b) =>
            RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) ||
            a.name.localeCompare(b.name),
        ),
    [data.owned],
  );

  const listings = useMemo(() => {
    const term = search.trim().toLowerCase();
    let rows = MARKET_LISTINGS.filter((l) => !data.purchasedListingIds.includes(l.id));
    if (rarityFilter !== 'all') rows = rows.filter((l) => getCatalogCompanion(l.companionId)?.rarity === rarityFilter);
    if (term) {
      rows = rows.filter((l) => {
        const companion = getCatalogCompanion(l.companionId);
        return Boolean(companion && companion.name.toLowerCase().includes(term));
      });
    }
    const rarityOf = (l: MarketListing) => RARITY_ORDER.indexOf(getCatalogCompanion(l.companionId)?.rarity ?? 'common');
    return [...rows].sort((a, b) => {
      if (sort === 'price-asc') return a.price - b.price;
      if (sort === 'price-desc') return b.price - a.price;
      return rarityOf(a) - rarityOf(b) || a.price - b.price;
    });
  }, [search, rarityFilter, sort, data.purchasedListingIds]);

  /** Esc / Android back closes one level at a time. Plain fn: the React
   *  compiler cannot memoize over render-derived values. */
  const handleStepBack = () => {
    if (nestedOpenRef.current) return; // top-most sheet handles its own close
    if (buyListing) {
      setDetailId(null);
      setBuyError(null);
    } else if (sellCompanion) {
      setSellId(null);
    } else {
      onClose();
    }
  };

  const closeAll = () => {
    onClose();
  };

  const detailAvailable = buyListing
    ? !data.owned.includes(buyListing.companionId)
      ? data.balance >= buyListing.price
        ? 'ok'
        : 'funds'
      : 'owned'
    : 'ok';

  return (
    <BottomSheet
      visible={visible}
      onClose={closeAll}
      onStepBack={handleStepBack}
      accessibilityLabel="Companion Market"
      nativeId="companion-market-modal"
    >
      <SheetHeader
        icon="paw"
        title="Companion Market"
        subtitle="Buy and sell companions"
        onClose={closeAll}
      />
      <View style={styles.headerButtons}>
        <Pressable
          onPress={() => {
            nestedOpenRef.current = true;
            setGuideOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open rarity guide"
          style={({ pressed }) => [styles.infoChip, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="star" size={12} color={C.navy} />
          <Text style={[styles.infoChipText, { color: C.navy }]}>Rarity guide</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            nestedOpenRef.current = true;
            setSellingInfoOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="How selling works"
          style={({ pressed }) => [styles.infoChip, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="information-circle" size={12} color={C.navy} />
          <Text style={[styles.infoChipText, { color: C.navy }]}>How selling works</Text>
        </Pressable>
      </View>

      {/* Segmented control */}
      <View style={[styles.segment, { borderColor: C.outline, backgroundColor: C.surface }]}>
        {(['buy', 'sell'] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              setTab(t);
              setDetailId(null);
              setSellId(null);
              setBuyError(null);
            }}
            accessibilityRole="tab"
            accessibilityLabel={t === 'buy' ? 'Buy companions' : 'Sell companions'}
            accessibilityState={{ selected: tab === t }}
            style={[styles.segmentItem, tab === t && { backgroundColor: C.primary, borderColor: C.outline }]}
          >
            <Ionicons name={t === 'buy' ? 'cart' : 'swap-horizontal'} size={14} color={tab === t ? C.onFill : C.textMuted} />
            <Text style={[styles.segmentText, { color: tab === t ? C.onFill : C.textMuted }]}>
              {t === 'buy' ? 'Buy' : 'Sell'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'buy' ? (
        <BuyPanel
          styles={styles}
          C={C}
          listings={listings}
          search={search}
          setSearch={setSearch}
          rarityFilter={rarityFilter}
          setRarityFilter={setRarityFilter}
          sort={sort}
          setSort={setSort}
          owned={data.owned}
          onSelect={(id) => {
            setBuyError(null);
            setDetailId(id);
          }}
        />
      ) : (
        <SellPanel
          styles={styles}
          C={C}
          owned={ownedSellable}
          equippedId={data.equipped}
          listings={data.listings}
          selected={sellCompanion}
          onSelect={(id) => setSellId(id)}
          onClearSelection={() => setSellId(null)}
          onQuickSell={(id) => actions.quickSell(id)}
          onList={(id, price) => actions.listCompanion(id, price)}
          onCancelListing={(listingId) => actions.cancelListing(listingId)}
          onGoToChests={onGoToChests}
        />
      )}

      {/* Detail view (in-modal, back arrow) */}
      {tab === 'buy' && buyListing && buyCompanion ? (
        <View style={styles.detailOverlay}>
          <View style={styles.detailHead}>
            <Pressable
              onPress={() => {
                setDetailId(null);
                setBuyError(null);
              }}
              accessibilityRole="button"
              accessibilityLabel="Back to listings"
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
            >
              <Ionicons name="arrow-back" size={18} color={C.navy} />
            </Pressable>
            <Text style={[styles.detailTitle, { color: C.navy }]} numberOfLines={1}>
              Listing
            </Text>
            <Pressable
              onPress={closeAll}
              accessibilityRole="button"
              accessibilityLabel="Close market"
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
            >
              <Ionicons name="close" size={18} color={C.navy} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.detailBody} showsVerticalScrollIndicator={false}>
            <View style={[styles.detailCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <CompanionArt companionId={buyCompanion.id} rarity={buyCompanion.rarity} size={104} />
              <Text style={[styles.detailName, { color: C.navy }]}>{buyCompanion.name}</Text>
              <RarityBadge rarity={buyCompanion.rarity} tone="solid" />
              <Text style={[styles.detailBlurb, { color: C.textMuted }]}>{buyCompanion.blurb}</Text>
              <View style={styles.detailMeta}>
                <Text style={[styles.metaLine, { color: C.navy }]}>Perk: {perkLine(buyCompanion.id)}</Text>
                <Text style={[styles.metaLine, { color: C.textMuted }]}>Seller: {buyListing.sellerLabel}</Text>
              </View>
              {/* Simulated market figures (pricing module). Labeled "Simulated". */}
              {detailStats ? (
                <View style={[styles.breakdown, styles.simBox, { borderColor: C.outline, backgroundColor: C.lockedBg }]}>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Reference price</Text>
                    <View style={styles.simValueRow}>
                      <Text style={[styles.breakdownValue, { color: C.navy }]}>{formatInkbits(detailStats.referencePrice)}</Text>
                      <SimulatedChip styles={styles} C={C} />
                    </View>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Supply</Text>
                    <Text style={[styles.breakdownValue, { color: C.navy }]}>{detailStats.supply} listing{detailStats.supply === 1 ? '' : 's'}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Demand</Text>
                    <View style={styles.simValueRow}>
                      <Text style={[styles.breakdownValue, { color: C.navy }]}>{detailStats.demandPercent}%</Text>
                      <SimulatedChip styles={styles} C={C} />
                    </View>
                  </View>
                </View>
              ) : null}
              <View style={styles.priceRow}>
                <CurrencyIcon size={20} />
                <Text style={[styles.priceBig, { color: C.navy }]} accessibilityLabel={inkbitsA11yLabel(buyListing.price)}>
                  {formatInkbits(buyListing.price)}
                </Text>
              </View>
              {detailAvailable !== 'ok' ? (
                <View style={[styles.reasonBox, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                  <Ionicons
                    name={detailAvailable === 'owned' ? 'checkmark-circle' : 'wallet'}
                    size={15}
                    color={detailAvailable === 'owned' ? C.success : C.danger}
                  />
                  <Text style={[styles.reasonText, { color: C.navy }]}>
                    {detailAvailable === 'owned'
                      ? 'Already in your collection - no duplicates via the market.'
                      : `Not enough Inkbits - you need ${formatInkbits(buyListing.price - data.balance)} more.`}
                  </Text>
                </View>
              ) : null}
              <NeoButton
                label={detailAvailable === 'ok' ? 'Buy companion' : detailAvailable === 'owned' ? 'Owned' : 'Not enough Inkbits'}
                icon="cart"
                fullWidth
                disabled={detailAvailable !== 'ok'}
                onPress={() => {
                  if (!buyListing) return;
                  nestedOpenRef.current = true;
                  setBuyError(null);
                  setConfirmBuyId(buyListing.id);
                }}
              />
            </View>
          </ScrollView>
        </View>
      ) : null}

      {/* Buy confirm sheet (top-most) */}
      <BuyConfirmSheet
        visible={confirmBuyId !== null}
        listing={MARKET_LISTINGS.find((l) => l.id === confirmBuyId) ?? null}
        balance={data.balance}
        onClose={() => {
          nestedOpenRef.current = false;
          setConfirmBuyId(null);
        }}
        onConfirm={() => {
          const listing = MARKET_LISTINGS.find((l) => l.id === confirmBuyId);
          if (!listing) {
            setConfirmBuyId(null);
            return;
          }
          const ok = actions.buyListing(listing.id, listing.companionId, listing.price);
          if (!ok) {
            setBuyError('Not enough Inkbits to complete this purchase.');
            setConfirmBuyId(null);
            return;
          }
          setConfirmBuyId(null);
          setDetailId(null);
        }}
        error={buyError}
      />

      <RarityGuideSheet
        visible={guideOpen}
        onClose={() => {
          nestedOpenRef.current = false;
          setGuideOpen(false);
        }}
      />
      <HowSellingWorksSheet
        visible={sellingInfoOpen}
        onClose={() => {
          nestedOpenRef.current = false;
          setSellingInfoOpen(false);
        }}
      />
    </BottomSheet>
  );
}

function BuyConfirmSheet({
  visible,
  listing,
  balance,
  onClose,
  onConfirm,
  error,
}: {
  visible: boolean;
  listing: MarketListing | null;
  balance: number;
  onClose: () => void;
  onConfirm: () => void;
  error: string | null;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const companion = listing ? getCatalogCompanion(listing.companionId) : null;
  if (!listing || !companion) return null;
  const after = balance - listing.price;
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Confirm purchase"
      nativeId="buy-confirm-sheet"
    >
      <SheetHeader icon="cart" title="Confirm purchase" onClose={onClose} />
      <View style={styles.confirmBody}>
        <View style={[styles.confirmRow, { borderColor: C.outline, backgroundColor: C.surface }]}>
          <CompanionArt companionId={companion.id} rarity={companion.rarity} size={56} />
          <View style={styles.confirmRowBody}>
            <Text style={[styles.confirmName, { color: C.navy }]}>{companion.name}</Text>
            <RarityText rarity={companion.rarity} />
          </View>
          <View style={styles.priceBox}>
            <CurrencyIcon size={16} />
            <Text style={[styles.priceText, { color: C.navy }]}>{formatInkbits(listing.price)}</Text>
          </View>
        </View>
        <View style={styles.breakdown}>
          <View style={styles.breakdownRow}>
            <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Your balance</Text>
            <Text style={[styles.breakdownValue, { color: C.navy }]}>{formatInkbits(balance)}</Text>
          </View>
          <View style={styles.breakdownRow}>
            <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>After purchase</Text>
            <Text style={[styles.breakdownValue, { color: C.navy }]}>{formatInkbits(after)}</Text>
          </View>
        </View>
        {error ? (
          <Text style={[styles.errorText, { color: C.danger }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <NeoButton label="Confirm purchase" icon="checkmark" fullWidth onPress={onConfirm} />
        <NeoButton label="Cancel" variant="secondary" fullWidth onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

interface PanelStyles {
  styles: ReturnType<typeof makeStyles>;
  C: Palette;
}

function BuyPanel({
  styles,
  C,
  listings,
  search,
  setSearch,
  rarityFilter,
  setRarityFilter,
  sort,
  setSort,
  owned,
  onSelect,
}: PanelStyles & {
  listings: MarketListing[];
  search: string;
  setSearch: (v: string) => void;
  rarityFilter: Rarity | 'all';
  setRarityFilter: (v: Rarity | 'all') => void;
  sort: Sort;
  setSort: (v: Sort) => void;
  owned: string[];
  onSelect: (listingId: string) => void;
}) {
  const hasFilters = search.trim() !== '' || rarityFilter !== 'all';
  return (
    <View style={styles.panel}>
      <NeoInput
        value={search}
        onChangeText={setSearch}
        placeholder="Search companions"
        accessibilityLabel="Search companions"
        autoCapitalize="none"
        autoComplete="off"
      />
      {/* Rarity filter chips - horizontal scroll, padded so nothing is cut off */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        <FilterChip
          styles={styles}
          C={C}
          label="All"
          selected={rarityFilter === 'all'}
          onPress={() => setRarityFilter('all')}
        />
        {RARITY_ORDER.map((rarity) => (
          <FilterChip
            key={rarity}
            styles={styles}
            C={C}
            label={RARITY_LABELS[rarity]}
            selected={rarityFilter === rarity}
            onPress={() => setRarityFilter(rarity)}
          />
        ))}
      </ScrollView>
      <View style={styles.sortRow}>
        {(
          [
            { id: 'price-asc', label: 'Price low' },
            { id: 'price-desc', label: 'Price high' },
            { id: 'rarity', label: 'Rarity' },
          ] as { id: Sort; label: string }[]
        ).map((option) => (
          <Pressable
            key={option.id}
            onPress={() => setSort(option.id)}
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${option.label}`}
            accessibilityState={{ selected: sort === option.id }}
            style={({ pressed }) => [
              styles.sortChip,
              pressed && styles.pressed,
              sort === option.id && { backgroundColor: C.primary, borderColor: C.outline },
            ]}
          >
            <Text style={[styles.sortText, { color: sort === option.id ? C.onFill : C.textMuted }]}>
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {listings.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="search" size={26} color={C.textMuted} />
          <Text style={[styles.emptyTitle, { color: C.navy }]}>No listings match</Text>
          <Text style={[styles.emptyBody, { color: C.textMuted }]}>Try another search or rarity.</Text>
          {hasFilters ? (
            <NeoButton
              label="Clear filters"
              variant="secondary"
              onPress={() => {
                setSearch('');
                setRarityFilter('all');
              }}
            />
          ) : null}
        </View>
      ) : (
        <ScrollView style={styles.listFill} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          {listings.map((listing) => {
            const companion = getCatalogCompanion(listing.companionId);
            if (!companion) return null;
            const isOwned = owned.includes(companion.id);
            return (
              <ListingCard
                key={listing.id}
                styles={styles}
                C={C}
                companion={companion}
                price={listing.price}
                sellerLabel={listing.sellerLabel}
                owned={isOwned}
                onPress={() => onSelect(listing.id)}
              />
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

function ListingCard({
  styles,
  C,
  companion,
  price,
  sellerLabel,
  owned,
  onPress,
}: PanelStyles & {
  companion: CompanionEntry;
  price: number;
  sellerLabel: string;
  owned: boolean;
  onPress: () => void;
}) {
  // Simulated market figures (pricing module) - shown with a "Simulated" chip.
  const stats = marketStats(companion.id);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${companion.name}, ${RARITY_LABELS[companion.rarity]}, ${formatInkbits(price)} Inkbits, seller ${sellerLabel}${owned ? ', already owned' : ''}`}
      style={({ pressed }) => [
        styles.listingRow,
        pressed && styles.pressed,
        { backgroundColor: C.surface, borderColor: C.outline },
      ]}
    >
      <CompanionArt companionId={companion.id} rarity={companion.rarity} size={56} />
      <View style={styles.listingBody}>
        <View style={styles.listingTitleRow}>
          <Text style={[styles.listingName, { color: C.navy }]} numberOfLines={1}>
            {companion.name}
          </Text>
          <RarityText rarity={companion.rarity} />
        </View>
        <Text style={[styles.listingPerk, { color: C.textMuted }]} numberOfLines={1}>
          {perkLine(companion.id)}
        </Text>
        {/* Simulated reference/demand figures from the pricing module. */}
        <View style={styles.listingMetaRow}>
          <Text style={[styles.simStatsText, { color: C.textMuted }]} numberOfLines={1}>
            Ref {formatInkbits(stats.referencePrice)} · Supply {stats.supply} · Demand {stats.demandPercent}%
          </Text>
          <SimulatedChip styles={styles} C={C} />
        </View>
        <View style={styles.listingMetaRow}>
          <Text style={[styles.sellerText, { color: C.textMuted }]}>{sellerLabel}</Text>
          {owned ? (
            <View style={[styles.ownedChip, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Ionicons name="checkmark" size={9} color={C.navy} />
              <Text style={[styles.ownedText, { color: C.navy }]}>Owned</Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.listingPrice}>
        <CurrencyIcon size={16} />
        <Text style={[styles.listingPriceText, { color: C.navy }]}>{formatInkbits(price)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.textMuted} />
    </Pressable>
  );
}

function SellPanel({
  styles,
  C,
  owned,
  equippedId,
  listings,
  selected,
  onSelect,
  onClearSelection,
  onQuickSell,
  onList,
  onCancelListing,
  onGoToChests,
}: PanelStyles & {
  owned: CompanionEntry[];
  equippedId: string | null;
  listings: { id: string; companionId: string; price: number; status: 'active' }[];
  selected: CompanionEntry | null;
  onSelect: (companionId: string) => void;
  onClearSelection: () => void;
  onQuickSell: (companionId: string) => number;
  onList: (companionId: string, price: number) => boolean;
  onCancelListing: (listingId: string) => boolean;
  onGoToChests: () => void;
}) {
  const [quickSellConfirm, setQuickSellConfirm] = useState<CompanionEntry | null>(null);
  const [listPrice, setListPrice] = useState('');
  const [listError, setListError] = useState<string | null>(null);

  // Derived guard rails + simulated figures from the pricing module.
  const floor = selected ? listingFloor(selected.id) : 0;
  const ceiling = selected ? listingCeiling(selected.id) : 0;
  const reference = selected ? suggestedListingPrice(selected.id) : 0;
  const stats = selected ? marketStats(selected.id) : null;
  const priceValue = parseInt(listPrice, 10);
  const validation = selected
    ? validateListingPrice(selected.id, Number.isFinite(priceValue) ? priceValue : 0)
    : null;
  const effectiveTax = effectiveMarketTaxRate(MARKET_TAX_RATE, equippedId);
  const breakdown = validation && validation.ok ? listingBreakdown(validation.clamped, effectiveTax) : null;

  // One line naming the equipped companion whose perk sets the market tax.
  const equippedEntry = equippedId ? getCatalogCompanion(equippedId) : undefined;
  const baseTaxPct = Math.round(MARKET_TAX_RATE * 100);
  const effectiveTaxPct = Math.round(effectiveTax * 100);
  const equippedTaxLine = equippedEntry
    ? effectiveTaxPct < baseTaxPct
      ? `Equipped: ${equippedEntry.name} — market tax ${baseTaxPct}%→${effectiveTaxPct}%`
      : `Equipped: ${equippedEntry.name}`
    : null;

  if (selected) {
    const payout = quickSellPayout(selected.id);
    const isEquipped = equippedId === selected.id;
    return (
      <ScrollView style={styles.listFill} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.sellHead, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <CompanionArt companionId={selected.id} rarity={selected.rarity} size={64} />
          <View style={styles.sellHeadBody}>
            <Text style={[styles.sellName, { color: C.navy }]} numberOfLines={1} ellipsizeMode="tail">
              {selected.name}
            </Text>
            <RarityBadge rarity={selected.rarity} />
          </View>
          <Pressable
            onPress={onClearSelection}
            accessibilityRole="button"
            accessibilityLabel="Back to collection"
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
          >
            <Ionicons name="arrow-back" size={18} color={C.navy} />
          </Pressable>
        </View>

        {equippedTaxLine ? (
          <Text style={[styles.equippedTaxLine, { color: C.textMuted }]}>{equippedTaxLine}</Text>
        ) : null}

        {isEquipped ? (
          <View style={[styles.reasonBox, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="heart" size={15} color={C.danger} />
            <Text style={[styles.reasonText, { color: C.navy }]}>
              This companion is equipped - unequip it in My Collection before selling.
            </Text>
          </View>
        ) : selected.bound ? (
          <View style={[styles.reasonBox, { backgroundColor: C.rarityMythicSoft, borderColor: C.rarityMythic }]}>
            <Ionicons name="lock-closed" size={15} color={C.navy} />
            <Text style={[styles.reasonText, { color: C.navy }]}>
              Account-bound: {selected.name} can&apos;t be sold or traded.
            </Text>
          </View>
        ) : (
          <>
            {/* Option 1: Quick Sell */}
            <Pressable
              onPress={() => setQuickSellConfirm(selected)}
              accessibilityRole="button"
              accessibilityLabel={`Quick sell ${selected.name} for ${formatInkbits(payout)} Inkbits`}
              style={({ pressed }) => [styles.sellOption, pressed && styles.pressed, { backgroundColor: C.surface, borderColor: C.outline }]}
            >
              <View style={styles.sellOptionHead}>
                <Ionicons name="flash" size={16} color={C.navy} />
                <Text style={[styles.sellOptionTitle, { color: C.navy }]}>Quick Sell</Text>
              </View>
              <Text style={[styles.sellOptionBody, { color: C.textMuted }]}>
                Instant to the shop. No tax.
              </Text>
              <View style={styles.priceRow}>
                <CurrencyIcon size={16} />
                <Text style={[styles.priceText, { color: C.navy }]}>{formatInkbits(payout)}</Text>
              </View>
            </Pressable>

            {/* Option 2: List on Market */}
            <View style={[styles.sellOption, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <View style={styles.sellOptionHead}>
                <Ionicons name="pricetag" size={16} color={C.navy} />
                <Text style={[styles.sellOptionTitle, { color: C.navy }]}>List on Market</Text>
              </View>
              {stats ? (
                <View style={[styles.breakdown, styles.simBox, { borderColor: C.outline, backgroundColor: C.lockedBg }]}>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Reference</Text>
                    <View style={styles.simValueRow}>
                      <Text style={[styles.breakdownValue, { color: C.navy }]}>{formatInkbits(stats.referencePrice)}</Text>
                      <SimulatedChip styles={styles} C={C} />
                    </View>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Market range</Text>
                    <Text style={[styles.breakdownValue, { color: C.navy }]}>
                      {formatInkbits(floor)} - {formatInkbits(ceiling)}
                    </Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Supply</Text>
                    <Text style={[styles.breakdownValue, { color: C.navy }]}>{stats.supply} listing{stats.supply === 1 ? '' : 's'}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Demand</Text>
                    <View style={styles.simValueRow}>
                      <Text style={[styles.breakdownValue, { color: C.navy }]}>{stats.demandPercent}%</Text>
                      <SimulatedChip styles={styles} C={C} />
                    </View>
                  </View>
                </View>
              ) : null}
              <View style={styles.suggestRow}>
                <NeoButton
                  label={`Suggested: ${formatInkbits(reference)}`}
                  icon="sparkles"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setListPrice(String(reference));
                    setListError(null);
                  }}
                />
                <Text style={[styles.suggestHint, { color: C.textFaint }]} numberOfLines={1}>
                  Sells at ~{formatInkbits(listingBreakdown(reference, effectiveTax).youReceive)} after tax
                </Text>
              </View>
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => {
                    const current = Number.isFinite(priceValue) ? priceValue : floor;
                    setListPrice(String(Math.max(floor, current - 10)));
                    setListError(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease price by 10"
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.lockedBg }]}
                >
                  <Ionicons name="remove" size={16} color={C.navy} />
                </Pressable>
                <View style={styles.stepperInput}>
                  <NeoInput
                    value={listPrice}
                    onChangeText={(text) => {
                      setListPrice(text.replace(/[^0-9]/g, ''));
                      setListError(null);
                    }}
                    placeholder={String(floor)}
                    keyboardType="number-pad"
                    accessibilityLabel={`Listing price in Inkbits, allowed range ${formatInkbits(floor)} to ${formatInkbits(ceiling)}`}
                    invalid={Boolean(validation && !validation.ok && listPrice !== '')}
                  />
                </View>
                <Pressable
                  onPress={() => {
                    const current = Number.isFinite(priceValue) ? priceValue : floor;
                    setListPrice(String(Math.min(ceiling, current + 10)));
                    setListError(null);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase price by 10"
                  style={({ pressed }) => [styles.stepperButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.lockedBg }]}
                >
                  <Ionicons name="add" size={16} color={C.navy} />
                </Pressable>
              </View>
              {validation && !validation.ok && listPrice !== '' ? (
                <Text style={[styles.errorText, { color: C.danger }]} accessibilityLiveRegion="polite">
                  {validation.reason}
                </Text>
              ) : null}
              {validation?.capped ? (
                <Text style={[styles.cappedText, { color: C.textMuted }]} accessibilityLiveRegion="polite">
                  Capped to the market maximum of {formatInkbits(ceiling)} on submit.
                </Text>
              ) : null}
              {listError && (!validation || validation.ok) ? (
                <Text style={[styles.errorText, { color: C.danger }]} accessibilityLiveRegion="polite">
                  {listError}
                </Text>
              ) : null}
              {breakdown ? (
                <View style={styles.breakdown}>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Price</Text>
                    <Text style={[styles.breakdownValue, { color: C.navy }]}>{formatInkbits(breakdown.price)}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.textMuted }]}>Tax ({Math.round(effectiveTax * 100)}%)</Text>
                    <Text style={[styles.breakdownValue, { color: C.danger }]}>{formatInkbits(breakdown.tax)}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={[styles.breakdownLabel, { color: C.navy }]}>You receive</Text>
                    <Text style={[styles.breakdownValueStrong, { color: C.success }]}>{formatInkbits(breakdown.youReceive)}</Text>
                  </View>
                </View>
              ) : null}
              <NeoButton
                label="Confirm listing"
                icon="pricetag"
                fullWidth
                disabled={!validation?.ok}
                onPress={() => {
                  if (!validation?.ok || !selected) return;
                  const ok = onList(selected.id, validation.clamped);
                  if (!ok) {
                    setListError('Could not create the listing. Try again.');
                    return;
                  }
                  setListPrice('');
                  onClearSelection();
                }}
              />
            </View>
          </>
        )}

        {/* Quick sell confirm */}
        <ConfirmDialog
          visible={quickSellConfirm !== null}
          title="Quick Sell?"
          message={
            quickSellConfirm
              ? `Sell ${quickSellConfirm.name} to the shop for ${formatInkbits(quickSellPayout(quickSellConfirm.id))} Inkbits? Instant and tax-free. This cannot be undone.`
              : ''
          }
          confirmLabel="Sell it"
          cancelLabel="Keep"
          onConfirm={() => {
            if (quickSellConfirm) onQuickSell(quickSellConfirm.id);
            setQuickSellConfirm(null);
            onClearSelection();
          }}
          onCancel={() => setQuickSellConfirm(null)}
        />
      </ScrollView>
    );
  }

  // Selection list
  return (
    <View style={styles.panel}>
      {listings.length > 0 ? (
        <View style={styles.listingsBlock}>
          <Text style={[styles.listingsTitle, { color: C.navy }]}>Your listings</Text>
          {listings.map((listing) => {
            const companion = getCatalogCompanion(listing.companionId);
            if (!companion) return null;
            return (
              <View key={listing.id} style={[styles.listingRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <CompanionArt companionId={companion.id} rarity={companion.rarity} size={48} />
                <View style={styles.listingBody}>
                  <View style={styles.listingTitleRow}>
                    <Text style={[styles.listingName, { color: C.navy }]} numberOfLines={1}>
                      {companion.name}
                    </Text>
                    <View style={[styles.listedChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                      <Text style={[styles.ownedText, { color: C.navy }]}>Listed</Text>
                    </View>
                  </View>
                  <View style={styles.listingPrice}>
                    <CurrencyIcon size={16} />
                    <Text style={[styles.listingPriceText, { color: C.navy }]}>{formatInkbits(listing.price)}</Text>
                  </View>
                </View>
                <NeoButton label="Cancel" size="sm" variant="coral" onPress={() => onCancelListing(listing.id)} />
              </View>
            );
          })}
          <Text style={[styles.listingsHint, { color: C.textFaint }]}>
            The prototype has no buyers yet - your listing simply stays active.
          </Text>
        </View>
      ) : null}

      {owned.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="heart-dislike" size={26} color={C.textMuted} />
          <Text style={[styles.emptyTitle, { color: C.navy }]}>No companions to sell yet</Text>
          <Text style={[styles.emptyBody, { color: C.textMuted }]}>Open chests to meet companions first.</Text>
          <NeoButton label="Open Chests" icon="gift" onPress={onGoToChests} />
        </View>
      ) : (
        <ScrollView style={styles.listFill} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          {equippedTaxLine ? (
            <Text style={[styles.equippedTaxLine, { color: C.textMuted }]}>{equippedTaxLine}</Text>
          ) : null}
          {owned.map((companion) => {
            const isEquipped = equippedId === companion.id;
            return (
              <Pressable
                key={companion.id}
                onPress={() => onSelect(companion.id)}
                accessibilityRole="button"
                accessibilityLabel={`Sell ${companion.name}, ${RARITY_LABELS[companion.rarity]}${isEquipped ? ', equipped' : ''}${companion.bound ? ', account-bound' : ''}`}
                style={({ pressed }) => [
                  styles.listingRow,
                  pressed && styles.pressed,
                  { backgroundColor: C.surface, borderColor: C.outline },
                ]}
              >
                <CompanionArt companionId={companion.id} rarity={companion.rarity} size={56} />
                <View style={styles.listingBody}>
                  <View style={styles.listingTitleRow}>
                    <Text style={[styles.listingName, { color: C.navy }]} numberOfLines={1}>
                      {companion.name}
                    </Text>
                    <RarityText rarity={companion.rarity} />
                  </View>
                  {isEquipped ? (
                    <Text style={[styles.equippedHint, { color: C.danger }]}>Equipped - unequip first</Text>
                  ) : companion.bound ? (
                    <Text style={[styles.equippedHint, { color: C.rarityMythic }]} numberOfLines={1}>
                      Account-bound - can&apos;t be sold
                    </Text>
                  ) : (
                    <Text style={[styles.listingPerk, { color: C.textMuted }]} numberOfLines={1}>
                      Quick sell: {formatInkbits(quickSellPayout(companion.id))} Ink
                    </Text>
                  )}
                </View>
                <Ionicons name="chevron-forward" size={18} color={C.textMuted} />
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

function FilterChip({
  styles,
  C,
  label,
  selected,
  onPress,
}: PanelStyles & {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Filter by ${label}`}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.filterChip,
        pressed && styles.pressed,
        selected
          ? { backgroundColor: C.primary, borderColor: C.outline }
          : { backgroundColor: C.surface, borderColor: C.outline },
      ]}
    >
      <Text style={[styles.filterChipText, { color: selected ? C.onFill : C.navy }]}>{label}</Text>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    headerButtons: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      paddingBottom: SPACING.md,
    },
    infoChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 5,
      minHeight: 30,
    },
    infoChipText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    segment: {
      flexDirection: 'row',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: 3,
      gap: 3,
      marginBottom: SPACING.md,
    },
    segmentItem: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 2,
      borderColor: 'transparent',
      borderRadius: RADIUS.sm,
      paddingVertical: 9,
      minHeight: 40,
    },
    segmentText: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    panel: {
      flex: 1,
      minHeight: 0,
      gap: SPACING.md,
    },
    chipScroll: {
      flexGrow: 0,
    },
    chipRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      paddingHorizontal: SPACING.xs,
      paddingVertical: 2,
    },
    filterChip: {
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      paddingVertical: 6,
      minHeight: 34,
      justifyContent: 'center',
    },
    filterChipText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    sortRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    sortChip: {
      flex: 1,
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.sm,
      paddingVertical: 7,
      minHeight: 34,
      justifyContent: 'center',
      backgroundColor: C.lockedBg,
      borderColor: C.outline,
    },
    sortText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
    listFill: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      gap: SPACING.md,
      paddingBottom: SPACING.lg,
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
      fontSize: 14.5,
      flexShrink: 1,
      minWidth: 0,
    },
    listingPerk: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
    },
    listingMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    sellerText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    ownedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    listedChip: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    ownedText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    listingPrice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    listingPriceText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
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
      marginTop: SPACING.md,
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
    detailOverlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      backgroundColor: C.background,
      borderRadius: RADIUS.xl,
      paddingTop: SPACING.lg,
      paddingHorizontal: SPACING.lg,
      paddingBottom: SPACING.lg,
    },
    detailHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    detailTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      flex: 1,
      textAlign: 'center',
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailBody: {
      gap: SPACING.lg,
      paddingBottom: SPACING.xl,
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
      fontSize: 21,
    },
    detailBlurb: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
    },
    detailMeta: {
      alignSelf: 'stretch',
      gap: 4,
    },
    metaLine: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    priceBig: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
    },
    reasonBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    reasonText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
    },
    confirmBody: {
      flex: 1,
      minHeight: 0,
      gap: SPACING.lg,
    },
    confirmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    confirmRowBody: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    confirmName: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    priceBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: C.inkbitSoft,
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    priceText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
    breakdown: {
      gap: 6,
    },
    breakdownRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    breakdownLabel: {
      fontFamily: FONT.semibold,
      fontSize: 13,
    },
    breakdownValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    breakdownValueStrong: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    errorText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    sellHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
    },
    sellHeadBody: {
      flex: 1,
      gap: 4,
      minWidth: 0,
    },
    sellName: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
    },
    sellOption: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      gap: SPACING.sm,
    },
    sellOptionHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    sellOptionTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    sellOptionBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
    stepperRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    stepperButton: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepperInput: {
      flex: 1,
    },
    simChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    simChipText: {
      fontFamily: FONT.bold,
      fontSize: 9.5,
    },
    simValueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    simBox: {
      alignSelf: 'stretch',
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    simStatsText: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      flexShrink: 1,
      minWidth: 0,
    },
    suggestRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    suggestHint: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flex: 1,
      minWidth: 0,
    },
    cappedText: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    listingsBlock: {
      gap: SPACING.md,
      paddingBottom: SPACING.sm,
    },
    listingsTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
    },
    listingsHint: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
    },
    equippedTaxLine: {
      fontFamily: FONT.bold,
      fontSize: 12,
    },
    equippedHint: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
    },
  });
