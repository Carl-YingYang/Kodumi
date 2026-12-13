import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { SfxName } from "@/assets/audio";
import { LandingTutorial } from "@/components/onboarding/LandingTutorial";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { NeoButton } from "@/components/ui/NeoButton";
import { NeoSlider } from "@/components/ui/NeoSlider";
import { Chip, NeoCard, SectionTitle } from "@/components/ui/primitives";
import { StatusBarScrim } from "@/components/ui/StatusBarScrim";
import { useToast } from "@/components/ui/Toast";
import { FONT, SPACING, type Palette, type ThemeMode } from "@/constants/theme";
import { useAudio } from "@/features/audio/AudioProvider";
import { DAILY_GOAL_DEFAULT_XP } from "@/features/gamification/xp";
import { useAppState } from "@/state/AppStateProvider";
import { useAuth } from "@/state/AuthProvider";
import { useTheme, useThemeColors } from "@/state/ThemeProvider";
import { signOutPlayer, upgradeToGameMaster } from "@/service/authService";
import { flushSyncQueue, getSyncStatus, type SyncStatus } from "@/service/syncService";

const GOAL_OPTIONS = [20, 30, 50, 75, 100];

const MODE_OPTIONS: {
  value: ThemeMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: "light", label: "Light", icon: "sunny" },
  { value: "dark", label: "Dark", icon: "moon" },
  { value: "system", label: "System", icon: "phone-portrait" },
];

/** Settings: account, appearance, audio, goals, sync and your local data. */
export default function SettingsScreen() {
  const { state, actions } = useAppState();
  const { prefs, updatePrefs, playSfx } = useAudio();
  const { mode, resolved, setMode } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const { user, profile, configured, refresh } = useAuth();
  const [resetVisible, setResetVisible] = useState(false);
  const [replayVisible, setReplayVisible] = useState(false);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  // Become a Game Master upgrade flow (Players only).
  const [upgradeVisible, setUpgradeVisible] = useState(false);
  const [upgradeSuccessVisible, setUpgradeSuccessVisible] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState<string | null>(null);
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    getSyncStatus()
      .then((status) => {
        if (!cancelled) setSync(status);
      })
      .catch(() => setSync(null));
    return () => {
      cancelled = true;
    };
  }, [user, state]);

  async function manualSync() {
    setSyncing(true);
    await flushSyncQueue();
    try {
      setSync(await getSyncStatus());
    } catch {
      // Keep previous status.
    }
    setSyncing(false);
  }

  async function handleSignOut() {
    setSignOutVisible(false);
    await signOutPlayer();
    await refresh();
    show("Signed out. Local progress stays on this device.", "log-out");
  }

  /**
   * Calls the upgrade_to_game_master() RPC, then refreshes the auth profile so
   * the role flip (student -> teacher) takes effect immediately and this card
   * hides itself on the next render.
   */
  async function handleUpgrade() {
    setUpgradeVisible(false);
    setUpgrading(true);
    setUpgradeError(null);
    try {
      await upgradeToGameMaster();
      await refresh();
      setUpgrading(false);
      setUpgradeSuccessVisible(true);
    } catch (e) {
      setUpgrading(false);
      setUpgradeError(
        e instanceof Error ? e.message : "Could not complete the upgrade. Please try again.",
      );
    }
  }

  if (!state) return null;

  const preview = (name: SfxName) => playSfx(name);

  return (
    <View style={styles.root}>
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
      <SectionTitle
        title="Settings"
        subtitle="Account, appearance, audio, goals and your local data."
      />

      {/* Account (Player cloud identity) */}
      <NeoCard>
        <SectionTitle
          title="Account"
          subtitle="Connecting enables Games, quests and progress sync."
          right={
            user ? (
              <Chip label={profile?.display_name ?? "Player"} icon="person" bg={C.mint} />
            ) : (
              <Chip label="Guest" icon="people" bg={C.yellow} />
            )
          }
        />
        {user ? (
          <>
            <Text style={styles.accountText}>
              Signed in as {user.email ?? "your Player account"}
            </Text>
            <Text style={styles.accountHint}>
              Progress syncs to your account when online. Learning keeps working
              offline.
            </Text>
            <NeoButton
              label="Sign out"
              icon="log-out"
              variant="secondary"
              fullWidth
              onPress={() => setSignOutVisible(true)}
              style={{ marginTop: SPACING.md }}
            />
          </>
        ) : configured ? (
          <>
            <Text style={styles.accountText}>
              Guest mode: everything lives on this device only.
            </Text>
            <View style={styles.accountButtons}>
              <NeoButton
                label="Sign in"
                icon="log-in"
                onPress={() => router.push("/(auth)/sign-in")}
                style={{ flex: 1 }}
              />
              <NeoButton
                label="Create account"
                icon="person-add"
                variant="secondary"
                onPress={() => router.push("/(auth)/sign-up")}
                style={{ flex: 1 }}
              />
            </View>
            <Text style={styles.accountHint}>
              Creating an account never erases local progress. Existing guest
              progress stays right where it is.
            </Text>
          </>
        ) : (
          <Text style={styles.accountHint}>
            Cloud features are not configured on this device. Kodumi stays fully
            functional offline.
          </Text>
        )}
      </NeoCard>

      {/* Become a Game Master - only signed-in Players (role === 'student').
          Guests and existing Game Masters never see this card. */}
      {user && profile?.role === "student" ? (
        <NeoCard bg={C.lavender}>
          <SectionTitle
            title="Become a Game Master"
            subtitle="Create games and quests for your learners."
            right={<Chip label="Player" icon="school" bg={C.surface} />}
          />
          <Text style={styles.accountText}>
            Upgrading turns this account into a Game Master - same login, all
            progress and games kept.
          </Text>
          <Text style={styles.accountHint}>
            Games are created from the web dashboard. You keep every lesson,
            exam and companion you already earned.
          </Text>
          {upgradeError ? <Text style={styles.upgradeError}>{upgradeError}</Text> : null}
          <NeoButton
            label={upgrading ? "Upgrading..." : "Become a Game Master"}
            icon="shield"
            fullWidth
            disabled={upgrading}
            onPress={() => {
              setUpgradeError(null);
              setUpgradeVisible(true);
            }}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>
      ) : null}

      {/* Sync status (signed-in only) */}
      {user ? (
        <NeoCard>
          <SectionTitle
            title="Progress sync"
            subtitle="Finished lessons and exams upload automatically."
            right={
              sync && sync.pending > 0 ? (
                <Chip label={`${sync.pending} pending`} icon="albums" bg={C.yellow} />
              ) : (
                <Chip label="Up to date" icon="checkmark" bg={C.mint} />
              )
            }
          />
          <View style={styles.syncRow}>
            <Text style={styles.accountText}>
              Last sync: {sync?.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleString() : "Never"}
            </Text>
            <NeoButton
              label={syncing ? "Syncing..." : "Sync now"}
              icon="cloud-upload"
              size="sm"
              variant="secondary"
              disabled={syncing}
              onPress={manualSync}
            />
          </View>
        </NeoCard>
      ) : null}

      {/* Appearance */}
      <NeoCard>
        <SectionTitle
          title="Appearance"
          subtitle="Pick light or dark mode, or follow your device."
          right={
            <Chip
              label={resolved === "dark" ? "Dark on" : "Light on"}
              icon={resolved === "dark" ? "moon" : "sunny"}
              bg={resolved === "dark" ? C.lavender : C.yellow}
            />
          }
        />
        <View style={styles.modeRow}>
          {MODE_OPTIONS.map((option) => {
            const active = mode === option.value;
            return (
              <NeoButton
                key={option.value}
                label={option.label}
                icon={option.icon}
                size="sm"
                variant={active ? "primary" : "secondary"}
                onPress={() => setMode(option.value)}
                style={{ flex: 1, minWidth: 96 }}
              />
            );
          })}
        </View>
        <Text style={styles.modeHint}>
          System matches your device&apos;s dark mode setting. Your choice is
          saved on this device.
        </Text>
      </NeoCard>

      {/* Audio */}
      <NeoCard>
        <SectionTitle
          title="Sound"
          subtitle="All audio is bundled offline. Nothing streams."
          right={
            <Chip
              label={prefs.masterMuted ? "Muted" : "On"}
              icon={prefs.masterMuted ? "volume-mute" : "volume-high"}
              bg={prefs.masterMuted ? C.lockedBg : C.mint}
            />
          }
        />

        <View style={styles.audioRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Background music</Text>
            <Text style={styles.audioHint}>
              Soft fantasy loop, keeps playing across all tabs.
            </Text>
          </View>
          <NeoButton
            label={prefs.bgmEnabled && !prefs.masterMuted ? "On" : "Off"}
            icon="musical-notes"
            size="sm"
            variant={
              prefs.bgmEnabled && !prefs.masterMuted ? "primary" : "secondary"
            }
            onPress={() => updatePrefs({ bgmEnabled: !prefs.bgmEnabled })}
          />
        </View>
        <View style={styles.sliderRow}>
          <Ionicons name="volume-low" size={16} color={C.textMuted} />
          <View style={{ flex: 1 }}>
            <NeoSlider
              value={prefs.bgmVolume}
              label="Background music volume"
              disabled={!prefs.bgmEnabled || prefs.masterMuted}
              onChange={(v) =>
                updatePrefs({ bgmVolume: Math.round(v * 100) / 100 })
              }
            />
          </View>
          <Ionicons name="volume-high" size={16} color={C.textMuted} />
          <Text style={styles.sliderValue}>
            {Math.round(prefs.bgmVolume * 100)}%
          </Text>
        </View>

        <View style={[styles.audioRow, { marginTop: SPACING.lg }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Sound effects</Text>
            <Text style={styles.audioHint}>
              Taps, answers, celebrations and exam sounds.
            </Text>
          </View>
          <NeoButton
            label={prefs.sfxEnabled && !prefs.masterMuted ? "On" : "Off"}
            icon="pulse"
            size="sm"
            variant={
              prefs.sfxEnabled && !prefs.masterMuted ? "primary" : "secondary"
            }
            onPress={() => updatePrefs({ sfxEnabled: !prefs.sfxEnabled })}
          />
        </View>
        <View style={styles.sliderRow}>
          <Ionicons name="volume-low" size={16} color={C.textMuted} />
          <View style={{ flex: 1 }}>
            <NeoSlider
              value={prefs.sfxVolume}
              label="Sound effects volume"
              disabled={!prefs.sfxEnabled || prefs.masterMuted}
              onChange={(v) =>
                updatePrefs({ sfxVolume: Math.round(v * 100) / 100 })
              }
            />
          </View>
          <Ionicons name="volume-high" size={16} color={C.textMuted} />
          <Text style={styles.sliderValue}>
            {Math.round(prefs.sfxVolume * 100)}%
          </Text>
        </View>

        <View style={[styles.audioRow, { marginTop: SPACING.lg }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Master mute</Text>
            <Text style={styles.audioHint}>Silence everything at once.</Text>
          </View>
          <NeoButton
            label={prefs.masterMuted ? "Muted" : "Sound on"}
            icon={prefs.masterMuted ? "volume-mute" : "volume-high"}
            size="sm"
            variant={prefs.masterMuted ? "coral" : "secondary"}
            onPress={() => updatePrefs({ masterMuted: !prefs.masterMuted })}
          />
        </View>

        {/* Haptics (vibration feedback) - independent of the audio mute. */}
        <View style={[styles.audioRow, { marginTop: SPACING.lg }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Vibration</Text>
            <Text style={styles.audioHint}>
              Short buzzes on correct answers, mistakes and celebrations.
            </Text>
          </View>
          <NeoButton
            label={prefs.hapticsEnabled ? "On" : "Off"}
            icon="pulse"
            size="sm"
            variant={prefs.hapticsEnabled ? "primary" : "secondary"}
            onPress={() => updatePrefs({ hapticsEnabled: !prefs.hapticsEnabled })}
          />
        </View>

        {/* Reduced celebrations: fewer animations, same information. */}
        <View style={styles.audioRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.audioLabel}>Fewer celebrations</Text>
            <Text style={styles.audioHint}>
              Keep confetti and shake effects to a minimum.
            </Text>
          </View>
          <NeoButton
            label={prefs.celebrationsReduced ? "Reduced" : "Full"}
            icon="sparkles"
            size="sm"
            variant={prefs.celebrationsReduced ? "secondary" : "primary"}
            onPress={() =>
              updatePrefs({ celebrationsReduced: !prefs.celebrationsReduced })
            }
          />
        </View>

        <View style={[styles.previewRow, { marginTop: SPACING.lg }]}>
          <Text style={styles.audioLabel}>Preview effects:</Text>
          <View style={styles.previewChips}>
            <NeoButton
              label="Tap"
              size="sm"
              variant="secondary"
              onPress={() => preview("tap")}
            />
            <NeoButton
              label="Correct"
              size="sm"
              variant="mint"
              onPress={() => preview("correct")}
            />
            <NeoButton
              label="XP"
              size="sm"
              variant="yellow"
              onPress={() => preview("xp")}
            />
            <NeoButton
              label="Fanfare"
              size="sm"
              variant="lavender"
              onPress={() => preview("lesson_complete")}
            />
          </View>
        </View>
      </NeoCard>

      {/* Daily goal */}
      <NeoCard>
        <SectionTitle
          title="Daily goal"
          subtitle="How much XP you aim to earn each day."
          right={
            <Chip label={`${state.dailyGoalXp} XP`} icon="flag" bg={C.yellow} />
          }
        />
        <View style={styles.goalRow}>
          {GOAL_OPTIONS.map((option) => {
            const active = state.dailyGoalXp === option;
            return (
              <NeoButton
                key={option}
                label={`${option}`}
                size="sm"
                variant={active ? "primary" : "secondary"}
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

      {/* Landing tutorial */}
      <NeoCard>
        <SectionTitle
          title="Landing tutorial"
          subtitle="The intro walkthrough shown to brand-new learners."
        />
        <Text style={styles.modeHint}>
          Explains lessons, exams, companions and streaks in five short pages.
          You can replay it anytime - replaying never changes your progress.
        </Text>
        <NeoButton
          label="Replay tutorial"
          icon="play"
          variant="secondary"
          fullWidth
          onPress={() => setReplayVisible(true)}
          style={{ marginTop: SPACING.md }}
        />
      </NeoCard>

      {/* Data management */}
      <NeoCard bg={C.coral}>
        <SectionTitle
          title="Progress data"
          subtitle="Everything lives on this device only."
        />
        <Text style={styles.dataHint}>
          Resetting erases XP, streaks, completed lessons, exam attempts,
          test-out records, achievements and pending sync items. Audio settings,
          appearance and your companion stay. This cannot be undone.
        </Text>
        <NeoButton
          label={busy ? "Resetting..." : "Reset all progress"}
          icon="trash"
          variant="coral"
          fullWidth
          onPress={() => setResetVisible(true)}
          style={{ marginTop: SPACING.lg }}
        />
      </NeoCard>

      {/* Developer (dev builds only — sprite QA tools) */}
      {__DEV__ ? (
        <NeoCard>
          <SectionTitle
            title="Developer"
            subtitle="Sprite QA tools. Never included in production builds."
          />
          <NeoButton
            label="Sprite Lab"
            icon="construct"
            variant="secondary"
            fullWidth
            onPress={() => router.push("/sprite-lab")}
          />
          <NeoButton
            label="Sprite Bench (performance)"
            icon="speedometer"
            variant="secondary"
            fullWidth
            onPress={() => router.push("/sprite-bench")}
            style={{ marginTop: SPACING.sm }}
          />
          <NeoButton
            label="Care debug (room engine)"
            icon="heart-circle"
            variant="secondary"
            fullWidth
            onPress={() => router.push("/care-debug")}
            style={{ marginTop: SPACING.sm }}
          />
        </NeoCard>
      ) : null}

      {/* About */}
      <NeoCard>
        <SectionTitle title="About Kodumi" />
        <View style={styles.aboutList}>
          <View style={styles.aboutRow}>
            <Ionicons name="wallet" size={15} color={C.primary} />
            <Text style={styles.aboutText}>Version 2.0 - redesign release</Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="cloud-offline" size={15} color={C.primary} />
            <Text style={styles.aboutText}>
              Offline-first: full learning works offline, cloud sync is optional
            </Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="heart" size={15} color={C.primary} />
            <Text style={styles.aboutText}>
              Original pixel companions: Nimbus, Mochi, Ember, Moss and Orbit
            </Text>
          </View>
          <View style={styles.aboutRow}>
            <Ionicons name="musical-notes" size={15} color={C.primary} />
            <Text style={styles.aboutText}>
              All music and sounds are original generated audio
            </Text>
          </View>
        </View>
      </NeoCard>

      {/* Tutorial replay overlay (does not touch the stored first-launch flag) */}
      <Modal
        visible={replayVisible}
        animationType="fade"
        onRequestClose={() => setReplayVisible(false)}
        accessibilityLabel="Landing tutorial replay"
      >
        <LandingTutorial
          mode="replay"
          onFinish={() => setReplayVisible(false)}
        />
      </Modal>

      {/* Sign-out confirmation (never deletes local progress) */}
      <ConfirmDialog
        visible={signOutVisible}
        title="Sign out?"
        message="Your progress stays safe on this device. Signing back in restores your cloud connection and syncs any offline progress."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        destructive
        onConfirm={() => {
          void handleSignOut();
        }}
        onCancel={() => setSignOutVisible(false)}
      />

      <ConfirmDialog
        visible={resetVisible}
        title="Reset all progress?"
        message="This erases XP, streaks, completed lessons, exam attempts, test-out records and achievements on this device. Audio settings, appearance and your companion stay. This cannot be undone."
        confirmLabel="Erase everything"
        cancelLabel="Keep my progress"
        destructive
        onCancel={() => setResetVisible(false)}
        onConfirm={async () => {
          setResetVisible(false);
          setBusy(true);
          try {
            await actions.resetProgress();
            show("Progress has been reset.", "refresh");
          } finally {
            setBusy(false);
          }
        }}
      />

      {/* Become a Game Master: confirm -> RPC -> refreshed profile hides the card */}
      <ConfirmDialog
        visible={upgradeVisible}
        title="Become a Game Master?"
        message="This switches your account to the Game Master role. Same login, all progress and games kept. Games are created from the web dashboard."
        confirmLabel="Upgrade"
        cancelLabel="Not now"
        onConfirm={() => {
          void handleUpgrade();
        }}
        onCancel={() => setUpgradeVisible(false)}
      />

      <ConfirmDialog
        visible={upgradeSuccessVisible}
        title="You're now a Game Master!"
        message="Same login, everything kept. Open the web dashboard to create your first game, and the Game Master tab here to connect players."
        confirmLabel="Got it"
        cancelLabel="Close"
        onConfirm={() => setUpgradeSuccessVisible(false)}
        onCancel={() => setUpgradeSuccessVisible(false)}
      />
    </ScrollView>
      <StatusBarScrim insetTop={insets.top} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingHorizontal: SPACING.xl,
      gap: SPACING.lg,
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
    },
    accountText: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      color: C.navy,
      marginTop: SPACING.md,
    },
    accountHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
      marginTop: SPACING.md,
    },
    upgradeError: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
      marginTop: SPACING.md,
    },
    accountButtons: {
      flexDirection: "row",
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    syncRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: SPACING.md,
      marginTop: SPACING.md,
    },
    modeRow: {
      flexDirection: "row",
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: "wrap",
    },
    modeHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
      marginTop: SPACING.md,
    },
    audioRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.md,
      marginTop: SPACING.lg,
    },
    audioLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      color: C.navy,
    },
    audioHint: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      color: C.textMuted,
      marginTop: 2,
    },
    sliderRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    sliderValue: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.navy,
      width: 40,
      textAlign: "right",
    },
    previewRow: {
      gap: SPACING.sm,
    },
    previewChips: {
      flexDirection: "row",
      gap: SPACING.sm,
      flexWrap: "wrap",
    },
    goalRow: {
      flexDirection: "row",
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: "wrap",
    },
    goalHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: SPACING.md,
    },
    dataHint: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.sm,
    },
    aboutList: {
      gap: SPACING.md,
      marginTop: SPACING.md,
    },
    aboutRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: SPACING.sm,
    },
    aboutText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      color: C.navy,
      flex: 1,
    },
  });
