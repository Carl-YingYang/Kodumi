/**
 * Companion detail view on the shared BottomSheet shell. Back arrow / Esc /
 * Android-back / backdrop all close one level (back to the list). Interactive
 * stage for owned companions (silhouette when locked), expression previews,
 * capabilities, the fair-play line, "How to get" with REAL milestone progress
 * and claim, chest drop rates, and Equip/Unequip. (The "Sell in Market"
 * shortcut was removed with the Companion Market; "How to get" still links
 * to Chests, and the rarity guide lives on the info button.)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { RarityGuideSheet } from '@/components/market/MarketInfoSheets';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

import { CompanionStage, type CompanionStageHandle } from './CompanionStage';
import { PngCompanionStage, type PngCompanionStageHandle, pngStageAvailable } from './PngCompanionStage';
import { CHARACTER_STATES, type CharacterAnimState } from '@/features/companions/characterManifest';
import { CapabilityList } from './CapabilityList';
import { HowToGet } from './HowToGet';
import { RarityBadge } from '@/components/market/RarityBadge';
import { useMarketStore } from '@/features/market/marketStore';
import { useAppState } from '@/state/AppStateProvider';
import { playCompanionVoice, playEquipJingle } from '@/features/companions/sound/soundEngine';
import { COMPANION_VOICES } from '@/features/companions/sound/voices';
import {
  EXPRESSIONS,
  type Expression,
} from '@/features/companions/expressions';
import {
  STARTER_COMPANION_ID,
  getCatalogCompanion,
  RARITY_LABELS,
  RARITY_ORDER,
  type CompanionEntry,
} from '@/features/companions/catalog';

const EXPRESSION_ICONS: Record<Expression, keyof typeof Ionicons.glyphMap> = {
  neutral: 'ellipse-outline',
  happy: 'happy',
  excited: 'flame',
  love: 'heart',
  sleepy: 'moon',
  surprised: 'alert-circle',
  sad: 'sad',
  thinking: 'help-circle',
  proud: 'ribbon',
  wink: 'eye',
  blink: 'eye-off',
  dizzy: 'sparkles',
};

/** Double-tap guard window for the equip toggle (one jingle per action). */
const EQUIP_GUARD_MS = 300;

export function CompanionDetailModal({
  companionId,
  visible,
  onClose,
  onGoToChests,
}: {
  /** Currently open companion (null = closed). */
  companionId: string | null;
  visible: boolean;
  onClose: () => void;
  /** "Go to Chests" (HowToGet): navigate to the Market tab. */
  onGoToChests: () => void;
}) {
  const { data, actions } = useMarketStore();
  const { state: appState } = useAppState();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const stageRef = useRef<CompanionStageHandle>(null);
  const pngStageRef = useRef<PngCompanionStageHandle>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimNote, setClaimNote] = useState<string | null>(null);
  // Rarity guide relocated here after the Companion Market removal.
  const [guideOpen, setGuideOpen] = useState(false);

  // Equip double-tap guard + "Hear voice" flick bookkeeping (phase 6b).
  const lastEquipAt = useRef(0);
  const hearVoiceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restingExprRef = useRef<Expression>('happy');
  const restingStateRef = useRef<CharacterAnimState>('happy');

  const companion: CompanionEntry | undefined = companionId ? getCatalogCompanion(companionId) : undefined;
  const owned = Boolean(companionId && data.owned.includes(companionId));
  const isEquipped = companionId !== null && data.equipped === companionId;
  const claimed = Boolean(companionId && data.claimed.includes(companionId));
  const usesPng = companion ? pngStageAvailable(companion.id) : false;

  useEffect(() => {
    return () => {
      if (hearVoiceTimer.current) clearTimeout(hearVoiceTimer.current);
    };
  }, []);

  /**
   * Equip / Unequip toggle. One jingle per action: the jingle plays for the
   * companion that ENDS UP equipped (unequip resolves to the starter), and a
   * short guard window swallows rapid double-taps (phase 1 busy pattern).
   */
  const handleEquipToggle = useCallback(() => {
    if (!companion) return;
    const now = Date.now();
    if (now - lastEquipAt.current < EQUIP_GUARD_MS) return;
    lastEquipAt.current = now;
    const targetId = isEquipped ? STARTER_COMPANION_ID : companion.id;
    actions.equip(targetId);
    playEquipJingle(targetId);
  }, [actions, companion, isEquipped]);

  const handleHearVoice = useCallback(() => {
    if (!companion) return;
    if (hearVoiceTimer.current) clearTimeout(hearVoiceTimer.current);
    playCompanionVoice(companion.id);
    const motifMs = (() => {
      const def = COMPANION_VOICES[companion.id];
      return def ? def.motif.length * def.noteMs + 260 : 1000;
    })();
    if (usesPng) {
      pngStageRef.current?.setAnimatedState('happy');
      hearVoiceTimer.current = setTimeout(() => {
        hearVoiceTimer.current = null;
        pngStageRef.current?.setAnimatedState(restingStateRef.current);
      }, motifMs);
      return;
    }
    stageRef.current?.setExpression('happy');
    hearVoiceTimer.current = setTimeout(() => {
      hearVoiceTimer.current = null;
      stageRef.current?.setExpression(restingExprRef.current); // null-guarded ref
    }, motifMs);
  }, [companion, usesPng]);

  const handleClaim = useCallback(() => {
    if (!companionId || claiming) return;
    setClaiming(true);
    const ok = actions.claimMilestone(companionId);
    setClaiming(false);
    if (ok) {
      setClaimNote(`${companion?.name ?? 'Friend'} joined your collection!`);
      if (usesPng) {
        pngStageRef.current?.cheer();
      } else {
        // cheer() is a bounded reaction — the resting expression is restored
        // when it ends (no permanent expression change).
        stageRef.current?.cheer();
      }
      setTimeout(() => setClaimNote(null), 3200);
    }
  }, [actions, claiming, companion, companionId, usesPng]);

  const stepBack = useCallback(() => onClose(), [onClose]);

  if (!companion) {
    return (
      <BottomSheet
        visible={visible}
        onClose={onClose}
        onStepBack={stepBack}
        accessibilityLabel="Companion details"
        nativeId="companion-detail-modal"
      >
        <View style={styles.headerRow}>
          <HeaderBack onPress={stepBack} C={C} />
        </View>
        <Text style={[styles.emptyText, { color: C.textMuted }]}>This companion is not in the catalog.</Text>
      </BottomSheet>
    );
  }

  const rank = RARITY_ORDER.indexOf(companion.rarity) + 1;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onStepBack={stepBack}
      accessibilityLabel={`Companion details, ${companion.name}`}
      nativeId={`companion-detail-${companion.id}`}
    >
      {/* Header: back arrow returns to the list */}
      <View style={styles.headerRow}>
        <HeaderBack onPress={stepBack} C={C} />
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            {companion.name}
          </Text>
          <Text style={[styles.headerSubtitle, { color: C.textMuted }]} numberOfLines={1}>
            {companion.species}
          </Text>
        </View>
        <Pressable
          onPress={() => setGuideOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open the rarity guide"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="information-circle" size={18} color={C.navy} />
        </Pressable>
        <Pressable
          onPress={stepBack}
          accessibilityRole="button"
          accessibilityLabel="Close companion details"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
        >
          <Ionicons name="close" size={18} color={C.navy} />
        </Pressable>
      </View>

      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Stage (interactive when owned, silhouette when locked). PNG-art
            companions use PngCompanionStage; the other 14 keep CompanionStage. */}
        <View style={[styles.stageCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          {usesPng ? (
            <PngCompanionStage
              key={companion.id}
              ref={pngStageRef}
              companionId={companion.id}
              size={160}
              silhouette={!owned}
              paused={!visible}
            />
          ) : (
            <CompanionStage
              key={companion.id}
              ref={stageRef}
              companionId={companion.id}
              size={160}
              expression={owned ? 'happy' : 'neutral'}
              silhouette={!owned}
              paused={!visible}
            />
          )}
          {owned ? (
            <View style={styles.stageActions}>
              <NeoButton
                label="Poke"
                size="sm"
                variant="secondary"
                onPress={() => (usesPng ? pngStageRef.current?.poke() : stageRef.current?.poke())}
              />
              <NeoButton
                label="Pet (hold)"
                size="sm"
                variant="secondary"
                onPress={() => {}}
                onPressIn={() => (usesPng ? pngStageRef.current?.petStart() : stageRef.current?.petStart())}
                onPressOut={() =>
                  usesPng
                    ? pngStageRef.current?.petEnd()
                    : stageRef.current?.petEnd()
                }
              />
              <NeoButton
                label="Cheer"
                size="sm"
                variant="secondary"
                onPress={() => (usesPng ? pngStageRef.current?.cheer() : stageRef.current?.cheer())}
              />
            </View>
          ) : null}
          {owned && usesPng ? (
            <View style={styles.expressionRow}>
              {CHARACTER_STATES.map((animState) => (
                <Pressable
                  key={animState}
                  onPress={() => {
                    restingStateRef.current = animState;
                    pngStageRef.current?.setAnimatedState(animState);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Preview animation state: ${animState}`}
                  style={({ pressed }) => [
                    styles.stateButton,
                    pressed && styles.pressed,
                    { backgroundColor: C.lockedBg, borderColor: C.outline },
                  ]}
                >
                  <Text style={[styles.stateButtonText, { color: C.navy }]} numberOfLines={1}>
                    {animState}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : owned && !usesPng ? (
            <View style={styles.expressionRow}>
              {EXPRESSIONS.map((expr) => (
                <Pressable
                  key={expr}
                  onPress={() => {
                    restingExprRef.current = expr;
                    stageRef.current?.setExpression(expr);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Preview expression: ${expr}`}
                  style={({ pressed }) => [
                    styles.expressionButton,
                    pressed && styles.pressed,
                    { backgroundColor: C.lockedBg, borderColor: C.outline },
                  ]}
                >
                  <Ionicons name={EXPRESSION_ICONS[expr]} size={15} color={C.navy} />
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* Identity */}
        <View style={styles.identity}>
          <View style={styles.identityRow}>
            <RarityBadge rarity={companion.rarity} tone="solid" />
            <Text style={[styles.accessibleRank, { color: C.textFaint }]}>
              {RARITY_LABELS[companion.rarity]}, {rank} of {RARITY_ORDER.length}
            </Text>
          </View>
          <Text style={[styles.blurb, { color: C.textMuted }]}>{companion.blurb}</Text>
          <Text style={[styles.accessoryLine, { color: C.textFaint }]}>Charm: {companion.accessory}</Text>
        </View>

        {/* Status note */}
        {isEquipped ? (
          <View style={[styles.statusNote, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="checkmark-circle" size={15} color={C.navy} />
            <Text style={[styles.statusNoteText, { color: C.navy }]}>
              Equipped - its perk is the only one that applies.
            </Text>
          </View>
        ) : owned ? (
          <View style={[styles.statusNote, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="bed" size={15} color={C.textMuted} />
            <Text style={[styles.statusNoteText, { color: C.textMuted }]}>
              Resting - its needs pause while another companion is equipped.
            </Text>
          </View>
        ) : claimed ? (
          <View style={[styles.statusNote, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="time" size={15} color={C.textMuted} />
            <Text style={[styles.statusNoteText, { color: C.textMuted }]}>Milestone claimed - meet the requirement again via chests!</Text>
          </View>
        ) : (
          <View style={[styles.statusNote, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <Ionicons name="lock-closed" size={15} color={C.textMuted} />
            <Text style={[styles.statusNoteText, { color: C.textMuted }]}>
              Locked - the silhouette hides the art, but rarity, capabilities and how to get it stay visible.
            </Text>
          </View>
        )}

        {claimNote ? (
          <View style={[styles.statusNote, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Ionicons name="sparkles" size={15} color={C.navy} />
            <Text style={[styles.statusNoteText, { color: C.navy }]} accessibilityLiveRegion="polite">
              {claimNote}
            </Text>
          </View>
        ) : null}

        <CapabilityList companion={companion} equippedId={data.equipped} />

        <HowToGet
          companion={companion}
          appState={appState}
          claimed={claimed}
          claiming={claiming}
          onClaim={handleClaim}
          onGoToChests={onGoToChests}
        />

        {/* Actions */}
        <View style={styles.actions}>
          {owned ? (
            <NeoButton
              label={
                isEquipped
                  ? companion.id === STARTER_COMPANION_ID
                    ? 'Equipped'
                    : 'Unequip'
                  : 'Equip'
              }
              icon={isEquipped ? 'star-outline' : 'star'}
              variant={isEquipped ? 'secondary' : 'primary'}
              fullWidth
              disabled={isEquipped && companion.id === STARTER_COMPANION_ID}
              onPress={handleEquipToggle}
            />
          ) : (
            <NeoButton
              label="Locked"
              icon="lock-closed"
              variant="secondary"
              fullWidth
              disabled
              onPress={() => {}}
            />
          )}
          {owned ? (
            <NeoButton
              label={`Hear ${companion.name}'s voice`}
              icon="volume-high-outline"
              size="sm"
              variant="secondary"
              fullWidth
              onPress={handleHearVoice}
            />
          ) : null}
        </View>
      </ScrollView>

      {/* Rarity guide: reachable from the header info button. */}
      <RarityGuideSheet visible={guideOpen} onClose={() => setGuideOpen(false)} />
    </BottomSheet>
  );
}

function HeaderBack({ onPress, C }: { onPress: () => void; C: Palette }) {
  const backStyles = useMemo(
    () =>
      StyleSheet.create({
        back: {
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
      }),
    [],
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Back to the companion list"
      style={({ pressed }) => [backStyles.back, pressed && backStyles.pressed, { borderColor: C.outline, backgroundColor: C.surface }]}
    >
      <Ionicons name="arrow-back" size={18} color={C.navy} />
    </Pressable>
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
      opacity: 0.93,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    back: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stageCard: {
      alignItems: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
    },
    stageActions: {
      flexDirection: 'row',
      gap: 8,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    expressionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 6,
    },
    expressionButton: {
      width: 44,
      height: 36,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stateButton: {
      minWidth: 44,
      height: 36,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 10,
    },
    stateButtonText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      textTransform: 'capitalize',
    },
    identity: {
      alignItems: 'center',
      gap: 6,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    accessibleRank: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    blurb: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      textAlign: 'center',
    },
    accessoryLine: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
    },
    statusNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    statusNoteText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      flex: 1,
    },
    actions: {
      gap: SPACING.sm,
    },
    emptyText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      paddingVertical: SPACING.lg,
    },
  });
