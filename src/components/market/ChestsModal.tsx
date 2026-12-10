import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { Z } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';

import { CurrencyIcon } from './CurrencyIcon';
import { CompanionArt } from './CompanionArt';
import { raritySoftColor, rarityColor } from './rarityTokens';
import { RarityBadge } from './RarityBadge';
import { SheetHeader, RarityGuideSheet } from './MarketInfoSheets';
import { useMarketStore, type OpenChestResult } from '@/features/market/marketStore';
import { CHESTS, MYTHIC_PITY_HINT, PITY_HINT, type ChestDef } from '@/features/market/mock/chests';
import { MYTHIC_PITY_OPENS } from '@/features/market/economy/constants';
import { playRankSting, primeVoiceEngine } from '@/features/companions/sound/soundEngine';
import {
  companionsOfRarity,
  getCatalogCompanion,
  RARITY_LABELS,
} from '@/features/companions/catalog';
import { perkLine, chestDiscountedPrice, getActivePerk } from '@/features/companions/power';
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

type ChestKind = 'wooden' | 'silver' | 'golden' | 'legendary';

function PixelChest({ kind, size = 40 }: { kind: ChestKind; size?: number }) {
  const C = useThemeColors();
  const body =
    kind === 'wooden' ? C.yellow : kind === 'silver' ? C.textMuted : kind === 'golden' ? C.gold : C.rarityMythic;
  const cell = Math.max(2, Math.round(size / 9));
  const drawW = cell * 9;
  const drawH = cell * CHEST_MAP.length;
  return (
    <View style={{ width: drawW, height: drawH }} accessible={false}>
      {CHEST_MAP.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row', height: cell }}>
          {row.split('').map((px, x) => {
            if (px === '.') return <View key={x} style={{ width: cell }} />;
            const bg = px === 'o' ? C.outline : px === 'L' ? (kind === 'legendary' ? C.gold : C.outline) : body;
            return <View key={x} style={{ width: cell, height: cell, backgroundColor: bg }} />;
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Chests modal: four chest types with transparent drop rates (including the
 * Legendary Chest's Mythic odds and its hard pity counter), balance checks,
 * an open sequence (shake -> glow -> reveal) with skip, duplicate refunds and
 * per-companion share math.
 */
export function ChestsModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { data, actions } = useMarketStore();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [expandedId, setExpandedId] = useState<ChestDef['id'] | null>(null);
  const [opening, setOpening] = useState<OpenChestResult | null>(null);
  // Rarity guide relocated here after the Companion Market removal: reachable
  // from the header info button (and from the companion detail view).
  const [guideOpen, setGuideOpen] = useState(false);

  // The equipped companion's chest discount (5%/10%): the DISPLAYED price, the
  // affordability check and the actual spend (marketStore.openChest) all use
  // the same chestDiscountedPrice math.
  const equippedEntry = data.equipped ? getCatalogCompanion(data.equipped) : undefined;
  const chestDiscountPct = getActivePerk(data.equipped).chestDiscountPct;

  const handleOpen = (chest: ChestDef) => {
    // Prime the audio backend INSIDE this gesture (creates/resumes the web
    // AudioContext without playing anything) so the reveal sting ~0.6-1.1s
    // later can sound even though the reveal itself is timer-driven.
    primeVoiceEngine();
    const result = actions.openChest(chest.id);
    if (!result) return; // balance changed underneath; buttons are disabled anyway
    setOpening(result);
  };

  const closeReveal = () => setOpening(null);

  return (
    <BottomSheet visible={visible} onClose={onClose} accessibilityLabel="Chests" nativeId="chests-modal">
      <SheetHeader
        icon="gift"
        title="Chests"
        subtitle="Open chests for companions"
        onClose={onClose}
        onInfo={() => setGuideOpen(true)}
        infoLabel="Open the rarity guide"
      />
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

        {chestDiscountPct > 0 && equippedEntry ? (
          <View style={[styles.discountLine, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="pricetag" size={15} color={C.navy} />
            <Text style={[styles.pityText, { color: C.navy }]}>
              Equipped {equippedEntry.name}: chest prices -{chestDiscountPct}% (applied below)
            </Text>
          </View>
        ) : null}

        {CHESTS.map((chest) => {
          const price = chestDiscountedPrice(chest.price, data.equipped);
          const discounted = price < chest.price;
          const affordable = data.balance >= price;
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
                  <Text
                    style={[styles.priceText, { color: C.navy }]}
                    accessibilityLabel={inkbitsA11yLabel(price)}
                  >
                    {formatInkbits(price)}
                  </Text>
                  {discounted ? (
                    <Text style={[styles.strikePrice, { color: C.textMuted }]}>
                      {formatInkbits(chest.price)}
                    </Text>
                  ) : null}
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
                  {chest.rates.map((rate) => {
                    const count = companionsOfRarity(rate.rarity).length;
                    return (
                      <View key={rate.rarity} style={styles.ratesRow}>
                        <Text style={[styles.ratesRarity, { color: C.navy }]}>{RARITY_LABELS[rate.rarity]}</Text>
                        <Text style={[styles.ratesPercent, { color: C.textMuted }]}>
                          {rate.percent}% · {count} friend{count === 1 ? '' : 's'} · {(rate.percent / count).toFixed(1)}% each
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {expanded && chest.mythicPity ? (
                <View style={[styles.mythicPityLine, { backgroundColor: C.rarityMythicSoft, borderColor: C.rarityMythic }]}>
                  <Ionicons name="planet" size={14} color={C.navy} />
                  <Text style={[styles.pityText, { color: C.navy, flex: 1 }]}>{MYTHIC_PITY_HINT}</Text>
                  <View style={[styles.pityChip, { backgroundColor: C.surface, borderColor: C.rarityMythic }]}>
                    <Text style={[styles.pityCount, { color: C.navy }]}>
                      {Math.max(0, MYTHIC_PITY_OPENS - data.legendaryPity)} left
                    </Text>
                  </View>
                </View>
              ) : null}

              {affordable ? (
                <NeoButton
                  label={`Open for ${formatInkbits(price)} Inkbits`}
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

      {/* Rarity guide: reachable from the header info button. */}
      <RarityGuideSheet visible={guideOpen} onClose={() => setGuideOpen(false)} />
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
  const aura = useSharedValue(0);

  const isSpecial = result.rarity === 'legendary' || result.rarity === 'mythic';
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
    if (isSpecial) {
      // Legendary/Mythic aura burst: a slow pulsing ring while the chest glows.
      aura.value = withDelay(
        SHAKE_MS,
        withRepeat(withSequence(withTiming(1, { duration: 420, reduceMotion: ReduceMotion.System }), withTiming(0.55, { duration: 420, reduceMotion: ReduceMotion.System })), -1, true),
      );
    }
    const timer = setTimeout(() => setPhase('reveal'), SHAKE_MS + GLOW_MS);
    return () => clearTimeout(timer);
  }, [reduceMotion, shake, glow, aura, isSpecial]);

  // Rank sting when the reveal card appears (reduced motion = immediately).
  // The context was primed by the Open tap's gesture, so this later play can
  // sound; muted/toggled-off is a no-op inside the engine.
  useEffect(() => {
    if (phase === 'reveal') playRankSting(result.rarity);
  }, [phase, result.rarity]);

  const chestStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value * 7 }, { rotate: `${shake.value * 3}deg` }],
    opacity: 0.7 + glow.value * 0.3,
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * 0.75,
  }));
  const auraStyle = useAnimatedStyle(() => ({
    opacity: aura.value * 0.8,
    transform: [{ scale: 0.85 + aura.value * 0.25 }],
  }));

  const companion = getCatalogCompanion(result.companionId);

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
          {isSpecial ? (
            <Animated.View
              style={[styles.glowRing, { borderWidth: 3, borderColor: glowBorder, backgroundColor: 'transparent' }, auraStyle]}
              pointerEvents="none"
            />
          ) : null}
          <Animated.View style={chestStyle}>
            <PixelChest kind={result.rarity === 'mythic' ? 'legendary' : (result.rarity === 'legendary' ? 'legendary' : 'golden')} size={84} />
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
          <View
            style={[
              styles.revealCard,
              { backgroundColor: C.surface, borderColor: glowBorder },
              styles.revealCardWide,
              isSpecial && { borderWidth: 4, shadowColor: glowBorder, shadowOpacity: 0.6, shadowRadius: 14 },
            ]}
          >
            <Text style={[styles.revealKicker, { color: C.textMuted }]}>
              {result.duplicate ? 'Duplicate!' : result.rarity === 'mythic' ? 'A MYTHIC appears!' : 'New companion!'}
              {result.forcedByPity ? '  (pity guaranteed)' : ''}
            </Text>
            <CompanionArt companionId={companion.id} rarity={companion.rarity} size={112} />
            <Text style={[styles.revealName, { color: C.navy }]}>{companion.name}</Text>
            <RarityBadge rarity={companion.rarity} tone="solid" />
            <Text style={[styles.revealBlurb, { color: C.textMuted }]}>{companion.blurb}</Text>
            <View style={[styles.perkBox, { borderColor: C.outline, backgroundColor: C.lockedBg }]}>
              <Text style={[styles.perkTitle, { color: C.navy }]}>Perk</Text>
              <Text style={[styles.perkText, { color: C.navy }]}>{perkLine(companion.id)}</Text>
              <Text style={[styles.perkTitle, { color: C.navy, marginTop: 6 }]}>Skills</Text>
              {companion.skills.length > 0 ? (
                companion.skills.map((skill) => (
                  <Text key={skill.name} style={[styles.perkText, { color: C.navy }]}>
                    {skill.name} - {skill.description} ({skill.cooldown})
                  </Text>
                ))
              ) : (
                <Text style={[styles.perkText, { color: C.navy }]}>No skill yet</Text>
              )}
            </View>
            {result.duplicate ? (
              <View style={[styles.refundBox, { backgroundColor: C.mint, borderColor: C.outline }]}>
                <CurrencyIcon size={16} />
                <Text style={[styles.refundText, { color: C.navy }]}>
                  Already in your collection - converted to +{formatInkbits(result.refund)} Inkbits
                </Text>
              </View>
            ) : null}
            {companion.bound ? (
              <Text style={[styles.boundNote, { color: C.rarityMythic }]}>
                Account-bound: can&apos;t be sold or traded.
              </Text>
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
    discountLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    strikePrice: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      textDecorationLine: 'line-through',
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
    mythicPityLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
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
      gap: SPACING.sm,
    },
    ratesRarity: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
    },
    ratesPercent: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      textAlign: 'right',
      flexShrink: 1,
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
      zIndex: Z.OVERLAY,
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
    boundNote: {
      fontFamily: FONT.bold,
      fontSize: 12,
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
