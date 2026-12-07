import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LandingTutorial } from '@/components/onboarding/LandingTutorial';
import {
    Button,
    Card,
    Header,
    ListRow,
} from '@/components/ui/core';
import { Slider } from '@/components/ui/Slider';
import { FONT, SPACING, type Palette, type ThemeMode } from "@/constants/theme";
import { useTheme } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAppState } from '@/state/AppStateProvider';
import { useAudio } from '@/features/audio/AudioProvider';
import { getSyncStatus, flushSyncQueue, type SyncStatus } from '@/service/syncService';
import { signOutPlayer } from '@/service/authService';

/**
 * Settings: grouped list rows. Guest-first account handling, appearance,
 * sound, daily goal, help, data. No marketing, no dead controls.
 */

const DAILY_GOALS = [20, 30, 50, 75, 100];

function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors: C, mode, setMode } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile } = useAuth();
  const { state, actions } = useAppState();
  const { prefs: audio, updatePrefs } = useAudio();

  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [tutorialReplay, setTutorialReplay] = useState(false);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const [resetVisible, setResetVisible] = useState(false);

  const loadSync = useCallback(async () => {
    try {
      setSync(await getSyncStatus());
    } catch {
      setSync(null);
    }
  }, []);

  useEffect(() => {
    // One-time load of backup status (external system: local DB + Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadSync();
  }, [loadSync]);

  const refreshSync = useCallback(async () => {
    setSyncing(true);
    await flushSyncQueue();
    await loadSync();
    setSyncing(false);
  }, [loadSync]);

  if (!state) return null;

  const signedIn = Boolean(user);
  const pending = sync?.pending ?? 0;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + SPACING.sm, paddingBottom: insets.bottom + 120 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Header title="Settings" onBack={() => router.back()} />

        {/* Account */}
        <Card padding={0} style={styles.groupCard}>
          {signedIn ? (
            <>
              <ListRow
                icon="person"
                label={profile?.display_name ?? 'Account'}
                sublabel={user?.email ?? undefined}
                first
              />
              <ListRow
                icon="cloud"
                label={
                  pending > 0 ? `Backing up ${pending} item${pending === 1 ? '' : 's'}...` : 'All progress is backed up'
                }
                right={
                  pending > 0 ? (
                    <Button
                      label="Back up now"
                      size="sm"
                      variant="secondary"
                      loading={syncing}
                      onPress={() => void refreshSync()}
                    />
                  ) : undefined
                }
              />
              <ListRow
                icon="log-out"
                label="Sign out"
                onPress={() => setSignOutVisible(true)}
                last
              />
            </>
          ) : (
            <ListRow
              icon="person"
              label="Sign in or create account"
              sublabel="Optional. Your progress stays on this device either way."
              onPress={() => router.push('/(auth)/sign-in')}
              first
              last
            />
          )}
        </Card>

        {/* Appearance */}
        <Card>
          <Text style={styles.groupLabel}>Appearance</Text>
          <View style={styles.modeRow}>
            {(
              [
                { key: 'light', label: 'Light' },
                { key: 'dark', label: 'Dark' },
                { key: 'system', label: 'System' },
              ] as { key: ThemeMode; label: string }[]
            ).map((option) => (
              <Button
                key={option.key}
                label={option.label}
                variant={mode === option.key ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => setMode(option.key)}
              />
            ))}
          </View>
        </Card>

        {/* Sound */}
        <Card>
          <Text style={styles.groupLabel}>Sound</Text>
          <ListRow
            label="Music"
            right={
              <Switch
                value={audio.bgmEnabled}
                onValueChange={(v: boolean) => updatePrefs({ bgmEnabled: v })}
                accessibilityLabel="Background music"
              />
            }
            first
          />
          {audio.bgmEnabled ? (
            <View style={styles.sliderWrap}>
              <Slider
                value={audio.bgmVolume}
                onChange={(v) => updatePrefs({ bgmVolume: v })}
                label="Music volume"
              />
            </View>
          ) : null}
          <ListRow
            label="Sound effects"
            right={
              <Switch
                value={audio.sfxEnabled}
                onValueChange={(v: boolean) => updatePrefs({ sfxEnabled: v })}
                accessibilityLabel="Sound effects"
              />
            }
          />
          {audio.sfxEnabled ? (
            <View style={styles.sliderWrap}>
              <Slider
                value={audio.sfxVolume}
                onChange={(v) => updatePrefs({ sfxVolume: v })}
                label="Sound effects volume"
              />
            </View>
          ) : null}
        </Card>

        {/* Daily goal */}
        <Card>
          <Text style={styles.groupLabel}>Daily goal</Text>
          <View style={styles.modeRow}>
            {DAILY_GOALS.map((goal) => (
              <Button
                key={goal}
                label={`${goal} XP`}
                variant={state.dailyGoalXp === goal ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => void actions.changeDailyGoal(goal)}
              />
            ))}
          </View>
        </Card>

        {/* Help */}
        <Card padding={0} style={styles.groupCard}>
          <ListRow
            icon="help-circle"
            label="Replay tutorial"
            onPress={() => setTutorialReplay(true)}
            first
            last
          />
        </Card>

        {/* Data */}
        <Card padding={0} style={styles.groupCard}>
          <ListRow
            icon="trash"
            label="Reset progress"
            sublabel="Erases XP, streaks and course progress on this device."
            danger
            onPress={() => setResetVisible(true)}
            first
            last
          />
        </Card>

        {/* About */}
        <Card padding={0} style={styles.groupCard}>
          <ListRow label="Kodumi" value="Version 2.0" first last />
        </Card>
      </ScrollView>

      {/* Tutorial replay overlay */}
      <Modal visible={tutorialReplay} animationType="fade" onRequestClose={() => setTutorialReplay(false)}>
        <LandingTutorial mode="replay" onFinish={() => setTutorialReplay(false)} />
      </Modal>

      <ConfirmDialog
        visible={signOutVisible}
        title="Sign out?"
        message="Your progress stays on this device. You can sign back in anytime."
        confirmLabel="Sign out"
        onConfirm={() => {
          setSignOutVisible(false);
          void signOutPlayer();
        }}
        onCancel={() => setSignOutVisible(false)}
      />

      <ConfirmDialog
        visible={resetVisible}
        title="Reset progress?"
        message="This erases all progress on this device (XP, lessons, tests, achievements). This cannot be undone."
        confirmLabel="Erase everything"
        cancelLabel="Keep my progress"
        destructive
        onConfirm={() => {
          setResetVisible(false);
          void actions.resetProgress();
        }}
        onCancel={() => setResetVisible(false)}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.bg,
    },
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    groupCard: {
      overflow: 'hidden',
    },
    groupLabel: {
      fontFamily: FONT.bold,
      fontSize: 15,
      lineHeight: 20,
      color: C.text,
      marginBottom: SPACING.sm,
    },
    modeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    sliderWrap: {
      paddingHorizontal: SPACING.md,
      paddingBottom: SPACING.sm,
    },
  });

export default SettingsScreen;
