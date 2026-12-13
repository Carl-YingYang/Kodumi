/**
 * CardVisual: renders a learn card's optional illustration data
 * (`LessonCardVisual` from src/types) with plain themed Views — no remote
 * assets, no new dependencies, fully offline-first and palette-aware.
 *
 * Four teaching forms:
 * - steps:    a connected vertical flow (numbered nodes + rail)
 * - compare:  a BEFORE/AFTER two-panel comparison
 * - timeline: left-to-right sequence blocks with connectors
 * - board:    small classified groups with tiny item chips
 *
 * Every label is short (validator-enforced), so the visual reads at a
 * glance instead of adding reading load. Used inside lesson intro cards
 * and learn-card steps.
 */
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import type { LessonCardVisual } from '@/types';

/** Accent rotation across nodes/blocks so the diagram feels alive. */
function accentSequence(C: Palette): string[] {
  return [C.secondaryBlue, C.lavender, C.mint, C.yellow];
}

export function CardVisual({ visual }: { visual: LessonCardVisual }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentSequence(C), [C]);

  if (visual.kind === 'steps') {
    const steps = visual.steps.slice(0, 4);
    const last = steps.length - 1;
    return (
      <View style={styles.wrap}>
        {steps.map((step, index) => (
          <View key={`${index}-${step.label}`} style={styles.stepRow}>
            <View style={styles.stepRail}>
              <View style={[styles.stepDot, { backgroundColor: accents[index % accents.length], borderColor: C.outline }]}>
                <Text style={[styles.stepDotText, { color: C.navy }]}>{index + 1}</Text>
              </View>
              {index < last ? <View style={[styles.stepLine, { backgroundColor: C.outline }]} /> : null}
            </View>
            <View style={[styles.stepCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <Text style={[styles.stepLabel, { color: C.navy }]} numberOfLines={2}>
                {step.label}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  }

  if (visual.kind === 'compare') {
    return (
      <View style={styles.wrap}>
        <View style={styles.compareRow}>
          <View style={[styles.comparePanel, { backgroundColor: C.coral, borderColor: C.outline }]}>
            <Text style={[styles.compareKicker, { color: C.navy }]}>BEFORE</Text>
            <Text style={[styles.compareLabel, { color: C.navy }]} numberOfLines={3}>
              {visual.beforeLabel}
            </Text>
            {visual.beforeNote ? (
              <Text style={[styles.compareNote, { color: C.navy }]} numberOfLines={2}>
                {visual.beforeNote}
              </Text>
            ) : null}
          </View>
          <View style={[styles.compareArrow, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <Ionicons name="arrow-forward" size={14} color={C.navy} />
          </View>
          <View style={[styles.comparePanel, { backgroundColor: C.mint, borderColor: C.outline }]}>
            <Text style={[styles.compareKicker, { color: C.navy }]}>AFTER</Text>
            <Text style={[styles.compareLabel, { color: C.navy }]} numberOfLines={3}>
              {visual.afterLabel}
            </Text>
            {visual.afterNote ? (
              <Text style={[styles.compareNote, { color: C.navy }]} numberOfLines={2}>
                {visual.afterNote}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  if (visual.kind === 'timeline') {
    const blocks = visual.blocks.slice(0, 4);
    return (
      <View style={styles.wrap}>
        <View style={styles.timelineRow}>
          {blocks.map((block, index) => (
            <View key={`${index}-${block.label}`} style={styles.timelineCell}>
              <View style={[styles.timelineBlock, { backgroundColor: accents[index % accents.length], borderColor: C.outline }]}>
                <Text style={[styles.timelineIndex, { color: C.navy }]}>{index + 1}</Text>
                <Text style={[styles.timelineLabel, { color: C.navy }]} numberOfLines={3}>
                  {block.label}
                </Text>
              </View>
              {index < blocks.length - 1 ? (
                <Ionicons name="chevron-forward" size={13} color={C.textMuted} style={styles.timelineChevron} />
              ) : null}
            </View>
          ))}
        </View>
        <View style={[styles.timelineTrack, { borderColor: C.outline }]} />
      </View>
    );
  }

  // board
  const groups = visual.groups.slice(0, 3);
  return (
    <View style={styles.wrap}>
      <View style={styles.boardRow}>
        {groups.map((group, index) => (
          <View key={`${index}-${group.label}`} style={[styles.boardGroup, { backgroundColor: C.surface, borderColor: C.outline }]}>
            <View style={[styles.boardHeader, { backgroundColor: accents[index % accents.length], borderColor: C.outline }]}>
              <Ionicons name="folder" size={11} color={C.navy} />
              <Text style={[styles.boardGroupLabel, { color: C.navy }]} numberOfLines={1}>
                {group.label}
              </Text>
            </View>
            <View style={styles.boardItems}>
              {group.items.slice(0, 4).map((item, itemIndex) => (
                <View key={`${itemIndex}-${item}`} style={[styles.boardItem, { backgroundColor: C.background, borderColor: C.outline }]}>
                  <Text style={[styles.boardItemText, { color: C.navy }]} numberOfLines={1}>
                    {item}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.sm,
      width: '100%',
    },
    // --- steps ---
    stepRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: SPACING.sm,
    },
    stepRail: {
      width: 26,
      alignItems: 'center',
    },
    stepDot: {
      width: 26,
      height: 26,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepDotText: {
      fontFamily: FONT.extrabold,
      fontSize: 11.5,
    },
    stepLine: {
      flex: 1,
      width: 2.5,
      borderRadius: 2,
      marginTop: 2,
      marginBottom: 2,
      opacity: 0.35,
    },
    stepCard: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: SPACING.xs + 2,
      justifyContent: 'center',
      minHeight: 34,
    },
    stepLabel: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      lineHeight: 16.5,
    },
    // --- compare ---
    compareRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: SPACING.sm,
    },
    comparePanel: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.sm + 2,
      gap: 2,
    },
    compareKicker: {
      fontFamily: FONT.extrabold,
      fontSize: 9.5,
      letterSpacing: 1,
      opacity: 0.75,
    },
    compareLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
      lineHeight: 17,
    },
    compareNote: {
      fontFamily: FONT.semibold,
      fontSize: 11,
      lineHeight: 14.5,
      opacity: 0.8,
    },
    compareArrow: {
      alignSelf: 'center',
      width: 30,
      height: 30,
      borderRadius: 999,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // --- timeline ---
    timelineRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    timelineCell: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
    },
    timelineBlock: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.xs + 1,
      paddingVertical: SPACING.xs + 2,
      alignItems: 'center',
      gap: 2,
      minHeight: 62,
      justifyContent: 'center',
    },
    timelineIndex: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      opacity: 0.8,
    },
    timelineLabel: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      lineHeight: 13.5,
      textAlign: 'center',
    },
    timelineChevron: {
      marginHorizontal: 1,
    },
    timelineTrack: {
      height: 0,
      borderTopWidth: 2.5,
      borderStyle: 'dashed',
      opacity: 0.35,
      marginHorizontal: SPACING.sm,
    },
    // --- board ---
    boardRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: SPACING.sm,
    },
    boardGroup: {
      flex: 1,
      minWidth: 0,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
    },
    boardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: SPACING.xs + 1,
      paddingVertical: 5,
      borderBottomWidth: 2,
    },
    boardGroupLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 10.5,
      flexShrink: 1,
    },
    boardItems: {
      padding: SPACING.xs + 1,
      gap: 4,
    },
    boardItem: {
      borderWidth: 1.5,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 6,
      paddingVertical: 3,
    },
    boardItemText: {
      fontFamily: FONT.semibold,
      fontSize: 10,
      lineHeight: 13,
    },
  });
