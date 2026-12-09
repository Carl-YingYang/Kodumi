/**
 * FoodTray: the Feed flow. A COMPACT horizontal tray of the three foods
 * (icon, name, price with the Inkbits currency icon or "Free", and the
 * Hunger it restores) that slides up above the action dock.
 *
 * Layering: the tray renders OVER the stage area (it floats above the
 * companion's feet), so it carries an explicit zIndex: Z.OVERLAY paired
 * with the ladder's Android elevation (see constants/z.ts) — native
 * stacking can no longer depend on sibling order or ambient elevation.
 * The compact one-row layout keeps the companion's face, sprite reaction
 * and thought bubble fully visible while the tray is open; feeding closes
 * the tray so the eating animation and the bounded happy reaction play
 * unobstructed.
 *
 * Tap-to-feed is always available (accessibility first); drag-to-mouth is
 * layered on in the interactions phase. Paid foods are disabled with a
 * reason when the balance is short — the free Rice ball stays available no
 * matter what.
 */
import { useEffect, useMemo, useState } from 'react';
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

/** Food icons drawn with Ionicons (no new assets). */
export const FOOD_ICON: Record<FeedId, { icon: keyof typeof Ionicons.glyphMap; bg: keyof Palette }> = {
  'rice-ball': { icon: 'ellipse', bg: 'surface' },
  dumpling: { icon: 'ios-pizza' as keyof typeof Ionicons.glyphMap, bg: 'yellow' },
  'spirit-fruit': { icon: 'nutrition', bg: 'lavender' },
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
            const meta = FOOD_ICON[id];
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
                <View style={[styles.foodIcon, { backgroundColor: C[meta.bg], borderColor: C.outline }]}>
                  <Ionicons name={meta.icon} size={20} color={C.navy} />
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
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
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
