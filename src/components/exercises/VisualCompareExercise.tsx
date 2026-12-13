/**
 * VisualCompareExercise renders the visual_compare type.
 *
 * Two options are drawn side by side as pure Views (no external images)
 * from their declarative VisualSpec: poster / slide / photo-frame / palette
 * layouts, bg + fg + accent colors, alignment, body scale, simulated text
 * contrast, simulated photo crop and optional clutter. The learner taps the
 * better-designed option; verdict colors follow the shared choice states.
 */

import { Fragment, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { VisualCompareQuestion, VisualSpec } from '@/types';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { PressableScale } from './motion';

/** Text opacity per declared contrast level (simulated, no color math). */
const CONTRAST_OPACITY: Record<'low' | 'ok' | 'high', number> = {
  low: 0.28,
  ok: 0.85,
  high: 1,
};

/** Horizontal offset of the simulated photo per crop quality. */
const CROP_OFFSET: Record<'center' | 'edge' | 'cut' | 'tight', { shift: number; scale: number }> = {
  center: { shift: 0, scale: 1 },
  edge: { shift: 14, scale: 1 },
  cut: { shift: 34, scale: 1 },
  tight: { shift: 0, scale: 0.55 },
};

export function VisualCompareExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<VisualCompareQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const [selectedId, setSelectedId] = useState<string | null>(savedPayload?.answerId ?? null);
  const locked = mode !== 'exam' && result !== null;

  const savedAnswerId = savedPayload?.answerId ?? null;
  const answered = savedAnswerId !== null;
  const dirty = mode === 'exam' && selectedId !== savedAnswerId;

  // The spec contract says exactly two options; defensive rendering keeps a
  // malformed question from crashing the lesson (only the first two render).
  const options = question.options.slice(0, 2);

  const borderFor = (optionId: string): string => {
    if (!locked) return optionId === selectedId ? C.primary : C.outline;
    if (optionId === question.correctAnswerId) return C.success;
    if (optionId === selectedId) return C.danger;
    return C.shadow;
  };

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {selectedId !== null
              ? 'Panel selected — tap the other one to switch, or check the answer.'
              : 'Compare both panels, then tap the design that follows the guidelines best.'}
          </Text>
        ) : null}
      </View>

      {/* Two annotated panels with a VS badge between them */}
      <View style={styles.row}>
        {options.map((option, index) => {
          const selected = option.id === selectedId;
          const correct = locked && option.id === question.correctAnswerId;
          const chosenWrong = locked && selected && !correct;
          return (
            <Fragment key={option.id}>
              {index > 0 ? (
                <View style={[styles.vsBadge, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Text style={[styles.vsText, { color: C.navy }]}>VS</Text>
                </View>
              ) : null}
              <PressableScale
                onPress={() => setSelectedId(option.id)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Option ${index + 1}: ${option.label}`}
                accessibilityState={{ disabled: locked, selected }}
                style={[
                  styles.optionFrame,
                  { backgroundColor: selected && !locked ? C.secondaryBlue : C.surface, borderColor: borderFor(option.id) },
                ]}
              >
                <View style={styles.optionHeader}>
                  <View
                    style={[
                      styles.optionBadge,
                      { backgroundColor: selected || correct ? C.primary : C.lockedBg, borderColor: C.outline },
                    ]}
                  >
                    <Text style={[styles.optionBadgeText, { color: selected || correct ? C.onFill : C.navy }]}>
                      {String.fromCharCode(65 + index)}
                    </Text>
                  </View>
                  <Text style={[styles.optionLabel, { color: C.navy }]} numberOfLines={2}>
                    {option.label}
                  </Text>
                  {selected && !locked ? (
                    <Ionicons name="checkmark-circle" size={16} color={C.primary} />
                  ) : null}
                </View>
                <VisualCard spec={option.spec} locked={locked} correct={correct} chosenWrong={chosenWrong} />
                {correct ? (
                  <View style={[styles.verdict, { backgroundColor: C.mint, borderColor: C.outline }]}>
                    <Ionicons name="checkmark-circle" size={13} color={C.success} />
                    <Text style={[styles.verdictText, { color: C.navy }]}>Correct choice</Text>
                  </View>
                ) : null}
                {chosenWrong ? (
                  <View style={[styles.verdict, { backgroundColor: C.coral, borderColor: C.outline }]}>
                    <Ionicons name="close-circle" size={13} color={C.danger} />
                    <Text style={[styles.verdictText, { color: C.navy }]}>Your choice</Text>
                  </View>
                ) : null}
              </PressableScale>
            </Fragment>
          );
        })}
      </View>

      {!locked ? (
        <NeoButton
          label={mode === 'exam' ? examCtaLabel(answered, dirty) : 'Check answer'}
          icon={mode === 'exam' ? 'save' : 'checkmark'}
          size="lg"
          fullWidth
          disabled={selectedId === null}
          onPress={() => {
            if (selectedId !== null) {
              onSubmit({ answerId: selectedId });
            }
          }}
        />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Spec-driven visual card (pure Views, no images)
// ---------------------------------------------------------------------------

function VisualCard({
  spec,
  locked,
  correct,
  chosenWrong,
}: {
  spec: VisualSpec;
  locked: boolean;
  correct: boolean;
  chosenWrong: boolean;
}) {
  const contrastOpacity = CONTRAST_OPACITY[spec.contrast ?? 'ok'];
  const alignment: 'flex-start' | 'center' | 'flex-end' =
    spec.alignment === 'center' ? 'center' : spec.alignment === 'right' ? 'flex-end' : 'flex-start';
  const textAlign: 'left' | 'center' | 'right' = spec.alignment ?? 'left';
  const bodyScale = spec.bodyScale ?? 1;
  const dimmed = locked && !correct && !chosenWrong;

  return (
    <View style={[cardStyles.root, { backgroundColor: spec.bg, opacity: dimmed ? 0.55 : 1 }]}>
      {/* Clutter overlay: fixed pseudo-random chips crowding the composition */}
      {spec.cluttered ? (
        <View style={cardStyles.clutterLayer} pointerEvents="none">
          <View style={[cardStyles.clutterChip, { backgroundColor: spec.fg, left: 6, top: 8 }]} />
          <View style={[cardStyles.clutterChip, { backgroundColor: spec.accent, right: 10, top: 16 }]} />
          <View style={[cardStyles.clutterChip, { backgroundColor: spec.fg, right: 26, bottom: 10 }]} />
          <View style={[cardStyles.clutterStripe, { backgroundColor: spec.accent, left: 0, bottom: 14 }]} />
        </View>
      ) : null}

      {spec.layout === 'poster' ? (
        <View style={[cardStyles.poster, { alignItems: alignment }]}>
          <View style={[cardStyles.posterBanner, { backgroundColor: spec.accent }]} />
          {spec.title ? (
            <Text
              style={[cardStyles.posterTitle, { color: spec.fg, opacity: contrastOpacity, textAlign, alignSelf: alignment }]}
              numberOfLines={2}
              maxFontSizeMultiplier={1}
            >
              {spec.title}
            </Text>
          ) : null}
          {spec.body ? (
            <Text
              style={[
                cardStyles.posterBody,
                { color: spec.fg, opacity: contrastOpacity, textAlign, alignSelf: alignment, fontSize: 10 * bodyScale, lineHeight: 14 * Math.max(bodyScale, 0.8) },
              ]}
              numberOfLines={4}
              maxFontSizeMultiplier={1}
            >
              {spec.body}
            </Text>
          ) : null}
        </View>
      ) : null}

      {spec.layout === 'slide' ? (
        <View style={cardStyles.slide}>
          <View style={[cardStyles.slideTitleBar, { backgroundColor: spec.accent }]}>
            {spec.title ? (
              <Text style={[cardStyles.slideTitle, { color: spec.bg, textAlign }]} numberOfLines={1} maxFontSizeMultiplier={1}>
                {spec.title}
              </Text>
            ) : null}
          </View>
          {spec.body ? (
            <Text
              style={[
                cardStyles.slideBody,
                { color: spec.fg, opacity: contrastOpacity, textAlign, alignSelf: alignment, fontSize: 10 * bodyScale, lineHeight: 15 * Math.max(bodyScale, 0.8) },
              ]}
              numberOfLines={4}
              maxFontSizeMultiplier={1}
            >
              {spec.body}
            </Text>
          ) : null}
          <View style={cardStyles.slideFooterRow}>
            <View style={[cardStyles.slideDot, { backgroundColor: spec.fg, opacity: contrastOpacity }]} />
            <View style={[cardStyles.slideDot, { backgroundColor: spec.fg, opacity: contrastOpacity }]} />
          </View>
        </View>
      ) : null}

      {spec.layout === 'photo-frame' ? (
        <View style={cardStyles.frameWrap}>
          <View style={[cardStyles.photoMat, { backgroundColor: spec.bg }]}>
            <View style={[cardStyles.photoClip, { backgroundColor: spec.accent }]}>
              {/* Simulated photo: an offset accent block whose position/scale
                  encodes the declared crop quality. */}
              <View
                style={[
                  cardStyles.photoSubject,
                  {
                    backgroundColor: spec.fg,
                    alignSelf: 'center',
                    width: `${Math.round(58 * CROP_OFFSET[spec.crop ?? 'center'].scale)}%`,
                    height: `${Math.round(58 * CROP_OFFSET[spec.crop ?? 'center'].scale)}%`,
                    marginTop: CROP_OFFSET[spec.crop ?? 'center'].shift,
                    marginHorizontal: CROP_OFFSET[spec.crop ?? 'center'].shift / 2,
                  },
                ]}
              />
            </View>
          </View>
          {spec.title ? (
            <Text style={[cardStyles.frameCaption, { color: spec.fg, opacity: contrastOpacity, textAlign }]} numberOfLines={1} maxFontSizeMultiplier={1}>
              {spec.title}
            </Text>
          ) : null}
          {spec.body ? (
            <Text
              style={[cardStyles.frameCaptionSub, { color: spec.fg, opacity: contrastOpacity, textAlign, fontSize: 9.5 * bodyScale }]}
              numberOfLines={2}
              maxFontSizeMultiplier={1}
            >
              {spec.body}
            </Text>
          ) : null}
        </View>
      ) : null}

      {spec.layout === 'palette' ? (
        <View style={cardStyles.palette}>
          <View style={[cardStyles.swatchBig, { backgroundColor: spec.bg, borderColor: spec.fg }]}>
            {spec.title ? (
              <Text style={[cardStyles.swatchTitle, { color: spec.fg, opacity: contrastOpacity, textAlign }]} numberOfLines={1} maxFontSizeMultiplier={1}>
                {spec.title}
              </Text>
            ) : null}
          </View>
          <View style={cardStyles.swatchRow}>
            <View style={[cardStyles.swatch, { backgroundColor: spec.fg }]} />
            <View style={[cardStyles.swatch, { backgroundColor: spec.accent }]} />
            <View style={[cardStyles.swatch, { backgroundColor: spec.fg, opacity: contrastOpacity }]} />
          </View>
          {spec.body ? (
            <Text
              style={[cardStyles.paletteBody, { color: spec.fg, opacity: contrastOpacity, textAlign, fontSize: 9.5 * bodyScale }]}
              numberOfLines={2}
              maxFontSizeMultiplier={1}
            >
              {spec.body}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    promptBlock: {
      gap: 4,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: SPACING.sm,
    },
    optionFrame: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      padding: SPACING.sm,
      gap: SPACING.xs,
    },
    optionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
    },
    optionBadge: {
      width: 24,
      height: 24,
      borderRadius: 8,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionBadgeText: {
      fontFamily: FONT.extrabold,
      fontSize: 11.5,
    },
    optionLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
      flex: 1,
      minWidth: 0,
    },
    vsBadge: {
      alignSelf: 'center',
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 2,
    },
    vsText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1,
    },
    verdict: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 3,
      alignSelf: 'flex-start',
    },
    verdictText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
  });

const cardStyles = StyleSheet.create({
  root: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
    height: 132,
    overflow: 'hidden',
  },
  clutterLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  clutterChip: {
    position: 'absolute',
    width: 22,
    height: 14,
    borderRadius: 3,
    opacity: 0.7,
  },
  clutterStripe: {
    position: 'absolute',
    width: 60,
    height: 6,
    borderRadius: 3,
    opacity: 0.55,
  },
  poster: {
    flex: 1,
    padding: 10,
    gap: 6,
    justifyContent: 'center',
  },
  posterBanner: {
    width: 46,
    height: 7,
    borderRadius: 3,
    marginBottom: 2,
  },
  posterTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 14,
    lineHeight: 18,
  },
  posterBody: {
    fontFamily: FONT.regular,
  },
  slide: {
    flex: 1,
    padding: 8,
    gap: 6,
  },
  slideTitleBar: {
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignSelf: 'stretch',
  },
  slideTitle: {
    fontFamily: FONT.bold,
    fontSize: 11,
  },
  slideBody: {
    fontFamily: FONT.regular,
    flex: 1,
  },
  slideFooterRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  slideDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  frameWrap: {
    flex: 1,
    padding: 8,
    gap: 5,
    justifyContent: 'center',
  },
  photoMat: {
    flex: 1,
    borderRadius: 4,
    borderWidth: 3,
    borderColor: 'rgba(0,0,0,0.25)',
    padding: 5,
  },
  photoClip: {
    flex: 1,
    borderRadius: 2,
    overflow: 'hidden',
  },
  photoSubject: {
    borderRadius: 2,
    minHeight: '58%',
  },
  frameCaption: {
    fontFamily: FONT.bold,
    fontSize: 10.5,
  },
  frameCaptionSub: {
    fontFamily: FONT.regular,
  },
  palette: {
    flex: 1,
    padding: 8,
    gap: 6,
    justifyContent: 'center',
  },
  swatchBig: {
    flex: 1,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  swatchTitle: {
    fontFamily: FONT.extrabold,
    fontSize: 11,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 5,
  },
  swatch: {
    flex: 1,
    height: 18,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  paletteBody: {
    fontFamily: FONT.regular,
  },
});
