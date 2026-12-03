import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompanionCard } from '@/components/cards/CompanionCard';
import { SectionTitle } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/Toast';
import { COLORS, SPACING } from '@/constants/theme';
import { COMPANIONS, isCompanionUnlocked } from '@/features/companions/companions';
import { useAppState } from '@/state/AppStateProvider';

export default function CompanionsScreen() {
  const { state, actions } = useAppState();
  const insets = useSafeAreaInsets();
  const { show } = useToast();

  if (!state) return null;

  const select = async (name: string, id: (typeof COMPANIONS)[number]['id']) => {
    await actions.selectCompanion(id);
    show(`${name} will join your lessons!`, 'happy');
  };

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Companions"
        subtitle="Your chosen friend appears in lessons, exams and celebrations."
      />
      <View style={styles.grid}>
        {COMPANIONS.map((companion) => {
          const unlocked = isCompanionUnlocked(companion.id, state);
          return (
            <CompanionCard
              key={companion.id}
              companion={companion}
              unlocked={unlocked}
              selected={state.selectedCompanion === companion.id}
              onSelect={() => select(companion.name, companion.id)}
            />
          );
        })}
      </View>
      <Text style={styles.footnote}>
        Keep learning to meet them all - each companion unlocks through a different milestone.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  grid: {
    gap: SPACING.lg,
  },
  footnote: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.xl,
  },
});
