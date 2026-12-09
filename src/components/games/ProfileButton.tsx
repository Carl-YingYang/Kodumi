import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PixelCompanion } from '@/components/companions/PixelCompanion';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useMarketStore } from '@/features/market/marketStore';
import { STARTER_COMPANION_ID, getCatalogCompanion } from '@/features/companions/catalog';

export interface ProfileButtonProps {
  displayName: string;
  onPress?: () => void;
}

/**
 * The Games/Companions title row's profile button: circular avatar of the
 * EQUIPPED companion (market store single source of truth; falls back to the
 * starter while market data is not ready or the id is unknown) plus the
 * truncated display name. Minimum 44px tap target.
 */
export const ProfileButton = forwardRef<React.ElementRef<typeof Pressable>, ProfileButtonProps>(
  function ProfileButton({ displayName, onPress }, ref) {
    const C = useThemeColors();
    const styles = useMemo(() => makeStyles(C), [C]);
    const { data: marketData } = useMarketStore();

    const equippedCompanionId =
      marketData.equipped && getCatalogCompanion(marketData.equipped)
        ? marketData.equipped
        : STARTER_COMPANION_ID;

    const label = `Profile, ${displayName}`;

    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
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
        <Text style={[styles.name, { color: C.navy }]} numberOfLines={1}>
          {displayName}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={C.textMuted} />
      </Pressable>
    );
  },
);

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingLeft: 4,
      paddingRight: SPACING.sm,
      minHeight: 44,
      maxWidth: 190,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    name: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flexShrink: 1,
      minWidth: 0,
    },
  });
