import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { PixelCompanion } from '@/components/companions/PixelCompanion';
import { RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';

export interface AvatarButtonProps {
  displayName: string;
  onPress?: () => void;
}

/**
 * Avatar-only profile button for the Market header (44px tap target).
 * Avatar follows the market store's EQUIPPED companion (single source of
 * truth; falls back to the starter while market data is not ready or the id
 * is unknown).
 */
export function AvatarButton({ displayName, onPress }: AvatarButtonProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { data: marketData } = useMarketStore();

  const equippedCompanionId =
    marketData.equipped && getCatalogCompanion(marketData.equipped)
      ? marketData.equipped
      : STARTER_COMPANION_ID;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Profile, ${displayName}`}
      accessibilityHint="Opens your profile"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: C.surface, borderColor: C.outline },
        neoShadow(2, C.shadow),
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
        <PixelCompanion companionId={equippedCompanionId} size={32} />
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    button: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
  });
