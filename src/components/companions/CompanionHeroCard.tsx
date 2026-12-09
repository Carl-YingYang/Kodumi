/**
 * The Companion tab's ONE hero card: the equipped companion on an interactive
 * stage with its name, RarityBadge, active perk line and a dismissible
 * "Tap me!" hint. Defaults to Kodumi when nothing is equipped.
 */
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '@/state/ThemeProvider';
import { useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CompanionStage, type CompanionStageHandle } from './CompanionStage';
import { PngCompanionStage, type PngCompanionStageHandle, pngStageAvailable } from './PngCompanionStage';
import { RarityBadge } from '@/components/market/RarityBadge';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { perkLine } from '@/features/companions/power';
import { getCatalogCompanion, STARTER_COMPANION_ID } from '@/features/companions/catalog';

export function CompanionHeroCard({ equippedId }: { equippedId: string | null }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const stageRef = useRef<CompanionStageHandle>(null);
  const pngStageRef = useRef<PngCompanionStageHandle>(null);
  const [hintVisible, setHintVisible] = useState(true);
  // Pause the animated hero while the tab is not focused.
  const isFocused = useIsFocused();

  const companion = (equippedId ? getCatalogCompanion(equippedId) : undefined) ?? getCatalogCompanion(STARTER_COMPANION_ID)!;
  const usesPng = pngStageAvailable(companion.id);
  const hintOpacity = useSharedValue(1);

  const dismissHint = () => {
    if (!hintVisible) return;
    setHintVisible(false);
    hintOpacity.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) });
  };

  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Text style={[styles.kicker, { color: C.textMuted }]}>Currently equipped</Text>
      {usesPng ? (
        <PngCompanionStage
          ref={pngStageRef}
          companionId={companion.id}
          size={128}
          paused={!isFocused}
          onInteract={dismissHint}
        />
      ) : (
        <CompanionStage
          ref={stageRef}
          companionId={companion.id}
          size={128}
          expression="happy"
          onInteract={dismissHint}
        />
      )}
      <View style={styles.nameRow}>
        <Text style={[styles.name, { color: C.navy }]}>{companion.name}</Text>
        <RarityBadge rarity={companion.rarity} tone="solid" />
      </View>
      <Text style={[styles.perkLine, { color: C.textMuted }]} numberOfLines={2}>
        {perkLine(companion.id)}
      </Text>
      {hintVisible ? (
        <Animated.View style={[styles.hint, hintStyle]} pointerEvents="none">
          <View style={[styles.hintBubble, { backgroundColor: C.yellow, borderColor: C.outline }]}>
            <Text style={[styles.hintText, { color: C.navy }]}>Tap me! Hold to pet.</Text>
          </View>
        </Animated.View>
      ) : null}
      <View style={styles.quickActions}>
        <NeoButton
          label="Poke"
          icon="hand-left"
          size="sm"
          variant="secondary"
          onPress={() => (usesPng ? pngStageRef.current?.poke() : stageRef.current?.poke())}
        />
        <NeoButton
          label="Cheer"
          icon="happy"
          size="sm"
          variant="secondary"
          onPress={() => (usesPng ? pngStageRef.current?.cheer() : stageRef.current?.cheer())}
        />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      paddingVertical: SPACING_V,
      paddingHorizontal: SPACING_H,
      gap: 8,
      ...neoShadow(4, C.shadow),
    },
    kicker: {
      fontFamily: FONT.bold,
      fontSize: 11,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    perkLine: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      textAlign: 'center',
    },
    hint: {
      position: 'absolute',
      top: 46,
      right: 18,
    },
    hintBubble: {
      borderWidth: 2,
      borderRadius: 14,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    hintText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    quickActions: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 2,
    },
  });

const SPACING_V = 16;
const SPACING_H = 16;
