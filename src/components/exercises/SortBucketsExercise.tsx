/**
 * SortBucketsExercise (interactive coverage phase): tap an item chip, then
 * the bucket it belongs to. Tap-first by design — the accessible path IS the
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
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { examCtaLabel, makeExerciseStyles, type ExerciseProps } from './shared';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { SortBucketsQuestion } from '@/types';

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

  return (
    <View style={styles.container}>
      <Text style={styles.prompt}>{question.prompt}</Text>
      {!locked ? (
        <Text style={styles.hint}>
          {pickedItem !== null
            ? 'Now tap the bucket it belongs to.'
            : `Tap an item, then its bucket. ${question.items.length - unplaced.length}/${question.items.length} sorted.`}
        </Text>
      ) : null}

      {/* Unplaced items */}
      {unplaced.length > 0 ? (
        <View style={styles.itemTray}>
          {unplaced.map((item) => {
            const picked = pickedItem === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => tapItem(item.id)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Item: ${item.text}. Not sorted yet.`}
                accessibilityState={{ disabled: locked, selected: picked }}
                style={({ pressed }) => [
                  styles.itemChip,
                  pressed && styles.pressed,
                  { backgroundColor: picked ? C.secondaryBlue : C.surface, borderColor: picked ? C.primary : C.outline },
                ]}
              >
                <Text style={styles.itemText} numberOfLines={3}>
                  {item.text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        !locked && (
          <Text style={styles.hint}>Everything is sorted — tap a placed item to move it back.</Text>
        )
      )}

      {/* Buckets */}
      <View style={styles.buckets}>
        {question.buckets.map((bucket) => {
          const contents = question.items.filter((i) => placement[i.id] === bucket.id);
          return (
            <Pressable
              key={bucket.id}
              onPress={() => tapBucket(bucket.id)}
              disabled={locked || pickedItem === null}
              accessibilityRole="button"
              accessibilityLabel={`Bucket ${bucket.label}. ${contents.length} of ${question.items.length} items inside.`}
              accessibilityState={{ disabled: locked || pickedItem === null }}
              style={({ pressed }) => [
                styles.bucket,
                pressed && styles.pressed,
                { backgroundColor: pickedItem !== null ? C.background : C.surface, borderColor: pickedItem !== null ? C.primary : C.outline },
              ]}
            >
              <View style={styles.bucketHeader}>
                <Ionicons name={pickedItem !== null ? 'archive' : 'folder'} size={13} color={C.textMuted} />
                <Text style={styles.bucketLabel} numberOfLines={1}>
                  {bucket.label}
                </Text>
                <Text style={styles.bucketCount}>
                  {contents.length}/{question.items.length}
                </Text>
              </View>
              <View style={styles.bucketItems}>
                {contents.length === 0 ? (
                  <Text style={styles.bucketEmpty}>{pickedItem !== null ? 'Tap to place here' : 'Empty'}</Text>
                ) : (
                  contents.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => removeFromBucket(item.id)}
                      disabled={locked}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.text} from ${bucket.label}`}
                      hitSlop={6}
                      style={({ pressed }) => [
                        styles.placedChip,
                        pressed && styles.pressed,
                        { backgroundColor: C.secondaryBlue, borderColor: C.outline },
                      ]}
                    >
                      <Text style={styles.placedText} numberOfLines={2}>
                        {item.text}
                      </Text>
                      <Ionicons name="close" size={10} color={C.textMuted} />
                    </Pressable>
                  ))
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {mode === 'exam' ? (
        <Pressable
          onPress={submit}
          disabled={locked || !complete}
          accessibilityRole="button"
          accessibilityLabel={examCtaLabel(answered, dirty)}
          accessibilityState={{ disabled: locked || !complete }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: complete ? C.primary : C.disabledBg, borderColor: C.outline },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.ctaText, { color: complete ? C.onFill : C.textFaint }]} numberOfLines={1}>
            {examCtaLabel(answered, dirty)}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={submit}
          disabled={locked || !complete}
          accessibilityRole="button"
          accessibilityLabel={locked ? 'Answer submitted' : 'Check the sorting'}
          accessibilityState={{ disabled: locked || !complete }}
          style={({ pressed }) => [
            styles.cta,
            { backgroundColor: complete ? C.primary : C.disabledBg, borderColor: C.outline },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.ctaText, { color: complete ? C.onFill : C.textFaint }]} numberOfLines={1}>
            {locked ? 'Answer submitted' : 'Check the sorting'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: -SPACING.sm,
    },
    itemTray: {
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
      justifyContent: 'center',
    },
    itemText: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.navy,
    },
    buckets: {
      gap: SPACING.sm,
    },
    bucket: {
      borderWidth: 2,
      borderRadius: RADIUS.lg,
      padding: SPACING.sm,
      minHeight: 64,
    },
    bucketHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 6,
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
      color: C.textMuted,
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
    cta: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      minHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.md,
    },
    ctaText: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
  });
