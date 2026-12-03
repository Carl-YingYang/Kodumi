import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoSlider } from '@/components/ui/NeoSlider';
import { Chip, NeoCard, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/Toast';
import { COLORS, FONT, SPACING } from '@/constants/theme';
import { useAudio } from '@/features/audio/AudioProvider';
import { DAILY_GOAL_DEFAULT_XP } from '@/features/gamification/xp';
import { useAppState } from '@/state/AppStateProvider';
import type { SfxName } from '@/assets/audio';

const GOAL_OPTIONS = [20, 30, 50, 75, 100];

/** Settings: audio preferences, daily goal, progress management, app info. */
export default function SettingsScreen() {
  const { state, actions } = useAppState();
  const { prefs, updatePrefs, playSfx } = useAudio();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const [resetVisible, setResetVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!state) return null;

  const preview = (name: SfxName) => playSfx(name);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <NeoButton
          label="Back"
          icon="chevron-back"
          variant="secondary"
          size="sm"
          onPress={() => router.back()}
        />
      </View>
      <SectionTitle title="Settings" subtitle="Audio, goals and your local data." />

      {/* Audio */}
      <NeoCard>
        <SectionTitle
          title="Sound"
          subtitle="All audio is bundled offline. Nothing streams."
          right={
            <Chip
              label={prefs.masterMuted ? 'Muted' : 'On'}
              icon={prefs.masterMuted ? 'volume-mute' : 'volume-high'}
              bg={prefs.masterMuted ? COLORS.lockedBg : COLORS.mint}
            />
          }
        />

        <View style={styles.audioRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Background music</Text>
            <Text style={styles.audioHint}>Soft fantasy loop, keeps playing across all tabs.</Text>
          </View>
          <NeoButton
            label={prefs.bgmEnabled && !prefs.masterMuted ? 'On' : 'Off'}
            icon="musical-notes"
            size="sm"
            variant={prefs.bgmEnabled && !prefs.masterMuted ? 'primary' : 'secondary'}
            onPress={() => updatePrefs({ bgmEnabled: !prefs.bgmEnabled })}
          />
        </View>
        <View style={styles.sliderRow}>
          <Ionicons name="volume-low" size={16} color={COLORS.textMuted} />
          <View style={{ flex: 1 }}>
            <NeoSlider
              value={prefs.bgmVolume}
              label="Background music volume"
              disabled={!prefs.bgmEnabled || prefs.masterMuted}
              onChange={(v) => updatePrefs({ bgmVolume: Math.round(v * 100) / 100 })}
            />
          </View>
          <Ionicons name="volume-high" size={16} color={COLORS.textMuted} />
          <Text style={styles.sliderValue}>{Math.round(prefs.bgmVolume * 100)}%</Text>
        </View>

        <View style={[styles.audioRow, { marginTop: SPACING.lg }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Sound effects</Text>
            <Text style={styles.audioHint}>Taps, answers, celebrations and exam sounds.</Text>
          </View>
          <NeoButton
            label={prefs.sfxEnabled && !prefs.masterMuted ? 'On' : 'Off'}
            icon="pulse"
            size="sm"
            variant={prefs.sfxEnabled && !prefs.masterMuted ? 'primary' : 'secondary'}
            onPress={() => updatePrefs({ sfxEnabled: !prefs.sfxEnabled })}
          />
        </View>
        <View style={styles.sliderRow}>
          <Ionicons name="volume-low" size={16} color={COLORS.textMuted} />
          <View style={{ flex: 1 }}>
            <NeoSlider
              value={prefs.sfxVolume}
              label="Sound effects volume"
              disabled={!prefs.sfxEnabled || prefs.masterMuted}
              onChange={(v) => updatePrefs({ sfxVolume: Math.round(v * 100) / 100 })}
            />
          </View>
          <Ionicons name="volume-high" size={16} color={COLORS.textMuted} />
          <Text style={styles.sliderValue}>{Math.round(prefs.sfxVolume * 100)}%</Text>
        </View>

        <View style={[styles.audioRow, { marginTop: SPACING.lg }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Master mute</Text>
            <Text style={styles.audioHint}>Silence everything at once.</Text>
          </View>
          <NeoButton
            label={prefs.masterMuted ? 'Muted' : 'Sound on'}
            icon={prefs.masterMuted ? 'volume-mute' : 'volume-high'}
            size="sm"
            variant={prefs.masterMuted ? 'coral' : 'secondary'}
            onPress={() => updatePrefs({ masterMuted: !prefs.masterMuted })}
          />
        </View>

        <View style={[styles.previewRow, { marginTop: SPACING.lg }]}>
          <Text style={styles.audioLabel}>Preview effects:</Text>
          <View style={styles.previewChips}>
            <NeoButton label="Tap" size="sm" variant="secondary" onPress={() => preview('tap')} />
            <NeoButton label="Correct" size="sm" variant="mint" onPress={() => preview('correct')} />
            <NeoButton label="XP" size="sm" variant="yellow" onPress={() => preview('xp')} />
            <NeoButton
              label="Fanfare"
              size="sm"
              variant="lavender"
              onPress={() => preview('lesson_complete')}
            />
          </View>
        </View>
      </NeoCard>

      {/* Daily goal */}
      <NeoCard>
        <SectionTitle
          title="Daily goal"
          subtitle="How much XP you aim to earn each day."
          right={<Chip label={`${state.dailyGoalXp} XP`} icon="flag" bg={COLORS.yellow} />}
        />
        <View style={styles.goalRow}>
          {GOAL_OPTIONS.map((option) => {
            const active = state.dailyGoalXp === option;
            return (
              <NeoButton
                key={option}
                label={`${option}`}
                size="sm"
                variant={active ? 'primary' : 'secondary'}
                onPress={() => {
                  actions.changeDailyGoal(option);
                }}
                style={{ minWidth: 52 }}
              />
            );
          })}
        </View>
        <Text style={styles.goalHint}>
          Default is {DAILY_GOAL_DEFAULT_XP} XP - roughly one short lesson.
        </Text>
      </NeoCard>

      {/* Data management */}
      <NeoCard bg={COLORS.coral}>
        <SectionTitle title="Progress data" subtitle="Everything lives on this device only." />
        <Text style={styles.dataHint}>
          Resetting erases XP, streaks, completed lessons, exam attempts, test-out records and
          achievements. Audio settings and your companion stay. This cannot be undone.
        </Text>
        <NeoButton
          label={busy ? 'Resetting...' : 'Reset all progress'}
          icon="trash"
          variant="coral"
          fullWidth
          onPress={() => setResetVisible(true)}
          style={{ marginTop: SPACING.lg }}
        />
      </NeoCard>

      {/* About */}
      <NeoCard>
        <SectionTitle title="About Kodumi" />
        <View style={styles.aboutList}>
          <View style={styles.aboutRow}>
            <Ionicons name="wallet" size={15} color={COLORS.primary} />
            <Text style={styles.aboutText}>Version 2.0 - redesign release</Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="cloud-offline" size={15} color={COLORS.primary} />
            <Text style={styles.aboutText}>100% offline: no accounts, no tracking, no network</Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="heart" size={15} color={COLORS.primary} />
            <Text style={styles.aboutText}>
              Original pixel companions: Nimbus, Mochi, Ember, Moss and Orbit
            </Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="musical-notes" size={15} color={COLORS.primary} />
            <Text style={styles.aboutText}>All music and sounds are original generated audio</Text>
          </View>
        </View>
      </NeoCard>

      <ConfirmDialog
        visible={resetVisible}
        title="Reset all progress?"
        message="This erases XP, streaks, completed lessons, exam attempts, test-out records and achievements on this device. Audio settings and your companion stay. This cannot be undone."
        confirmLabel="Erase everything"
        cancelLabel="Keep my progress"
        destructive
        onCancel={() => setResetVisible(false)}
        onConfirm={async () => {
          setResetVisible(false);
          setBusy(true);
          try {
            await actions.resetProgress();
            show('Progress has been reset.', 'refresh', COLORS.navy);
          } finally {
            setBusy(false);
          }
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  audioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.lg,
  },
  audioLabel: {
    fontFamily: FONT.extrabold,
    fontSize: 15,
    color: COLORS.navy,
  },
  audioHint: {
    fontFamily: FONT.regular,
    fontSize: 12.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  sliderValue: {
    fontFamily: FONT.bold,
    fontSize: 12,
    color: COLORS.navy,
    width: 40,
    textAlign: 'right',
  },
  previewRow: {
    gap: SPACING.sm,
  },
  previewChips: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  goalRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    flexWrap: 'wrap',
  },
  goalHint: {
    fontFamily: FONT.semibold,
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: SPACING.md,
  },
  dataHint: {
    fontFamily: FONT.regular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.navy,
    opacity: 0.8,
    marginTop: SPACING.sm,
  },
  aboutList: {
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  aboutText: {
    fontFamily: FONT.semibold,
    fontSize: 13,
    color: COLORS.navy,
    flex: 1,
  },
});
