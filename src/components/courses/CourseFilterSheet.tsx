import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  languages: string[];
  difficulties: string[];
  /** Existing single-select filter semantics, preserved 1:1. */
  languageFilter: string | null;
  difficultyFilter: string | null;
  availabilityFilter: 'all' | 'available' | 'planned';
  onSelectLanguage: (language: string | null) => void;
  onSelectDifficulty: (difficulty: string | null) => void;
  onSelectAvailability: (value: 'all' | 'available' | 'planned') => void;
  onClearAll: () => void;
  /** Real count of courses matching the current filters. */
  resultCount: number;
}

const AVAILABILITY_OPTIONS: { key: 'all' | 'available' | 'planned'; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'All', icon: 'albums' },
  { key: 'available', label: 'Available', icon: 'checkmark-circle' },
  { key: 'planned', label: 'Coming soon', icon: 'time' },
];

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Compact bottom-sheet filter interface (replaces the permanent filter rows). */
export function CourseFilterSheet({
  visible,
  onClose,
  languages,
  difficulties,
  languageFilter,
  difficultyFilter,
  availabilityFilter,
  onSelectLanguage,
  onSelectDifficulty,
  onSelectAvailability,
  onClearAll,
  resultCount,
}: CourseFilterSheetProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => makeStyles(C), [C]);

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (languageFilter) {
    activeChips.push({
      key: 'language',
      label: `Language: ${languageFilter.charAt(0).toUpperCase() + languageFilter.slice(1)}`,
      onRemove: () => onSelectLanguage(null),
    });
  }
  if (difficultyFilter) {
    activeChips.push({
      key: 'difficulty',
      label: `Level: ${DIFFICULTY_LABELS[difficultyFilter] ?? difficultyFilter}`,
      onRemove: () => onSelectDifficulty(null),
    });
  }
  if (availabilityFilter !== 'all') {
    const option = AVAILABILITY_OPTIONS.find((o) => o.key === availabilityFilter);
    activeChips.push({
      key: 'availability',
      label: `Availability: ${option?.label ?? availabilityFilter}`,
      onRemove: () => onSelectAvailability('all'),
    });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityLabel="Course filters"
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close filters"
          onPress={onClose}
          style={styles.backdropTouchable}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: C.background, borderColor: C.outline, paddingBottom: insets.bottom + SPACING.lg },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: C.outline }]} />

          <View style={styles.headerRow}>
            <Text style={styles.title}>Filters</Text>
            {activeChips.length > 0 ? (
              <Pressable
                onPress={onClearAll}
                accessibilityRole="button"
                accessibilityLabel="Clear all filters"
                hitSlop={8}
                style={({ pressed }) => [styles.clearAll, pressed && { opacity: 0.6 }]}
              >
                <Ionicons name="close" size={13} color={C.danger} />
                <Text style={[styles.clearAllText, { color: C.danger }]}>Clear all</Text>
              </Pressable>
            ) : null}
          </View>

          {activeChips.length > 0 ? (
            <View style={styles.activeChips}>
              {activeChips.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={chip.onRemove}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove filter ${chip.label}`}
                  style={[styles.activeChip, { backgroundColor: C.yellow, borderColor: C.outline }]}
                >
                  <Text style={styles.activeChipText}>{chip.label}</Text>
                  <Ionicons name="close" size={13} color={C.navy} />
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.hint}>No active filters - showing the whole catalog.</Text>
          )}

          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={styles.scroll}>
            {languages.length > 0 ? (
              <FilterSection label="Language" C={C} styles={styles}>
                {languages.map((language) => {
                  const active = languageFilter === language;
                  return (
                    <SheetChip
                      key={language}
                      label={language.charAt(0).toUpperCase() + language.slice(1)}
                      icon="code-slash"
                      active={active}
                      C={C}
                      styles={styles}
                      onPress={() => onSelectLanguage(active ? null : language)}
                    />
                  );
                })}
              </FilterSection>
            ) : null}

            {difficulties.length > 0 ? (
              <FilterSection label="Difficulty" C={C} styles={styles}>
                {difficulties.map((difficulty) => {
                  const active = difficultyFilter === difficulty;
                  return (
                    <SheetChip
                      key={difficulty}
                      label={DIFFICULTY_LABELS[difficulty] ?? difficulty}
                      icon="barbell"
                      active={active}
                      C={C}
                      styles={styles}
                      onPress={() => onSelectDifficulty(active ? null : difficulty)}
                    />
                  );
                })}
              </FilterSection>
            ) : null}

            <FilterSection label="Availability" C={C} styles={styles}>
              {AVAILABILITY_OPTIONS.map((option) => {
                const active = availabilityFilter === option.key;
                return (
                  <SheetChip
                    key={option.key}
                    label={option.label}
                    icon={option.icon}
                    active={active}
                    C={C}
                    styles={styles}
                    onPress={() => onSelectAvailability(option.key)}
                  />
                );
              })}
            </FilterSection>
          </ScrollView>

          <NeoButton
            label={`Show ${resultCount} course${resultCount === 1 ? '' : 's'}`}
            icon="checkmark"
            size="lg"
            fullWidth
            onPress={onClose}
          />
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Local building blocks
// ---------------------------------------------------------------------------
function FilterSection({
  label,
  children,
  C,
  styles,
}: {
  label: string;
  children: ReactNode;
  C: Palette;
  styles: SheetStyles;
}) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: C.textMuted }]}>{label}</Text>
      <View style={styles.chipRow}>{children}</View>
    </View>
  );
}

function SheetChip({
  label,
  icon,
  active,
  onPress,
  C,
  styles,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  C: Palette;
  styles: SheetStyles;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? C.primary : C.surface,
          borderColor: C.outline,
        },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Ionicons name={icon} size={13} color={active ? C.onFill : C.textMuted} />
      <Text style={[styles.chipText, { color: active ? C.onFill : C.navy }]}>{label}</Text>
      {active ? <Ionicons name="checkmark" size={13} color={C.onFill} /> : null}
    </Pressable>
  );
}

type SheetStyles = Record<string, StyleProp<ViewStyle> | StyleProp<TextStyle>>;
const makeStyles = (C: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(10, 14, 30, 0.45)',
      justifyContent: 'flex-end',
    },
    backdropTouchable: {
      flex: 1,
    },
    sheet: {
      borderTopWidth: 2.5,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.md,
      maxHeight: '82%',
    },
    handle: {
      alignSelf: 'center',
      width: 44,
      height: 4,
      borderRadius: RADIUS.pill,
      opacity: 0.5,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.md,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 19,
      color: C.navy,
    },
    clearAll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 32,
      paddingHorizontal: 8,
    },
    clearAllText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    activeChips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    activeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    activeChipText: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.navy,
    },
    hint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
    },
    scroll: {
      flexGrow: 0,
    },
    section: {
      gap: SPACING.sm,
      marginBottom: SPACING.lg,
    },
    sectionLabel: {
      fontFamily: FONT.bold,
      fontSize: 12,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      paddingVertical: 8,
      minHeight: 38,
    },
    chipText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
  });
