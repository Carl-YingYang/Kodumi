/**
 * FoodTray: the Feed flow. Clean Neo tray (the wooden kit pieces were
 * removed) with CATEGORY TABS (Meals / Snacks / Drinks / Premium), the
 * Inkbits balance in the header, and one shelf of food cards per category.
 *
 * EVERY food costs Inkbits (no free food; Phase "food, no free food").
 * The catalog is driven by careConstants.FOODS and every id maps 1:1 to
 * existing pixel art in assets/foods (32-texel sprites rendered at 32dp —
 * an integer texel-per-dp ratio on every standard density, so the art stays
 * pixel-crisp). Items show: art, name, price with CurrencyIcon (the app's
 * own ink-drop gem) and effect chips (+Hunger / +Happiness / +Energy).
 *
 * Disabled items show the reason — "Not enough Inkbits" (with the shortfall)
 * or "Not needed right now" (all targeted needs above their thresholds, the
 * SAME FEED_*_THRESHOLD constants the engine uses, so tray and engine can
 * never disagree). A "not needed" feed costs nothing (atomic spend only for
 * effective feeds); the balance can never go negative.
 *
 * BROKE STATE: when the balance is below the cheapest food, a friendly note
 * explains it and a button jumps to Home ("Finish a lesson to earn
 * Inkbits"). No penalty — the companion just stays hungry/sad.
 *
 * Layering: the tray renders OVER the stage's lower band (Z.OVERLAY paired
 * with the ladder's Android elevation) and the shelf scrolls inside a
 * bounded height, so it never covers the companion's face or the action
 * dock. Tap-to-feed is always available (accessibility first); drag-to-
 * mouth is layered on (the room renders the ghost and resolves the drop).
 */
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { Z, elevationFor } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import {
  FEED_ENERGY_THRESHOLD,
  FEED_HAPPINESS_THRESHOLD,
  FEED_HUNGER_THRESHOLD,
  FOODS,
  FOOD_ORDER,
} from '@/features/care/careConstants';
import type { CareNeeds, FeedId } from '@/features/care/careTypes';
import type { FoodCategory } from '@/features/care/careConstants';

/**
 * The food art manifest — EVERY id maps to existing art in assets/foods
 * (32-texel sprites; custom-drawn rice ball / dumpling / spirit fruit plus
 * the Cozy Food pack's dishes, desserts and drinks). Static requires so
 * Metro bundles each file.
 */
export const FOOD_SPRITE: Record<FeedId, number> = {
  'rice-ball': require('../../../assets/foods/icons/outline/32px/custom/rice-ball.png'),
  dumpling: require('../../../assets/foods/icons/outline/32px/custom/dumpling.png'),
  'curry-rice': require('../../../assets/foods/icons/outline/32px/dishes/dishes_curry_rice.png'),
  'pizza-party': require('../../../assets/foods/icons/outline/32px/dishes/dishes_pizza_whole.png'),
  macarons: require('../../../assets/foods/icons/outline/32px/desserts/desserts_macarons.png'),
  waffle: require('../../../assets/foods/icons/outline/32px/desserts/desserts_waffle.png'),
  'cinnamon-roll': require('../../../assets/foods/icons/outline/32px/desserts/desserts_cinnamon_roll.png'),
  'hot-cocoa': require('../../../assets/foods/icons/outline/32px/drinks/drinks_hot_chocolate.png'),
  lemonade: require('../../../assets/foods/icons/outline/32px/drinks/drinks_lemonade_pitcher.png'),
  'spirit-fruit': require('../../../assets/foods/icons/outline/32px/custom/spirit-fruit.png'),
};

const CATEGORIES: { key: FoodCategory; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'meal', label: 'Meals', icon: 'restaurant' },
  { key: 'snack', label: 'Snacks', icon: 'ice-cream' },
  { key: 'drink', label: 'Drinks', icon: 'pint' },
  { key: 'premium', label: 'Premium', icon: 'sparkles' },
];

export function FoodTray({
  visible,
  balance,
  needs,
  onClose,
  onFeed,
  busy,
  onFoodDragStart,
  onFoodDragMove,
  onFoodDragEnd,
}: {
  visible: boolean;
  balance: number;
  /** The companion's live needs — powers the honest "Not needed" reasons. */
  needs: CareNeeds;
  onClose: () => void;
  onFeed: (foodId: FeedId) => void;
  /** True while a feed animation plays (input locked). */
  busy: boolean;
  /** Drag-to-mouth: the room renders the ghost and resolves the drop. The
   *  tap-to-feed fallback below stays fully available (accessibility first). */
  onFoodDragStart?: (foodId: FeedId, e: GestureResponderEvent) => void;
  onFoodDragMove?: (e: GestureResponderEvent) => void;
  onFoodDragEnd?: (foodId: FeedId, e: GestureResponderEvent) => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const progress = useSharedValue(visible ? 1 : 0);
  // Keep the tray mounted for one exit-animation beat. The enter-side mount
  // uses the render-phase pattern (shared BottomSheet pattern); the exit
  // unmounts after the animation.
  const [render, setRender] = useState(visible);
  if (visible && !render) setRender(true);
  const [category, setCategory] = useState<FoodCategory>('meal');

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: 200,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
    if (!visible) {
      const timer = setTimeout(() => setRender(false), 220);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [visible, progress]);

  const trayStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * 200 }],
    opacity: progress.value,
  }));

  if (!render) return null;

  const shelf = FOOD_ORDER.filter((id) => FOODS[id].category === category);
  // A food is NOT NEEDED when none of its targeted needs is below its
  // threshold (the exact engine thresholds — one rule, one place).
  const isNeeded = (id: FeedId): boolean => {
    const food = FOODS[id];
    const hunger = food.effects.hunger !== undefined && needs.hunger < FEED_HUNGER_THRESHOLD;
    const happiness = food.effects.happiness !== undefined && needs.happiness < FEED_HAPPINESS_THRESHOLD;
    const energy = food.effects.energy !== undefined && needs.energy < FEED_ENERGY_THRESHOLD;
    return hunger || happiness || energy;
  };
  // Broke state: not even the cheapest food is affordable.
  const cheapest = Math.min(...FOOD_ORDER.map((id) => FOODS[id].cost));
  const broke = balance < cheapest;

  return (
    <Animated.View style={[styles.wrap, trayStyle]}>
      <View style={[styles.tray, { backgroundColor: C.surface, borderColor: C.outline, ...neoShadow(4, C.shadow) }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
            Feed your companion
          </Text>
          <View style={[styles.balance, { backgroundColor: C.inkbitSoft, borderColor: C.outline }]} accessibilityLabel={`Balance ${balance} Inkbits`}>
            <CurrencyIcon size={16} />
            <Text style={[styles.balanceText, { color: C.navy }]} numberOfLines={1}>
              {balance.toLocaleString('en-US')}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close food tray"
            hitSlop={8}
            style={({ pressed }) => [styles.close, pressed && styles.pressed, { borderColor: C.outline }]}
          >
            <Ionicons name="close" size={16} color={C.navy} />
          </Pressable>
        </View>

        {/* Category tabs */}
        <View style={styles.tabs}>
          {CATEGORIES.map((cat) => {
            const active = category === cat.key;
            return (
              <Pressable
                key={cat.key}
                onPress={() => setCategory(cat.key)}
                accessibilityRole="tab"
                accessibilityLabel={`${cat.label} foods`}
                accessibilityState={{ selected: active }}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.tab,
                  pressed && styles.pressed,
                  { backgroundColor: active ? C.primary : C.background, borderColor: C.outline },
                ]}
              >
                <Ionicons name={cat.icon} size={12} color={active ? C.onFill : C.navy} />
                <Text style={[styles.tabText, { color: active ? C.onFill : C.navy }]} numberOfLines={1}>
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Broke state: friendly, actionable, no penalty */}
        {broke ? (
          <View style={[styles.broke, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="wallet" size={16} color={C.textMuted} />
            <Text style={[styles.brokeText, { color: C.navy }]} numberOfLines={2}>
              You are out of Inkbits right now — your friend will be okay.
            </Text>
            <NeoButton
              label="Finish a lesson to earn Inkbits"
              icon="school"
              variant="secondary"
              size="sm"
              labelLines={2}
              onPress={() => {
                onClose();
                router.navigate('/home');
              }}
            />
          </View>
        ) : null}

        {/* Category shelf (scrolls inside a bounded height; never covers the
            companion's face or the action dock) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.foods}
          keyboardShouldPersistTaps="handled"
        >
          {shelf.map((id) => {
            const food = FOODS[id];
            const needed = isNeeded(id);
            const affordable = balance >= food.cost;
            const usable = needed && affordable && !busy;
            const reason = !needed ? 'Not needed right now' : !affordable ? `Need ${food.cost - balance} more` : undefined;
            return (
              <View
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`Feed ${food.name}, ${food.cost} Inkbits, restores ${Object.entries(food.effects)
                  .map(([k, v]) => `+${v} ${k}`)
                  .join(' and ')}${!needed ? ', not needed right now' : !affordable ? ', not enough Inkbits' : ''}`}
                accessibilityState={{ disabled: !usable }}
                style={[styles.food, { backgroundColor: usable ? C.background : C.disabledBg, borderColor: C.outline }]}
                onStartShouldSetResponder={() => !busy}
                onResponderGrant={(e) => onFoodDragStart?.(id, e)}
                onResponderMove={(e) => onFoodDragMove?.(e)}
                onResponderRelease={(e) => onFoodDragEnd?.(id, e)}
                onResponderTerminate={(e) => onFoodDragEnd?.(id, e)}
              >
                <View style={[styles.foodIcon, { borderColor: C.outline }]}>
                  <Image source={FOOD_SPRITE[id]} style={styles.foodSprite} contentFit="fill" />
                </View>
                <Text style={[styles.foodName, { color: affordable ? C.navy : C.textMuted }]} numberOfLines={1}>
                  {food.name}
                </Text>
                <View style={styles.price}>
                  <CurrencyIcon size={16} />
                  <Text style={[styles.priceText, { color: affordable ? C.navy : C.danger }]} numberOfLines={1}>
                    {food.cost}
                  </Text>
                </View>
                <View style={styles.effectRow}>
                  {food.effects.hunger !== undefined ? (
                    <View style={[styles.effectChip, { backgroundColor: C.coral }]}>
                      <Text style={[styles.effectText, { color: C.navy }]}>+{food.effects.hunger} Hunger</Text>
                    </View>
                  ) : null}
                  {food.effects.happiness !== undefined ? (
                    <View style={[styles.effectChip, { backgroundColor: C.gold }]}>
                      <Text style={[styles.effectText, { color: C.navy }]}>+{food.effects.happiness} Happy</Text>
                    </View>
                  ) : null}
                  {food.effects.energy !== undefined ? (
                    <View style={[styles.effectChip, { backgroundColor: C.mint }]}>
                      <Text style={[styles.effectText, { color: C.navy }]}>+{food.effects.energy} Energy</Text>
                    </View>
                  ) : null}
                </View>
                {reason ? (
                  <Text style={[styles.reason, { color: C.danger }]} numberOfLines={2}>
                    {reason}
                  </Text>
                ) : (
                  <Text style={[styles.blurb, { color: C.textFaint }]} numberOfLines={2}>
                    {food.blurb}
                  </Text>
                )}
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Animated.View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 96,
      maxWidth: 480,
      alignSelf: 'center',
      // Explicit stacking: the tray floats over the stage's lower band, so
      // it can never depend on sibling order — and Android elevation pairs
      // with the zIndex tier (constants/z.ts) so native stacking stays
      // correct too.
      zIndex: Z.OVERLAY,
      elevation: elevationFor('OVERLAY'),
    },
    tray: {
      borderWidth: 2.5,
      borderRadius: RADIUS.xl,
      padding: 10,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      flex: 1,
      minWidth: 0,
    },
    balance: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      minHeight: 28,
    },
    balanceText: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    close: {
      width: 30,
      height: 30,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: C.background,
    },
    pressed: {
      opacity: 0.9,
      transform: [{ translateY: 1 }],
    },
    tabs: {
      flexDirection: 'row',
      gap: 6,
      marginBottom: 8,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      minHeight: 32,
      paddingHorizontal: 6,
    },
    tabText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    broke: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: 10,
      gap: 8,
      marginBottom: 8,
      alignItems: 'flex-start',
    },
    brokeText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
    },
    foods: {
      flexDirection: 'row',
      gap: 8,
      paddingRight: 2,
    },
    food: {
      width: 104,
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: 8,
      paddingTop: 10,
      paddingBottom: 8,
    },
    foodIcon: {
      width: 40,
      height: 40,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
      backgroundColor: C.surface,
    },
    foodSprite: {
      width: 32,
      height: 32,
    },
    foodName: {
      fontFamily: FONT.bold,
      fontSize: 12,
      maxWidth: '100%',
    },
    price: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
    },
    priceText: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    effectRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 3,
    },
    effectChip: {
      borderWidth: 1.5,
      borderColor: C.outline,
      borderRadius: 999,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    effectText: {
      fontFamily: FONT.bold,
      fontSize: 8.5,
    },
    reason: {
      fontFamily: FONT.semibold,
      fontSize: 9.5,
      textAlign: 'center',
      minHeight: 22,
    },
    blurb: {
      fontFamily: FONT.semibold,
      fontSize: 9.5,
      textAlign: 'center',
      minHeight: 22,
    },
  });
