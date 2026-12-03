/**
 * ArrangeCodeExercise: code arrangement puzzle (arrange_code).
 *
 * Shuffled blocks sit in a pool; tapping moves them into the answer area in
 * order, tapping a placed block returns it to the pool. Once every block is
 * placed the learner can check the order. After evaluation the correct order
 * is revealed as a read-only numbered list.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { Chip } from '@/components/ui/primitives';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import type { ArrangeCodeQuestion } from '@/types';

import { LockedBanner, exerciseStyles, type ExerciseProps } from './shared';

export function ArrangeCodeExercise({
  question,
  onSubmit,
  result,
  arrangeOrder,
}: ExerciseProps<ArrangeCodeQuestion>) {
  const [placed, setPlaced] = useState<number[]>([]);
  const locked = result !== null;

  // Pool display order comes from the session shuffle; default to the
  // authored block order when no order was provided.
  const displayOrder = arrangeOrder ?? question.blocks.map((_, index) => index);
  const poolIndices = displayOrder.filter((blockIndex) => !placed.includes(blockIndex));
  const remaining = question.blocks.length - placed.length;
  const allPlaced = placed.length === question.blocks.length;

  const placeBlock = (blockIndex: number) => {
    if (locked || placed.includes(blockIndex)) return;
    setPlaced((prev) => [...prev, blockIndex]);
  };

  const returnBlock = (position: number) => {
    if (locked) return;
    setPlaced((prev) => prev.filter((_, index) => index !== position));
  };

  return (
    <View style={exerciseStyles.container}>
      {result ? <LockedBanner result={result} /> : null}
      <Text style={exerciseStyles.prompt}>{question.prompt}</Text>

      <View style={styles.sectionHeader}>
        <Text style={exerciseStyles.sectionLabel}>Tap blocks to build your program</Text>
        <Chip label={`${remaining} left in pool`} />
      </View>

      <View>
        {poolIndices.map((blockIndex) => (
          <Pressable
            key={`pool-${blockIndex}`}
            onPress={() => placeBlock(blockIndex)}
            disabled={locked}
            accessibilityRole="button"
            accessibilityLabel={`Add block: ${question.blocks[blockIndex]}`}
            style={({ pressed }) => [styles.poolBlock, pressed ? styles.blockPressed : null]}
          >
            <Text style={styles.blockText}>{question.blocks[blockIndex]}</Text>
          </Pressable>
        ))}
        {poolIndices.length === 0 ? (
          <Text style={exerciseStyles.caption}>Pool is empty - every block is placed.</Text>
        ) : null}
      </View>

      <Text style={exerciseStyles.sectionLabel}>Your program</Text>
      <View>
        {placed.length === 0 ? (
          <Text style={exerciseStyles.caption}>
            Nothing placed yet. Tap blocks above to build your program.
          </Text>
        ) : (
          placed.map((blockIndex, position) => (
            <Pressable
              key={`placed-${blockIndex}`}
              onPress={() => returnBlock(position)}
              disabled={locked}
              accessibilityRole="button"
              accessibilityLabel={`Remove block ${position + 1}: ${question.blocks[blockIndex]}`}
              style={({ pressed }) => [styles.placedRow, pressed ? styles.blockPressed : null]}
            >
              <Text style={styles.blockNumber}>{position + 1}.</Text>
              <Text style={styles.blockText}>{question.blocks[blockIndex]}</Text>
            </Pressable>
          ))
        )}
      </View>

      {!locked ? (
        <View style={exerciseStyles.controlsRow}>
          <NeoButton
            label="Reset"
            icon="refresh"
            variant="secondary"
            disabled={placed.length === 0}
            onPress={() => setPlaced([])}
            style={exerciseStyles.controlButton}
          />
          <NeoButton
            label="Check order"
            icon="checkmark"
            disabled={!allPlaced}
            onPress={() => onSubmit({ arranged: placed })}
            style={exerciseStyles.controlButton}
          />
        </View>
      ) : null}

      {locked ? (
        <View style={styles.revealArea}>
          <Text style={exerciseStyles.sectionLabel}>Correct order</Text>
          {question.blocks.map((block, index) => (
            <View key={`correct-${index}`} style={styles.correctRow}>
              <Text style={styles.blockNumber}>{index + 1}.</Text>
              <Text style={styles.blockText}>{block}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  poolBlock: {
    backgroundColor: COLORS.surface,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: 10,
    minHeight: 44,
    ...neoShadow(2),
  },
  blockPressed: {
    transform: [{ translateY: 1 }],
    shadowOffset: { width: 1, height: 1 },
  },
  placedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    backgroundColor: COLORS.secondaryBlue,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: 10,
    minHeight: 44,
  },
  blockNumber: {
    fontFamily: FONT.monoBold,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.navy,
  },
  blockText: {
    fontFamily: FONT.mono,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.navy,
    flex: 1,
  },
  revealArea: {
    gap: SPACING.sm,
  },
  correctRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    backgroundColor: COLORS.mint,
    borderWidth: 2,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
});
