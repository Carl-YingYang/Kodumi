/**
 * CompanionArt: the single adapter between the catalog world and the two
 * renderer worlds. Companions with PNG art in the generated manifest
 * (kodumi, commit-phoenix, compile-dragon, kernel-kitsune, nebulumi,
 * root-stag) render through the efficient PixelCharacter PNG pipeline;
 * every other companion renders exactly as before through the code-drawn
 * PixelCompanion (fallback, unchanged behavior).
 */
import { PixelCharacter } from '@/components/characters/PixelCharacter';
import { hasCharacterArt, resolveCharacterState, type CharacterAnimState, type CharacterDirection } from '@/features/companions/characterManifest';
import type { FrameWindow, SleepPlayback } from '@/features/companions/characterPlayback';
import { resolveStageArtId } from '@/features/companions/stageArt';
import type { CareStage } from '@/features/care/careTypes';

import { PixelCompanion } from './PixelCompanion';

/** PNG animation states -> code-drawn expressions for the fallback path. */
const STATE_TO_EXPRESSION: Record<CharacterAnimState, 'neutral' | 'happy' | 'sad' | 'surprised' | 'sleepy'> = {
  idle: 'neutral',
  happy: 'happy',
  sad: 'sad',
  surprised: 'surprised',
  eating: 'happy',
  sleeping: 'sleepy',
};

export interface CompanionArtProps {
  companionId: string;
  /** Display box size in px. */
  size: number;
  /** Animate the idle loop (hero/detail). Grid cards stay static. */
  animate?: boolean;
  /** Animation state (PNG path); falls back per manifest for missing states. */
  state?: CharacterAnimState;
  /** 8-way look-around direction (PNG path only). */
  direction?: CharacterDirection | null;
  /** Care growth stage: stage-specific manifest art ("<id>@<stage>") is used
   *  when present, otherwise the baby art is the honest fallback. */
  stage?: CareStage | null;
  silhouette?: boolean;
  /** Gentle float loop (PNG path only, hero only). */
  floating?: boolean;
  paused?: boolean;
  fps?: number;
  onPress?: () => void;
  /** Fires on the first painted frame of the PNG path (cold-start metric). */
  onFirstPaint?: () => void;
  /** Optional playback controls (PNG path only — the code-drawn fallback
   *  has no frame lists and keeps its own bounded-expression contract):
   *  finite reaction loops, frame windows, two-phase sleep playback
   *  (sleep-intro 00-08 once, then the resting 05-08 loop), generation
   *  tokens. */
  frameWindow?: FrameWindow | null;
  sleepPlayback?: SleepPlayback | null;
  finite?: boolean;
  loops?: number;
  playbackId?: number;
  onPlaybackComplete?: () => void;
  /** Opt-in extra pixel-perfect scale step (PNG path only, e.g. 8 -> the
   *  baked x8 set). Default: standard ladder — existing screens unchanged. */
  upscaleTo?: number;
  accessibilityLabel?: string;
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
}

export function CompanionArt({
  companionId,
  size,
  animate = false,
  state = 'idle',
  direction = null,
  stage = null,
  silhouette = false,
  floating = false,
  paused = false,
  fps,
  onPress,
  onFirstPaint,
  frameWindow = null,
  sleepPlayback = null,
  finite = false,
  loops,
  playbackId = 0,
  onPlaybackComplete,
  upscaleTo,
  accessibilityLabel,
  style,
}: CompanionArtProps) {
  // Stage art convention: "<id>@<stage>" entries in the manifest win; the
  // base (baby) art is the fallback for every stage until real art exists.
  const artId = resolveStageArtId(companionId, stage);
  if (artId !== companionId) {
    return (
      <PixelCharacter
        companionId={artId}
        state={state}
        direction={direction}
        size={size}
        fps={fps ?? 8}
        paused={paused}
        silhouette={silhouette}
        floating={floating}
        animate={animate}
        onPress={onPress}
        onFirstPaint={onFirstPaint}
        frameWindow={frameWindow}
        sleepPlayback={sleepPlayback}
        finite={finite}
        loops={loops}
        playbackId={playbackId}
        onPlaybackComplete={onPlaybackComplete}
        upscaleTo={upscaleTo}
        accessibilityLabel={accessibilityLabel}
        style={style}
      />
    );
  }
  if (hasCharacterArt(companionId)) {
    return (
      <PixelCharacter
        companionId={companionId}
        state={state}
        direction={direction}
        size={size}
        fps={fps ?? 8}
        paused={paused}
        silhouette={silhouette}
        floating={floating}
        animate={animate}
        onPress={onPress}
        onFirstPaint={onFirstPaint}
        frameWindow={frameWindow}
        sleepPlayback={sleepPlayback}
        finite={finite}
        loops={loops}
        playbackId={playbackId}
        onPlaybackComplete={onPlaybackComplete}
        upscaleTo={upscaleTo}
        accessibilityLabel={accessibilityLabel}
        style={style}
      />
    );
  }
  // Code-drawn fallback: map the requested state onto the closest expression.
  return (
    <PixelCompanion
      companionId={companionId}
      size={size}
      expression={STATE_TO_EXPRESSION[state] ?? 'neutral'}
      silhouette={silhouette}
      animated={animate && !silhouette}
      flair={!silhouette}
      style={style}
    />
  );
}

/** Whether a companion animates through the PNG path (for screens that need
 *  to swap interaction stages, e.g. PngCompanionStage vs CompanionStage). */
export function companionUsesPngArt(companionId: string): boolean {
  return hasCharacterArt(companionId) && resolveCharacterState(companionId, 'idle') !== null;
}
