/**
 * CompanionMascot: THE learning mascot. Every learning surface (lesson quest
 * card, results hero, fix loop, feedback footer, exam results, onboarding,
 * games) renders the player's EQUIPPED companion through this one component
 * instead of the legacy `CharacterStage`/`AnimatedSprite` squid sprites.
 *
 * - Companion id resolution: an explicit `companionId` prop wins (onboarding
 *   pins Kodumi because nothing is equipped yet); otherwise the market
 *   store's equipped companion is used; the starter (Kodumi) is the final
 *   fallback so a guest can never see an empty stage.
 * - Rendering goes through `CompanionArt`, so companions with PNG art in the
 *   generated manifest (kodumi, bytecat, loopy, nibble, ...) use the pixel
 *   pipeline and every other catalog companion falls back to the code-drawn
 *   renderer automatically - no special cases here.
 * - State API: `idle | happy | sad | surprised | celebrate` (celebrate =
 *   happy + a one-shot sparkle burst via `burstKey`).
 * - Reduced motion: loops are disabled and the celebrate burst is skipped
 *   (the mascot still shows the correct static frame).
 */
import { memo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { CompanionArt } from '@/components/companions/CompanionArt';
import { STARTER_COMPANION_ID } from '@/features/companions/catalog';
import type { CharacterAnimState } from '@/features/companions/characterManifest';
import { useMarketStore } from '@/features/market/marketStore';

import { PixelParticles } from './PixelParticles';

export type MascotState = 'idle' | 'happy' | 'sad' | 'surprised' | 'celebrate';

/** Mascot state -> PNG animation state (celebrate renders the happy frames). */
const STATE_TO_ART: Record<MascotState, CharacterAnimState> = {
  idle: 'idle',
  happy: 'happy',
  sad: 'sad',
  surprised: 'surprised',
  celebrate: 'happy',
};

export interface CompanionMascotProps {
  state?: MascotState;
  /** Display box size in px (64-192; sizes follow the pixel-perfect ladder). */
  size?: number;
  /**
   * Animate the current state's frame loop. Decorative placements (quest
   * card, feedback footer) pass false for a static single frame.
   */
  animate?: boolean;
  /** Increment to fire the celebrate sparkle burst (state must be 'celebrate'). */
  burstKey?: number;
  /**
   * Explicit companion id. Omit (or null) to render the EQUIPPED companion
   * from the market store, falling back to the starter Kodumi.
   */
  companionId?: string | null;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

function CompanionMascotImpl({
  state = 'idle',
  size = 96,
  animate = true,
  burstKey = 0,
  companionId = null,
  accessibilityLabel,
  style,
}: CompanionMascotProps) {
  const reducedMotion = useReducedMotion();
  const { ready, data } = useMarketStore();

  const resolvedId =
    companionId ?? (ready && data.equipped ? data.equipped : STARTER_COMPANION_ID);
  const motionAllowed = animate && !reducedMotion;
  const celebrate = state === 'celebrate';
  const showBurst = celebrate && !reducedMotion && burstKey > 0;

  return (
    <View
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
      accessibilityRole="image"
      accessibilityLabel={
        accessibilityLabel ?? `Your companion ${resolvedId} ${state === 'celebrate' ? 'celebrating' : state}`
      }
    >
      <CompanionArt
        companionId={resolvedId}
        size={size}
        state={STATE_TO_ART[state]}
        animate={motionAllowed}
        floating={motionAllowed && state === 'idle'}
      />
      {showBurst ? (
        <PixelParticles
          burst={burstKey}
          spread={size * 0.62}
          size={Math.max(16, Math.round(size * 0.14))}
          count={size >= 160 ? 12 : 8}
        />
      ) : null}
    </View>
  );
}

/**
 * Memoized: the equipped companion rarely changes mid-screen, and parents
 * re-render often (timers, session state). Different ids/still props create
 * new elements as usual.
 */
export const CompanionMascot = memo(CompanionMascotImpl);
