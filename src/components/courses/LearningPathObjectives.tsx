import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface LearningPathObjectivesProps {
  objectives: string[];
  /** Collapsed by default so Players reach the trail faster. */
  defaultExpanded?: boolean;
}

/** Collapsible "What you will learn" card (existing course data). */
export function LearningPathObjectives({ objectives, defaultExpanded = false }: LearningPathObjectivesProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (objectives.length === 0) return null;

  return (
    <NeoCard style={styles.card}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="What you will learn"
        accessibilityState={{ expanded }}
        style={styles.header}
      >
        <Ionicons name="sparkles" size={16} color={C.warning} />
        <Text style={styles.title}>What you will learn</Text>
        <Chip label={String(objectives.length)} bg={C.primarySoft} />
        <View style={styles.spacer} />
        <View
          style={[styles.chevron, { backgroundColor: C.surfaceAlt, borderColor: C.border }, expanded && styles.chevronExpanded]}
        >
          <Ionicons name="chevron-down" size={15} color={C.text} />
        </View>
      </Pressable>
      {expanded ? (
        <View style={styles.list}>
          {objectives.map((objective) => (
            <View key={objective} style={styles.row}>
              <Ionicons name="sparkles" size={13} color={C.warning} />
              <Text style={styles.objective}>{objective}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </NeoCard>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 36,
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 15,
      color: C.text,
    },
    spacer: {
      flex: 1,
    },
    chevron: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chevronExpanded: {
      transform: [{ rotate: '180deg' }],
    },
    list: {
      gap: SPACING.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
    },
    objective: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.text,
      flex: 1,
    },
  });
