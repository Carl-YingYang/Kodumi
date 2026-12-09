/**
 * The Companion tab's ONE hero card — no buttons, no noise:
 *  - the equipped companion on a single interactive stage (tap = poke,
 *    press & hold = pet, drag = 8-way look-around, idle sleep/wake);
 *  - the stage itself is the accessible button ("Play with <name>") and
 *    exposes Poke/Cheer as accessibility actions, so removing the old
 *    Poke/Cheer buttons costs screen-reader users nothing;
 *  - name + rarity pips + ONE compact perk line (max 2 perks, abbreviated);
 *    the full perk list stays in the detail view;
 *  - a small "Tap to play" hint that disappears after the first interaction;
 *  - tapping the name row opens the companion's detail view.
 * Defaults to Kodumi when nothing is equipped.
 */
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '@/state/ThemeProvider';
import { useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { RarityPips } from './RarityPips';
import { CompanionStage, type CompanionStageHandle } from './CompanionStage';
import { PngCompanionStage, type PngCompanionStageHandle, pngStageAvailable } from './PngCompanionStage';
import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { perkLines } from '@/features/companions/power';
import {
  getCatalogCompanion,
  RARITY_LABELS,
  STARTER_COMPANION_ID,
  type CompanionEntry,
} from '@/features/companions/catalog';

/** Abbreviated perk parts for the compact hero line: "+15% Ink", "+12% XP",
 *  "-2 pts tax", "-5% chest". Max 2 — the full list lives in the detail view. */
function shortPerkParts(companion: CompanionEntry): string[] {
  return perkLines(companion.perk)
    .map((line) => line.replace('Inkbits', 'Ink').replace(' market tax', ' tax').replace(' chest prices', ' chest'))
    .slice(0, 2);
}

export function CompanionHeroCard({
  equippedId,
  onOpenDetail,
}: {
  equippedId: string | null;
  onOpenDetail: (id: string) => void;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const stageRef = useRef<CompanionStageHandle>(null);
  const pngStageRef = useRef<PngCompanionStageHandle>(null);
  const [hintVisible, setHintVisible] = useState(true);
  // Pause the animated hero while the tab is not focused.
  const isFocused = useIsFocused();

  const companion = (equippedId ? getCatalogCompanion(equippedId) : undefined) ?? getCatalogCompanion(STARTER_COMPANION_ID)!;
  const usesPng = pngStageAvailable(companion.id);
  const perk = shortPerkParts(companion);
  const hintOpacity = useSharedValue(1);

  const dismissHint = () => {
    if (!hintVisible) return;
    setHintVisible(false);
    hintOpacity.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) });
  };

  const hintStyle = useAnimatedStyle(() => ({ opacity: hintOpacity.value }));

  const stageA11y = {
    label: `Play with ${companion.name}`,
    onPoke: dismissHint,
    onCheer: dismissHint,
  };

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }]}>
      <Text style={[styles.kicker, { color: C.textMuted }]}>Equipped</Text>
      {usesPng ? (
        <PngCompanionStage
          ref={pngStageRef}
          companionId={companion.id}
          size={200}
          paused={!isFocused}
          onInteract={dismissHint}
          a11y={stageA11y}
        />
      ) : (
        <CompanionStage
          ref={stageRef}
          companionId={companion.id}
          size={128}
          expression="happy"
          onInteract={dismissHint}
          a11y={stageA11y}
        />
      )}
      <Pressable
        onPress={() => onOpenDetail(companion.id)}
        accessibilityRole="button"
        accessibilityLabel={`${companion.name}, ${RARITY_LABELS[companion.rarity]}, view details`}
        style={({ pressed }) => [styles.nameRow, pressed && styles.pressed]}
      >
        <Text style={[styles.name, { color: C.navy }]}>{companion.name}</Text>
        <View style={styles.metaLine}>
          <RarityPips rarity={companion.rarity} color={C.primary} emptyColor={C.outline} size={10} />
          {perk.length ? (
            <Text style={[styles.perkLine, { color: C.textMuted }]} numberOfLines={1}>
              {perk.join(' · ')}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {hintVisible ? (
        <Animated.View style={[styles.hint, hintStyle]} pointerEvents="none">
          <View style={[styles.hintBubble, { backgroundColor: C.yellow, borderColor: C.outline }]}>
            <Text style={[styles.hintText, { color: C.navy }]}>Tap to play</Text>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      paddingVertical: 16,
      paddingHorizontal: 16,
      gap: 8,
      ...neoShadow(4, C.shadow),
    },
    kicker: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    pressed: {
      opacity: 0.93,
    },
    nameRow: {
      alignItems: 'center',
      gap: 4,
      minHeight: 44,
      justifyContent: 'center',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 19,
    },
    metaLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      justifyContent: 'center',
      maxWidth: '100%',
    },
    perkLine: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      flexShrink: 1,
    },
    hint: {
      position: 'absolute',
      top: 52,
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
  });
