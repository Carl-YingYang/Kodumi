/**
 * Stage art lookup. Companion care stages (baby/teen/adult/max) may have
 * dedicated art in the generated manifest under the "<id>@<stage>" naming
 * convention once that art is produced. TODAY only baby art exists, so every
 * stage falls back to the companion's base art — no fake upscaled "teen"
 * sprites are invented. The UI shows the stage through a badge instead.
 */
import { CHARACTER_ART, hasCharacterArt } from '@/features/companions/characterManifest';
import type { CareStage } from '@/features/care/careTypes';

/**
 * The manifest art id for a companion at a care stage: `<id>@<stage>` when
 * that art exists, otherwise the base id (baby art fallback).
 */
export function resolveStageArtId(companionId: string, stage: CareStage | null | undefined): string {
  if (!stage || stage === 'baby') return companionId;
  const staged = `${companionId}@${stage}`;
  return hasCharacterArt(staged) ? staged : companionId;
}

/** Whether dedicated art exists for this companion+stage pair. */
export function hasStageArt(companionId: string, stage: CareStage | null | undefined): boolean {
  return resolveStageArtId(companionId, stage) !== companionId;
}

/** Dev-time helper for QA: lists the stage art conventions currently baked. */
export function stageArtConvention(companionId: string): string[] {
  const ids = Object.keys(CHARACTER_ART);
  return ids.filter((id) => id.startsWith(`${companionId}@`));
}
