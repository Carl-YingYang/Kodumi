/**
 * SortBucketsExercise (interactive coverage phase): tap an item chip, then
 * the bucket it belongs to. Visual metaphor: a chip TRAY of loose items above
 * drop-zone BUCKETS with accent-tinted headers; a held chip highlights every
 * bucket as a drop target. Tap-first by design — the accessible path IS the
 * primary path (no drag anywhere), targets are >= 44dp, no text inputs so
 * the keyboard can never cover it. Placed items can be removed by tapping
 * them inside the bucket.
 *
 * Resume-safe: internal state seeds from `savedPayload.placement` (exam
 * resume and Previous/Next navigation). Submits `{ placement: Record<itemId,
 * bucketId> }` once, and only when EVERY item is placed (validation treats
 * missing placements as wrong — no silent skips).
 */
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SortBucketsQuestion } from '@/types';
import { NeoButton } from '@/components/ui/NeoButton';
import { PopIn, PressableScale } from './motion';

export function SortBucketsExercise({
  question,
  onSubmit,
  result,
  mode = 'practice',
  savedPayload,
}: ExerciseProps<SortBucketsQuestion>) {
  const C = useThemeColors();
  const styles = useMemo(() => ({ ...makeExerciseStyles(C), ...makeStyles(C) }), [C]);
  const locked = mode !== 'exam' && result !== null;

  const [placement, setPlacement] = useState<Record<string, string>>(() => {
    const saved: Record<string, string> = {};
    const source = savedPayload?.placement ?? {};
    for (const item of question.items) if (source[item.id]) saved[item.id] = source[item.id];
    return saved;
  });
  const [pickedItem, setPickedItem] = useState<string | null>(null);

  const savedPlacement = savedPayload?.placement ?? null;
  const answered = savedPlacement !== null && question.items.every((i) => Boolean(savedPlacement[i.id]));
  const dirty =
    mode === 'exam' &&
    savedPlacement !== null &&
    question.items.some((i) => savedPlacement[i.id] !== placement[i.id]);

  const unplaced = question.items.filter((i) => placement[i.id] === undefined);
  const complete = unplaced.length === 0;

  /** Accent rotation so every bucket reads as its own drop zone. */
  const bucketAccents = [C.secondaryBlue, C.lavender, C.mint, C.yellow];

  const submit = () => {
    if (locked || !complete) return;
    onSubmit({ placement: { ...placement } });
  };

  const tapItem = (itemId: string) => {
    if (locked) return;
    if (pickedItem === itemId) {
      setPickedItem(null);
      return;
    }
    setPickedItem(itemId);
  };

  const tapBucket = (bucketId: string) => {
    if (locked || pickedItem === null) return;
    setPlacement((prev) => ({ ...prev, [pickedItem]: bucketId }));
    setPickedItem(null);
  };

  const removeFromBucket = (itemId: string) => {
    if (locked) return;
    setPlacement((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    setPickedItem(null);
  };

  const pickedText = pickedItem !== null
    ? question.items.find((i) => i.id === pickedItem)?.text ?? ''
    : '';

  return (
    <View style={styles.container}>
      {/* Prompt + live hint travel together (one gap, no negative margins) */}
      <View style={styles.promptBlock}>
        <Text style={styles.prompt}>{question.prompt}</Text>
        {!locked ? (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {pickedItem !== null
              ? `Holding "${pickedText}" — now tap the bucket it belongs to.`
              : `Tap an item, then its bucket. ${question.items.length - unplaced.length}/${question.items.length} sorted.`}
          </Text>
        ) : null}
      </View>

      {/* Unplaced items tray */}
      {unplaced.length > 0 ? (
        <View style={[styles.itemTray, { borderColor: C.outline, backgroundColor: C.background }]}>
          <View style={styles.trayHeader}>
            <Ionicons name="albums" size={13} color={C.textMuted} />
            <Text style={styles.trayHeaderText}>ITEMS TO SORT</Text>
          </View>
          <View style={styles.itemTrayRow}>
            {unplaced.map((item) => {
              const picked = pickedItem === item.id;
              return (
                <PressableScale
                  key={item.id}
                  onPress={() => tapItem(item.id)}
                  disabled={locked}
                  accessibilityRole="button"
                  accessibilityLabel={`Item: ${item.text}. Not sorted yet.`}
                  accessibilityState={{ disabled: locked, selected: picked }}
                  style={[
                    styles.itemChip,
                    {
                      backgroundColor: picked ? C.secondaryBlue : C.surface,
                      borderColor: picked ? C.primary : C.outline,
                    },
                  ]}
                >
                  <Text style={styles.itemText}>{item.text}</Text>
                  <Ionicons
                    name={picked ? 'hand-left' : 'reorder-two'}
                    size={14}
                    color={picked ? C.navy : C.textMuted}
                  />
                </PressableScale>
              );
            })}
          </View>
        </View>
      ) : (
        !locked && (
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            Everything is sorted — tap a placed item to move it back.
          </Text>
        )
      )}

      {/* Drop-zone buckets. The bucket's tap layer is a positioned SIBLING
          under the placed chips (never a wrapper), so chips stay tappable
          without nesting a <button> inside a <button> on web. */}
      <View style={styles.buckets}>
        {question.buckets.map((bucket, bucketIndex) => {
          const contents = question.items.filter((i) => placement[i.id] === bucket.id);
          const receiving = pickedItem !== null;
          return (
            <View key={bucket.id} style={[styles.bucketSlot, { backgroundColor: receiving ? C.secondaryBlue : C.surface, borderColor: receiving ? C.primary : C.outline, borderStyle: receiving ? 'dashed' : 'solid' }]}>
              {/* Drop layer: fills the bucket, sits below the chips. The
                  absolute-fill layout lives on containerStyle (the OUTER
                  Pressable frame) - styling the inner view alone left the
                  frame at zero height, so taps never landed. */}
              <PressableScale
                onPress={() => tapBucket(bucket.id)}
                disabled={locked || !receiving}
                accessibilityRole="button"
                accessibilityLabel={`Bucket ${bucket.label}. ${contents.length} of ${question.items.length} items inside.${
                  receiving ? ' Tap to drop the held item here.' : ''
                }`}
                accessibilityState={{ disabled: locked || !receiving, selected: receiving }}
                containerStyle={styles.bucketDropLayer}
              />
              {/* Content layer: box-none so empty areas fall through to the
                  drop layer while chips keep their own taps. */}
              <View style={styles.bucketContent} pointerEvents="box-none">
                <View pointerEvents="none" style={[styles.bucketHeader, { backgroundColor: bucketAccents[bucketIndex % bucketAccents.length], borderColor: C.outline }]}>
                  <Ionicons name={receiving ? 'archive' : 'folder'} size={13} color={C.navy} />
                  <Text style={styles.bucketLabel} numberOfLines={1}>
                    {bucket.label}
                  </Text>
                  <Text style={styles.bucketCount}>
                    {contents.length}/{question.items.length}
                  </Text>
                </View>
                <View style={styles.bucketItems} pointerEvents="box-none">
                  {contents.length === 0 ? (
                    <Text pointerEvents="none" style={styles.bucketEmpty}>{receiving ? 'Tap to place here' : 'Empty'}</Text>
                  ) : (
                    contents.map((item) => (
                      <PopIn key={`${item.id}-${bucket.id}`}>
                        <PressableScale
                          onPress={() => removeFromBucket(item.id)}
                          disabled={locked}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${item.text} from ${bucket.label}`}
                          hitSlop={6}
                          style={[styles.placedChip, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}
                        >
                          <Text style={styles.placedText} numberOfLines={2}>
                            {item.text}
                          </Text>
                          <Ionicons name="close" size={10} color={C.textMuted} />
                        </PressableScale>
                      </PopIn>
                    ))
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </View>

      <NeoButton
        label={mode === 'exam' ? examCtaLabel(answered, dirty) : locked ? 'Answer submitted' : 'Check the sorting'}
        icon={mode === 'exam' ? 'save' : 'checkmark'}
        size="lg"
        fullWidth
        disabled={locked || !complete}
        onPress={submit}
        accessibilityLabel={
          mode === 'exam'
            ? examCtaLabel(answered, dirty)
            : locked
              ? 'Answer submitted'
              : 'Check the sorting'
        }
      />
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
      fontSize: 12,
      color: C.textMuted,
    },
    itemTray: {
      borderWidth: 2,
      borderStyle: 'dashed',
      borderRadius: RADIUS.lg,
      padding: SPACING.sm + 2,
      gap: SPACING.sm,
    },
    trayHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    trayHeaderText: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      letterSpacing: 1,
      color: C.textMuted,
    },
    itemTrayRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    itemChip: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.sm + 2,
      minHeight: 44,
      maxWidth: '100%',
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    itemText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
      flexShrink: 1,
    },
    buckets: {
      gap: SPACING.sm,
    },
    bucketSlot: {
      position: 'relative',
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.sm,
      minHeight: 64,
      overflow: 'hidden',
    },
    bucketDropLayer: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      borderRadius: RADIUS.lg - 2,
    },
    bucketContent: {
      // Sits above the drop layer; children opt into taps via box-none.
      zIndex: 1,
    },
    bucketHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      borderWidth: 2,
      borderColor: C.outline,
    },
    bucketLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      color: C.navy,
      flex: 1,
      minWidth: 0,
    },
    bucketCount: {
      fontFamily: FONT.bold,
      fontSize: 11,
      color: C.navy,
    },
    bucketItems: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    bucketEmpty: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textFaint,
    },
    placedChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 8,
      paddingVertical: 6,
      minHeight: 40,
      maxWidth: '100%',
      flexGrow: 1,
    },
    placedText: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      lineHeight: 15,
      color: C.navy,
      flex: 1,
      minWidth: 0,
    },
  });
