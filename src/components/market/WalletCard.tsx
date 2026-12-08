import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { InkbitsAmount } from './InkbitsAmount';

export interface WalletCardProps {
  balance: number;
  onHowToEarn: () => void;
}

/**
 * The ONE compact wallet card on the Market hub: large animated Inkbits
 * balance plus the "How to earn" affordance opening the earning info sheet.
 */
export function WalletCard({ balance, onHowToEarn }: WalletCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View
      style={[styles.card, { backgroundColor: C.inkbitSoft, borderColor: C.outline }, neoShadow(3, C.shadow)]}
    >
      <InkbitsAmount value={balance} variant="large" />
      <Pressable
        onPress={onHowToEarn}
        accessibilityRole="button"
        accessibilityLabel="How to earn Inkbits, opens info sheet"
        style={({ pressed }) => [styles.earnButton, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
      >
        <Ionicons name="information-circle" size={16} color={C.navy} />
        <Text style={[styles.earnText, { color: C.navy }]}>How to earn</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    earnButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      paddingVertical: 7,
      minHeight: 34,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    earnText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
