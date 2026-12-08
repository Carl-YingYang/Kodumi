import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from './CurrencyIcon';
import { CompanionArt } from './CompanionArt';
import { raritySoftColor, rarityColor } from './rarityTokens';
import { RarityBadge } from './RarityBadge';
import { SheetHeader } from './MarketInfoSheets';
import { useMarketStore, type OpenChestResult } from '@/features/market/marketStore';
import { CHESTS, PITY_HINT, type ChestDef } from '@/features/market/mock/chests';
import {
  getMarketCompanion,
  companionPerkLine,
  RARITY_LABELS,
  RARITY_SKILLS,
} from '@/features/market/mock/companions';
import { formatInkbits, inkbitsA11yLabel } from '@/features/market/economy/currency';

/** Pixel chest art, drawn with themed Views (no new image assets). */
const CHEST_MAP: string[] = [
  '.ooooooo.',
  'obbbbbbo.',
  'ooooooooo',
  'obbbLLbbo',
  'obbbLLbbo',
  'obbbbbbbo',
  '.ooooooo.',
];

type ChestKind = 'wooden' | 'silver' | 'golden';

function PixelChest({ kind, size = 40 }: { kind: ChestKind; size?: number }) {
  const C = useThemeColors();
  const body =
    kind === 'wooden' ? C.yellow : kind === 'silver' ? C.textMuted : C.gold;
  const cell = Math.max(2, Math.round(size / 9));
  const drawW = cell * 9;
  const drawH = cell * CHEST_MAP.length;
  return (
    <View style={{ width: drawW, height: drawH }} accessible={false}>
      {CHEST_MAP.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row', height: cell }}>
          {row.split('').map((px, x) => {
            if (px === '.') return <View key={x} style={{ width: cell }} />;
            const bg = px === 'o' ? C.outline : px === 'L' ? C.outline : body;
            return <View key={x} style={{ width: cell, height: cell, backgroundColor: bg }} />;
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Chests modal: three chest types with transparent drop rates, balance
 * checks, an open sequence (shake -> glow -> reveal) with skip, duplicate
 * refunds and the pity guarantee.
 */
export function ChestsModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data, actions } = useMarketStore();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [expandedId, setExpandedId] = useState<ChestDef['id'] | null>(null);
  const [opening, setOpening] = useState<OpenChestResult | null>(null);

  const handleOpen = (chest: ChestDef) => {
    const result = actions.openChest(chest.id);
    if (!result) return; // balance changed underneath; buttons are disabled anyway
    setOpening(result);
  };

  const closeReveal = () => setOpening(null);

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Chests" nativeId="chests-modal">
      <SheetHeader icon="gift" title="Chests" subtitle="Open chests for companions" onClose={onClose} />
      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.pityLine, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <Ionicons name="shield-checkmark" size={15} color={C.navy} />
          <Text style={[styles.pityText, { color: C.navy }]}>{PITY_HINT}</Text>
          <View style={[styles.pityChip, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Text style={[styles.pityCount, { color: C.navy }]}>
              {Math.max(0, 10 - data.pity)} left
            </Text>
          </View>
        </View>

        {CHESTS.map((chest) => {
          const affordable = data.balance >= chest.price;
          const expanded = expandedId === chest.id;
          return (
            <View key={chest.id} style={[styles.chestRow, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <View style={styles.chestTop}>
                <View style={[styles.chestIconBox, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]}>
                  <PixelChest kind={chest.id} size={40} />
                </View>
                <View style={styles.chestBody}>
                  <Text style={[styles.chestName, { color: C.navy }]}>{chest.name}</Text>
                  <Text style={[styles.chestDesc, { color: C.textMuted }]} numberOfLines={2}>
                    {chest.description}
                  </Text>
                </View>
                <View style={styles.priceBox}>
                  <CurrencyIcon size={16} />
                  <Text style={[styles.priceText, { color: C.navy }]} accessibilityLabel={inkbitsA11yLabel(chest.price)}>
                    {formatInkbits(chest.price)}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={() => setExpandedId(expanded ? null : chest.id)}
                accessibilityRole="button"
                accessibilityLabel={`Drop rates for ${chest.name}`}
                accessibilityState={{ expanded }}
                style={({ pressed }) => [styles.ratesToggle, pressed && styles.pressed]}
              >
                <Ionicons name="stats-chart" size={13} color={C.textMuted} />
                <Text style={[styles.ratesToggleText, { color: C.textMuted }]}>Drop rates</Text>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={C.textMuted} />
              </Pressable>

              {expanded ? (
                <View style={[styles.ratesTable, { borderColor: C.outline }]}>
                  {chest.rates.map((rate) => (
                    <View key={rate.rarity} style={styles.ratesRow}>
                      <Text style={[styles.ratesRarity, { color: C.navy }]}>{RARITY_LABELS[rate.rarity]}</Text>
                      <Text style={[styles.ratesPercent, { color: C.textMuted }]}>{rate.percent}%</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {affordable ? (
                <NeoButton
                  label={`Open for ${formatInkbits(chest.price)} Inkbits`}
                  icon="cube"
                  fullWidth
                  onPress={() => handleOpen(chest)}
                />
              ) : (
                <NeoButton label="Not enough Inkbits" icon="cube" variant="secondary" fullWidth disabled onPress={() => {}} />
              )}
            </View>
          );
        })}
      </ScrollView>

      {opening ? <ChestOpenSequence result={opening} onDone={closeReveal} /> : null}
    </BottomSheet>
  );
}

const SHAKE_MS = 620;
const GLOW_MS = 520;

/** Shake -> glow -> reveal overlay rendered on top of the chest modal. */
function ChestOpenSequence({ result, onDone }: { result: OpenChestResult; onDone: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<'shake' | 'reveal'>(reduceMotion ? 'reveal' : 'shake');
  const shake = useSharedValue(0);
  const glow = useSharedValue(0);

  const glowColor = raritySoftColor(C, result.rarity);
  const glowBorder = rarityColor(C, result.rarity);

  // Reduced motion: instant reveal, no shake/glow timers.
  useEffect(() => {
    if (reduceMotion) return;
    shake.value = withSequence(
      withTiming(-1, { duration: 90, reduceMotion: ReduceMotion.System }),
      withRepeat(withTiming(1, { duration: 140, reduceMotion: ReduceMotion.System }), 3, true),
      withTiming(0, { duration: 90, reduceMotion: ReduceMotion.System }),
    );
    glow.value = withTiming(1, { duration: GLOW_MS, reduceMotion: ReduceMotion.System });
    const timer = setTimeout(() => setPhase('reveal'), SHAKE_MS + GLOW_MS);
    return () => clearTimeout(timer);
  }, [reduceMotion, shake, glow]);

  const chestStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value * 7 }, { rotate: `${shake.value * 3}deg` }],
    opacity: 0.7 + glow.value * 0.3,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * 0.75,
  }));

  const companion = getMarketCompanion(result.companionId);

  if (!companion) {
    return (
      <View style={[styles.overlay, { backgroundColor: C.shadow }]}>
        <View style={[styles.revealCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Text style={[styles.revealTitle, { color: C.navy }]}>Something went wrong</Text>
          <NeoButton label="Close" variant="secondary" fullWidth onPress={onDone} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.overlay, { backgroundColor: C.shadow }]} accessible accessibilityRole="alert" accessibilityLabel={`Chest opened, ${RARITY_LABELS[result.rarity]} companion`}>
      {phase === 'shake' ? (
        <View style={styles.shakeWrap}>
          <Animated.View style={[styles.glowRing, { backgroundColor: glowColor }, glowStyle]} pointerEvents="none" />
          <Animated.View style={chestStyle}>
            <PixelChest kind="golden" size={84} />
          </Animated.View>
          <Pressable
            onPress={() => setPhase('reveal')}
            accessibilityRole="button"
            accessibilityLabel="Skip animation"
            style={({ pressed }) => [styles.skip, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
          >
            <Text style={[styles.skipText, { color: C.navy }]}>Skip</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.revealWrap} showsVerticalScrollIndicator={false}>
          <View style={[styles.revealCard, { backgroundColor: C.surface, borderColor: glowBorder }, styles.revealCardWide]}>
            <Text style={[styles.revealKicker, { color: C.textMuted }]}>
              {result.duplicate ? 'Duplicate!' : 'New companion!'}
              {result.forcedByPity ? '  (pity guaranteed)' : ''}
            </Text>
            <CompanionArt artId={companion.artId} rarity={companion.rarity} size={112} />
            <Text style={[styles.revealName, { color: C.navy }]}>{companion.name}</Text>
            <RarityBadge rarity={companion.rarity} tone="solid" />
            <Text style={[styles.revealBlurb, { color: C.textMuted }]}>{companion.blurb}</Text>
            <View style={[styles.perkBox, { borderColor: C.outline, backgroundColor: C.lockedBg }]}>
              <Text style={[styles.perkTitle, { color: C.navy }]}>Perk</Text>
              <Text style={[styles.perkText, { color: C.navy }]}>{companionPerkLine(companion.id)}</Text>
              <Text style={[styles.perkTitle, { color: C.navy, marginTop: 6 }]}>Skill</Text>
              <Text style={[styles.perkText, { color: C.navy }]}>{RARITY_SKILLS[companion.rarity]}</Text>
            </View>
            {result.duplicate ? (
              <View style={[styles.refundBox, { backgroundColor: C.mint, borderColor: C.outline }]}>
                <CurrencyIcon size={16} />
                <Text style={[styles.refundText, { color: C.navy }]}>
                  Already in your collection - converted to +{formatInkbits(result.refund)} Inkbits
                </Text>
              </View>
            ) : null}
            <NeoButton label="Nice!" fullWidth onPress={onDone} />
          </View>
        </ScrollView>
      )}
    </View>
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
      opacity: 0.92,
    },
    pityLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    pityText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      flex: 1,
    },
    pityChip: {
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    pityCount: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    chestRow: {
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    chestTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    chestIconBox: {
      width: 56,
      height: 56,
      borderRadius: 16,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chestBody: {
      flex: 1,
      gap: 2,
      minWidth: 0,
    },
    chestName: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    chestDesc: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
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
    ratesToggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 32,
    },
    ratesToggleText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      flex: 1,
    },
    ratesTable: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 6,
    },
    ratesRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    ratesRarity: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    ratesPercent: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    overlay: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      borderRadius: RADIUS.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shakeWrap: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.lg,
    },
    glowRing: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
    },
    skip: {
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 44,
      justifyContent: 'center',
    },
    skipText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    revealWrap: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    revealCard: {
      alignItems: 'center',
      borderWidth: 3,
      borderRadius: RADIUS.xl,
      padding: SPACING.xl,
      gap: SPACING.md,
      width: '100%',
    },
    revealCardWide: {
      maxWidth: 420,
    },
    revealKicker: {
      fontFamily: FONT.bold,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    revealTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      marginBottom: SPACING.md,
    },
    revealName: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
    },
    revealBlurb: {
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
    refundBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    refundText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      flex: 1,
    },
  });
