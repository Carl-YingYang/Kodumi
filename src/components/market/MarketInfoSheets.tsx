import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from './CurrencyIcon';
import { RarityBadge } from './RarityBadge';
import { CURRENCY, formatInkbits } from '@/features/market/economy/currency';
import {
  CHEST_PRICES,
  COURSE_COMPLETED_BONUS,
  LESSON_PERFECT_BONUS,
  STREAK_BONUS_CAP,
  STREAK_BONUS_PER_DAY,
  UNIT_COMPLETED_BONUS,
  MARKET_TAX_RATE,
  COMPANION_BASE_VALUE,
  LISTING_FLOOR_RATE,
  LISTING_CEILING_RATE,
  QUICK_SELL_RATE,
} from '@/features/market/economy/constants';
import { RARITY_ORDER, type Rarity } from '@/features/companions/catalog';
import { RANK_SKILL_SUMMARY, rankPerkSummary } from '@/features/companions/power';

export interface SheetChromeProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

/** Shared modal header for the market info sheets (icon + title + close). */
export function SheetHeader({ icon, title, subtitle, onClose }: SheetChromeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={styles.header}>
      <View style={[styles.headerIcon, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
        <Ionicons name={icon} size={20} color={C.navy} />
      </View>
      <View style={styles.headerBody}>
        <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.headerSubtitle, { color: C.textMuted }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={10}
        style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
      >
        <Ionicons name="close" size={20} color={C.navy} />
      </Pressable>
    </View>
  );
}

/** One simple key/value row inside info sheets. */
function InfoRow({ label, value }: { label: string; value: string }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View style={[styles.infoRow, { borderColor: C.outline, backgroundColor: C.surface }]}>
      <Text style={[styles.infoLabel, { color: C.textMuted }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: C.navy }]}>{value}</Text>
    </View>
  );
}

/** "How to earn" sheet: the earning table from the economy spec. */
export function HowToEarnSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="How to earn Inkbits" nativeId="how-to-earn-sheet">
      <SheetHeader icon="sparkles" title="How to earn" subtitle="Inkbits from learning" onClose={onClose} />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.note, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
          <Ionicons name="flask" size={16} color={C.navy} />
          <Text style={[styles.noteText, { color: C.navy }]}>
            The prototype starts every account with {formatInkbits(1250)} Inkbits. Lesson earning is
            designed below and arrives with a future update.
          </Text>
        </View>
        <View style={styles.rows}>
          <InfoRow label="Lesson completed" value={`Base: 1 ${CURRENCY.short} per ~8 XP (min 6)`} />
          <InfoRow label="First-try perfect lesson" value={`+${LESSON_PERFECT_BONUS}`} />
          <InfoRow label="Daily streak bonus" value={`+${STREAK_BONUS_PER_DAY} per day, max +${STREAK_BONUS_CAP}`} />
          <InfoRow label="Unit completed" value={`+${UNIT_COMPLETED_BONUS} + Wooden Chest`} />
          <InfoRow label="Course completed" value={`+${COURSE_COMPLETED_BONUS} + Silver Chest`} />
          <InfoRow label="Equipped companion perk" value="+2% to +25% (one at a time)" />
        </View>
        <View style={styles.spendHeader}>
          <CurrencyIcon size={16} />
          <Text style={[styles.spendTitle, { color: C.navy }]}>Where Inkbits go</Text>
        </View>
        <View style={styles.rows}>
          <InfoRow label="Chests" value={`Wooden ${CHEST_PRICES.wooden} / Silver ${CHEST_PRICES.silver} / Golden ${CHEST_PRICES.golden} / Legendary ${CHEST_PRICES.legendary}`} />
          <InfoRow label="Course unlocks" value="Advanced courses" />
          <InfoRow label="Companion Market" value="Buy companions" />
          <InfoRow label="Cosmetics" value="Coming later" />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

/** Rarity guide: ranks, pips, perks, skills and the no-stacking rule. */
export function RarityGuideSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Rarity guide" nativeId="rarity-guide-sheet">
      <SheetHeader icon="star" title="Rarity guide" subtitle="Ranks, pips and perks" onClose={onClose} />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {RARITY_ORDER.map((rarity) => (
          <RarityGuideRow key={rarity} rarity={rarity} />
        ))}
        <View style={[styles.note, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
          <Ionicons name="information-circle" size={16} color={C.navy} />
          <Text style={[styles.noteText, { color: C.navy }]}>
            Only the ONE equipped companion&apos;s perk applies - perks never stack, and they do
            NOT apply in Games (fair play). Skills are descriptions in this prototype (not
            functional yet).
          </Text>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

function RarityGuideRow({ rarity }: { rarity: Rarity }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const perk = rankPerkSummary(rarity);
  // Listing guard rails are DERIVED per companion (floor from base value,
  // ceiling from the simulated reference price) - the guide shows the rarity's
  // base value instead of a fixed band.
  const base = COMPANION_BASE_VALUE[rarity];
  const bound = rarity === 'mythic';
  return (
    <View style={[styles.guideRow, { borderColor: C.outline, backgroundColor: C.surface }, bound && { borderColor: C.rarityMythic }]}>
      <View style={styles.guideHead}>
        <RarityBadge rarity={rarity} />
        {bound ? (
          <View style={[styles.bandChip, { backgroundColor: C.rarityMythicSoft, borderColor: C.rarityMythic, borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }]}>
            <Ionicons name="lock-closed" size={11} color={C.navy} />
            <Text style={[styles.bandText, { color: C.navy }]}>Account-bound</Text>
          </View>
        ) : (
          <View style={styles.bandChip}>
            <CurrencyIcon size={16} />
            <Text style={[styles.bandText, { color: C.textMuted }]}>Base {base}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.guidePerk, { color: C.navy }]}>
        {perk} - {RANK_SKILL_SUMMARY[rarity]}
      </Text>
    </View>
  );
}

/** Selling rules: quick sell vs market tax. */
export function HowSellingWorksSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="How selling works" nativeId="how-selling-sheet">
      <SheetHeader icon="swap-horizontal" title="How selling works" onClose={onClose} />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.rows}>
          <InfoRow label="Quick Sell" value={`Instant, no tax, pays ${Math.round(QUICK_SELL_RATE * 100)}% of base value`} />
          <InfoRow label="List on Market" value={`You set the price, ${Math.round(MARKET_TAX_RATE * 100)}% market tax`} />
          <InfoRow
            label="Listing range"
            value={`Floor ${Math.round(LISTING_FLOOR_RATE * 100)}% of base to ${LISTING_CEILING_RATE}x the reference price`}
          />
        </View>
        <View style={[styles.note, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
          <Ionicons name="information-circle" size={16} color={C.navy} />
          <Text style={[styles.noteText, { color: C.navy }]}>
            The buyer pays your listed price; the {Math.round(MARKET_TAX_RATE * 100)}% tax is destroyed
            (it leaves the economy for good). Below the floor is rejected, above the ceiling your
            price is capped. Chest-obtained companions sell like any other - ONLY the Mythic is
            account-bound.
          </Text>
        </View>
      </ScrollView>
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
      gap: SPACING.md,
      paddingBottom: SPACING.xl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: C.shadow,
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 2,
    },
    closePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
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
    rows: {
      gap: SPACING.sm,
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 44,
    },
    infoLabel: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      flex: 1,
    },
    infoValue: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      flexShrink: 1,
      textAlign: 'right',
    },
    spendHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: SPACING.sm,
    },
    spendTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    guideRow: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 8,
    },
    guideHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    bandChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    bandText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    guidePerk: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
    },
  });
