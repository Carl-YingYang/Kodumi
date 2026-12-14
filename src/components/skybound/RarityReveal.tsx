import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  ReduceMotion,
  ZoomIn,
} from 'react-native-reanimated';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { NO_LIFT, RARITY_TIERS } from '@/features/skybound/data/rarityTiers';
import type { RevealInfo } from '@/features/skybound/hooks/useSkyboundGame';

/**
 * Rarity reveal: tier badge, points and altitude gained, shown while the
 * balloon ascends. Distinct colors per tier; Starbound gets a flash overlay.
 */

export interface RarityRevealProps {
  reveal: RevealInfo;
  onContinue: () => void;
  isLastRound: boolean;
}

export function RarityReveal({ reveal, onContinue, isLastRound }: RarityRevealProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const tier = reveal.outcome.tier ? RARITY_TIERS[reveal.outcome.tier] : NO_LIFT;
  const isStarbound = reveal.outcome.tier === 'starbound';

  const reasonLine =
    reveal.outcome.noLiftReason === 'timeout'
      ? 'Time ran out - the burner stayed cold.'
      : reveal.outcome.noLiftReason === 'empty'
        ? 'No answer typed - no lift gained.'
        : reveal.outcome.unrecognized
          ? "Hmm, that answer isn't in the flight log yet."
          : reveal.outcome.noLiftReason === 'wrong'
            ? 'Not this time - the balloon holds its height.'
            : null;

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      {isStarbound ? <Animated.View entering={ZoomIn.duration(250).reduceMotion(ReduceMotion.System)} style={[styles.flash, { backgroundColor: 'rgba(247,179,43,0.28)' }]} pointerEvents="none" /> : null}
      <Animated.View entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)} style={[styles.card, { backgroundColor: C.surface }]}>
        <View style={[styles.badge, { backgroundColor: tier.softColor }]}>
          <Text style={[styles.badgeText, { color: C.navy }]}>{tier.label.toUpperCase()}</Text>
        </View>
        <Text style={styles.pointsText}>
          {reveal.outcome.points > 0 ? `+${reveal.outcome.points} points` : 'No lift'}
        </Text>
        <Text style={styles.altitudeText}>
          {reveal.altitudeGained > 0
            ? `+${reveal.altitudeGained.toLocaleString('en-US')} m altitude`
            : 'The balloon stays at its altitude'}
        </Text>
        <Text style={styles.flavorText}>{reasonLine ?? tier.flavor}</Text>
        {reveal.outcome.matchedCanonical ? (
          <Text style={styles.matchText}>Answer: {reveal.outcome.matchedCanonical}</Text>
        ) : null}
        {reveal.galaxyReached ? (
          <Text style={styles.galaxyText}>The galaxy opens above you...</Text>
        ) : null}
        <NeoButton
          label={isLastRound ? 'See results' : 'Keep climbing'}
          icon={isLastRound ? 'flag' : 'arrow-up'}
          variant="primary"
          fullWidth
          onPress={onContinue}
          style={{ marginTop: SPACING.lg }}
        />
      </Animated.View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'flex-end',
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.lg,
    },
    flash: {
      ...StyleSheet.absoluteFillObject,
    },
    card: {
      borderWidth: 2.5,
      borderColor: C.outline,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      alignItems: 'center',
      ...neoShadow(5, C.shadow),
    },
    badge: {
      borderWidth: 2,
      borderColor: C.outline,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 14,
      paddingVertical: 5,
    },
    badgeText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      letterSpacing: 1.5,
    },
    pointsText: {
      fontFamily: FONT.extrabold,
      fontSize: 24,
      color: C.navy,
      marginTop: SPACING.md,
    },
    altitudeText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.success,
      marginTop: 2,
    },
    flavorText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    matchText: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.navy,
      opacity: 0.75,
      marginTop: 4,
    },
    galaxyText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.gold,
      marginTop: SPACING.sm,
    },
  });
