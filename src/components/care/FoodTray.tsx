/**
 * FoodTray: the Feed flow. A COMPACT horizontal tray of the three foods —
 * each shows its CUSTOM 32px pixel sprite (drawn for exactly these foods by
 * tools/generate-food-sprites.mjs in the Cozy Food pack's palette + 1px
 * outline; the pack itself has no rice ball / dumpling / spirit fruit and
 * mislabeling an unrelated sprite is forbidden), the name, the Inkbits cost
 * (CurrencyIcon — the app's own ink-drop gem; a generic coin icon would
 * misrepresent the currency) and the Hunger it restores. Unaffordable foods
 * gray out with the reason; the free Rice ball stays available no matter
 * what (exact ids/prices/spending logic unchanged — the store spends
 * atomically).
 *
 * Layering: the tray renders OVER the stage area (it floats above the
 * companion's feet), so it carries an explicit zIndex: Z.OVERLAY paired
 * with the ladder's Android elevation (see constants/z.ts) — native
 * stacking can no longer depend on sibling order or ambient elevation.
 * The compact one-row layout keeps the companion's face, sprite reaction
 * and thought bubble fully visible while the tray is open (it never covers
 * the face/mouth); feeding closes the tray so the eating animation and the
 * bounded happy reaction play unobstructed.
 *
 * Tap-to-feed is always available (accessibility first); drag-to-mouth is
 * layered on: each item is a gesture responder that reports to the room,
 * which renders the drag ghost and resolves the drop.
 */
import { useEffect, useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CurrencyIcon } from '@/components/market/CurrencyIcon';
import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { Z, elevationFor } from '@/constants/z';
import { useThemeColors } from '@/state/ThemeProvider';
import { FOODS, FOOD_ORDER } from '@/features/care/careConstants';
import type { FeedId } from '@/features/care/careTypes';

/**
 * The custom food sprites (assets/foods/icons/outline/32px/custom/). Static
 * requires so Metro bundles each file; rendered at 32dp so the 32-texel art
 * maps to an integer texel-per-dpr ratio on every standard density.
 */
export const FOOD_SPRITE: Record<FeedId, number> = {
  'rice-ball': require('../../../assets/foods/icons/outline/32px/custom/rice-ball.png'),
  dumpling: require('../../../assets/foods/icons/outline/32px/custom/dumpling.png'),
  'spirit-fruit': require('../../../assets/foods/icons/outline/32px/custom/spirit-fruit.png'),
};

export function FoodTray({
  visible,
  balance,
  onClose,
  onFeed,
  busy,
  onFoodDragStart,
  onFoodDragMove,
  onFoodDragEnd,
}: {
  visible: boolean;
  balance: number;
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

  return (
    <Animated.View style={[styles.wrap, trayStyle]}>
      <View style={[styles.tray, { backgroundColor: C.surface, borderColor: C.outline, ...neoShadow(4, C.shadow) }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: C.navy }]} accessibilityRole="header">
            Feed your companion
          </Text>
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
        <View style={styles.foods}>
          {FOOD_ORDER.map((id) => {
            const food = FOODS[id];
            const affordable = food.cost === 0 || balance >= food.cost;
            return (
              <View
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`Feed ${food.name}, ${food.cost === 0 ? 'free' : `${food.cost} Inkbits`}, restores ${food.hunger} hunger${affordable ? '' : ', not enough Inkbits'}`}
                accessibilityState={{ disabled: busy }}
                style={[styles.food, { backgroundColor: affordable ? C.background : C.disabledBg, borderColor: C.outline }]}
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
                {food.cost === 0 ? (
                  <Text style={[styles.free, { color: C.success }]} numberOfLines={1}>
                    Free
                  </Text>
                ) : (
                  <View style={styles.price}>
                    <CurrencyIcon size={16} />
                    <Text style={[styles.priceText, { color: affordable ? C.navy : C.danger }]} numberOfLines={1}>
                      {food.cost}
                    </Text>
                  </View>
                )}
                <Text style={[styles.hunger, { color: affordable ? C.textFaint : C.danger }]} numberOfLines={1}>
                  {affordable ? `+${food.hunger} Hunger` : 'Not enough Inkbits'}
                </Text>
              </View>
            );
          })}
        </View>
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
      bottom: 100,
      maxWidth: 480,
      alignSelf: 'center',
      // Explicit stacking: the tray floats over the stage area, so it can
      // never depend on sibling order — and Android elevation pairs with the
      // zIndex tier (constants/z.ts) so native stacking stays correct too.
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
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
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
    foods: {
      flexDirection: 'row',
      gap: 8,
    },
    food: {
      flex: 1,
      minWidth: 0,
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: 8,
      paddingTop: 10,
      paddingBottom: 8,
      minHeight: 104,
    },
    foodIcon: {
      width: 40,
      height: 40,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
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
    free: {
      fontFamily: FONT.extrabold,
      fontSize: 12.5,
    },
    hunger: {
      fontFamily: FONT.semibold,
      fontSize: 9.5,
    },
  });
