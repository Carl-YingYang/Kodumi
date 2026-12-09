/**
 * Z-INDEX LADDER — single source of truth for explicit stacking control.
 *
 * Sheets and dialogs (BottomSheet, ConfirmDialog, the settings replay
 * overlay) are RN `Modal`s and are ALWAYS platform-topmost on native; on web
 * react-native-web portals them to document.body. The tokens below only
 * govern the elements that live INSIDE the normal view tree so their
 * relative order is intentional instead of incidental:
 *
 *   0  BASE      local backdrop layers (lesson-path connectors, pulse rings)
 *   10 NAV       primary interactive layers inside a content column
 *                (lesson-path nodes above their connectors/rings)
 *   20 STICKY    small labels that must stay above sibling content in their
 *                own component (CodeBlock language tag over the code scroll)
 *   30 FLOATING  decorative elements anchored to content that may poke
 *                outside their parent's box (Inkbits +/- floaters,
 *                CompanionStage hearts/Zzz, Home companion sidekick dock)
 *   40 OVERLAY   full-cover overlays INSIDE a component/sheet (ChestsModal
 *                reveal, CompanionSortMenu dropdown panel)
 *   45 CONFIRM   reserved for in-tree confirm layers (confirm dialogs are
 *                RN Modals today; the tier documents the next slot)
 *   50 TOAST     transient top-most feedback
 *
 * Android pairing: elevation renders shadows AND participates in stacking,
 * so `elevationFor(tier)` keeps the Android values in the same relative
 * order as the zIndex ladder (roughly tier / 10). Elements that only want a
 * decorative shadow (neoShadow in theme.ts) keep their own elevation and do
 * NOT participate in this ladder.
 */
export const Z = {
  BASE: 0,
  NAV: 10,
  STICKY: 20,
  FLOATING: 30,
  OVERLAY: 40,
  CONFIRM: 45,
  TOAST: 50,
} as const;

export type ZTier = keyof typeof Z;

/** Android elevation paired with each zIndex tier (keeps relative order). */
export const elevationFor = (tier: ZTier): number => Math.floor(Z[tier] / 10);
