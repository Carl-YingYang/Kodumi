import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { BORDER_WIDTH, FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { CoachMark, useCoachMark } from '@/components/navigation/CoachMark';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';
import { JoinCodeCard } from '@/components/games/JoinCodeCard';
import { GamesActionTile } from '@/components/games/GamesActionTile';
import { ProfileButton } from '@/components/games/ProfileButton';
import { ProfileSheet } from '@/components/games/ProfileSheet';
import { PublicGamesModal } from '@/components/games/PublicGamesModal';
import { CreateGameModal } from '@/components/games/CreateGameModal';
import { DuelsPreview } from '@/components/games/DuelsPreview';
import { JOIN_ERROR_MESSAGES, type JoinErrorCode } from '@/features/games/joinErrors';

/** Max content width so the hub stays centered on wide screens (matches Courses). */
const CONTENT_MAX_WIDTH = 560;

/**
 * Games tab hub: a compact "Join with code" card, three action tiles (Public
 * Games, Create a Game, Duels preview) and the profile button. Everything
 * else lives in modals built on the shared BottomSheet shell. Join-by-code
 * logic and the deep-link auto-join flow are unchanged from the previous
 * screen; progress sync lives in Settings.
 */
export default function GameMasterScreen() {
  const coach = useCoachMark('games');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile, configured, loading } = useAuth();

  // --- Join by code (logic unchanged from the previous screen) ----------
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [welcomeGame, setWelcomeGame] = useState<{ name: string; ownerName: string | null } | null>(null);

  // --- Modals -----------------------------------------------------------
  const [publicsOpen, setPublicsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createInfoOpen, setCreateInfoOpen] = useState(false);
  const [duelsOpen, setDuelsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const isGameMaster = profile?.role === 'teacher';

  // --- Open-games count pill (real data only) ---------------------------
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [countLoading, setCountLoading] = useState(false);

  const loadOpenCount = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setOpenCount(null);
      return;
    }
    setCountLoading(true);
    try {
      const { data, error } = await supabase.rpc('discover_public_games', {
        p_search: null,
        p_limit: 20,
        p_offset: 0,
      });
      const result = (data ?? {}) as { error: string | null; games: { id: string }[] | null };
      if (error || result.error) {
        setOpenCount(null);
        return;
      }
      setOpenCount((result.games ?? []).length);
    } catch {
      setOpenCount(null);
    } finally {
      setCountLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // One-time count load; refreshed after joins and modal closes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOpenCount();
  }, [loadOpenCount]);

  async function joinGame(forcedCode?: string) {
    const supabase = getSupabaseClient();
    const value = (typeof forcedCode === 'string' ? forcedCode : code).trim().toUpperCase();
    if (!supabase) {
      setJoinError('Cloud is not configured on this device.');
      return;
    }
    if (!user) {
      setJoinError('Sign in with a Player account before joining a Game.');
      return;
    }
    // Local format check only; the server validates the real code.
    if (value.length < 4 || value.length > 16) {
      setJoinError('Enter the 8-character code from your Game Master.');
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const { data, error } = await supabase.rpc('join_game_by_code', { p_code: value });
      const result = (data ?? {}) as { error: string | null; game?: { name: string; owner_name: string | null } };
      if (error || result.error) {
        const codeKey = (result.error ?? 'unknown') as JoinErrorCode;
        setJoinError(JOIN_ERROR_MESSAGES[codeKey] ?? JOIN_ERROR_MESSAGES.unknown);
        return;
      }
      setCode('');
      setWelcomeGame({ name: result.game?.name ?? 'Game', ownerName: result.game?.owner_name ?? null });
      void loadOpenCount();
    } catch {
      setJoinError('Could not reach Kodumi cloud. Check your connection.');
    } finally {
      setJoining(false);
    }
  }

  // --- Deep-link join (kodumi://join?code=... / https://.../join?code=...)
  const lastLinkUrl = useRef<string | null>(null);
  const [pendingLinkCode, setPendingLinkCode] = useState<string | null>(null);

  /**
   * Extracts a join code from a Kodumi deep link: kodumi://join?code=XXXX or
   * https://<host>/join?code=XXXX. Returns null for anything else (defensive).
   */
  const joinCodeFromUrl = useCallback((url: string): string | null => {
    try {
      const parsed = Linking.parse(url);
      const segments = (parsed.path ?? '').split('/').filter(Boolean);
      const isJoinRoute = parsed.hostname === 'join' || segments[0] === 'join';
      if (!isJoinRoute) return null;
      const raw = parsed.queryParams?.code;
      if (typeof raw !== 'string') return null;
      const value = raw.trim().toUpperCase();
      // Same local format check as manual code entry; the server validates the rest.
      if (value.length < 4 || value.length > 16) return null;
      return value;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    // Join-code deep links: prefill the input and auto-attempt the join once
    // per link. The listener is registered on mount and the initial URL is
    // handled too. Invalid or unrelated URLs are ignored.
    const processLink = (url: string) => {
      const parsedCode = joinCodeFromUrl(url);
      if (!parsedCode) return;
      if (lastLinkUrl.current === url) return; // auto-join only once per link
      lastLinkUrl.current = url;
      setCode(parsedCode); // prefill the join-code input
      setPendingLinkCode(parsedCode);
    };
    void Linking.getInitialURL()
      .then((url) => {
        if (url) processLink(url);
      })
      .catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => processLink(url));
    return () => subscription.remove();
  }, [joinCodeFromUrl]);

  useEffect(() => {
    // Auto-join from a deep link once the auth state has settled.
    if (!pendingLinkCode || loading) return;
    const linkCode = pendingLinkCode;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consuming the queued deep-link code requires clearing it here
    setPendingLinkCode(null);
    void joinGame(linkCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLinkCode, loading]);

  const closeWelcome = useCallback(() => {
    setWelcomeGame(null);
    void loadOpenCount(); // joined games changed the open-games count
  }, [loadOpenCount]);

  const closePublics = useCallback(() => {
    setPublicsOpen(false);
    void loadOpenCount(); // joins/opens inside the sheet may change the count
  }, [loadOpenCount]);

  const openCreate = useCallback(() => {
    setCreateInfoOpen(false);
    setCreateOpen(true);
  }, []);

  // --- Guest / unconfigured state -------------------------------------
  const tint = {
    publicGames: C.secondaryBlue,
    createGame: C.lavender,
    duels: C.coral,
  } as const;

  if (!configured) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.titleBlock}>
            <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
              Games
            </Text>
            <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>
              Play with friends or join a room.
            </Text>
          </View>
          <View style={[styles.stateCard, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
            <View style={styles.emptyIconRow}>
              <Ionicons name="cloud-offline" size={26} color={C.textMuted} />
            </View>
            <Text style={[styles.stateTitle, { color: C.navy }]}>Cloud not configured</Text>
            <Text style={[styles.stateBody, { color: C.textMuted }]}>
              Kodumi keeps learning fully offline. To join games, the app needs the
              shared Supabase environment before building.
            </Text>
            <Text style={[styles.stateFootnote, { color: C.textMuted }]}>
              Lessons, exams, XP and companions keep working without any connection.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {coach.visible ? (
          <CoachMark
            icon="game-controller"
            message="Play games to practice and win XP prizes."
            onDismiss={coach.dismiss}
          />
        ) : null}
        {/* 0 - Title row: minimal, profile button on the right */}
        <View style={styles.titleBlock}>
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <Text style={[styles.screenTitle, { color: C.navy }]} accessibilityRole="header">
                Games
              </Text>
              <Text style={[styles.screenSubtitle, { color: C.textMuted }]}>
                Play with friends or join a room.
              </Text>
            </View>
            {/* Profile works for guests too (name falls back to "Guest"). */}
            <ProfileButton
              displayName={profile?.display_name ?? 'Guest'}
              onPress={() => setProfileOpen(true)}
            />
          </View>
        </View>

        {/* 1 - Join with code (primary action) */}
        <View style={styles.joinWrap}>
          {user ? (
            <JoinCodeCard
              code={code}
              onChangeCode={setCode}
              error={joinError}
              joining={joining}
              onConnect={() => void joinGame()}
            />
          ) : (
            <View style={[styles.stateCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
              <View style={styles.emptyIconRow}>
                <Ionicons name="key" size={24} color={C.textMuted} />
              </View>
              <Text style={[styles.stateTitle, { color: C.navy }]}>Join with code</Text>
              <Text style={[styles.stateBody, { color: C.textMuted }]}>
                Connect to a Game Master to join a learning game. Guests can keep learning offline.
              </Text>
              <NeoButton
                label="Sign in"
                icon="log-in"
                fullWidth
                onPress={() => router.push('/(auth)/sign-in')}
              />
              <NeoButton
                label="Create Player account"
                icon="person-add"
                variant="secondary"
                fullWidth
                onPress={() => router.push('/(auth)/sign-up')}
                style={{ marginTop: SPACING.md }}
              />
            </View>
          )}
        </View>

        {/* 2 - Action tiles */}
        <View style={styles.tiles}>
          <GamesActionTile
            label="Public Games"
            description="Browse and join open games."
            icon="compass"
            tint={tint.publicGames}
            countPill={
              user && openCount !== null && openCount > 0
                ? openCount >= 20
                  ? '20+ open'
                  : `${openCount} open`
                : null
            }
            countLoading={Boolean(user) && countLoading}
            onPress={() => setPublicsOpen(true)}
          />

          <GamesActionTile
            label="Create a Game"
            description={
              isGameMaster
                ? 'Set topics, share the join code.'
                : 'Game Masters build games for players.'
            }
            icon="construct"
            tint={tint.createGame}
            badge={isGameMaster ? null : 'Game Master only'}
            locked={!isGameMaster}
            onPress={() => (isGameMaster ? setCreateOpen(true) : setCreateInfoOpen(true))}
          />

          <GamesActionTile
            label="Duels"
            description="Live 1v1 question battles."
            icon="flash"
            tint={tint.duels}
            badge="Coming soon"
            onPress={() => setDuelsOpen(true)}
          />
        </View>
      </ScrollView>

      {/* Modals (shared BottomSheet shell, above the bottom nav) */}
      <PublicGamesModal
        visible={publicsOpen}
        onClose={closePublics}
        onCreateGame={() => {
          // Same permission rule as the Create tile: GMs get the form,
          // everyone else gets the informational sheet.
          setPublicsOpen(false);
          if (isGameMaster) openCreate();
          else setCreateInfoOpen(true);
        }}
      />
      <CreateGameModal visible={createOpen} onClose={() => setCreateOpen(false)} />
      <DuelsPreview visible={duelsOpen} onClose={() => setDuelsOpen(false)} />
      <ProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
      <CreateInfoSheet visible={createInfoOpen} onClose={() => setCreateInfoOpen(false)} />

      <ConfirmDialog
        visible={welcomeGame !== null}
        title="Connected"
        message={
          welcomeGame
            ? `You joined "${welcomeGame.name}"${welcomeGame.ownerName ? ` with Game Master ${welcomeGame.ownerName}` : ''}. Courses and quests are now visible in this game.`
            : ''
        }
        confirmLabel="Great"
        cancelLabel="Close"
        onConfirm={closeWelcome}
        onCancel={closeWelcome}
      />
    </View>
  );
}

/**
 * Informational (non-actionable) sheet for non-Game-Master accounts tapping
 * the locked Create tile. Explains who can create games and how to get there.
 */
function CreateInfoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Game Master only"
      nativeId="create-game-info-sheet"
    >
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
          <Ionicons name="lock-closed" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Create a Game
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>Game Master only</Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Ionicons name="close" size={20} color={C.navy} />
        </Pressable>
      </View>

      <View style={styles.infoBody}>
        <View style={[styles.infoCard, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name="information-circle" size={22} color={C.textMuted} />
          <Text style={[styles.infoText, { color: C.navy }]}>
            Creating games is a Game Master tool. Game Masters pick course topics,
            create a game and share its join code (or list it publicly) for their
            players.
          </Text>
          <Text style={[styles.infoText, { color: C.textMuted }]}>
            You can become a Game Master from Settings - your progress, XP and
            companions stay exactly the same.
          </Text>
        </View>
        <NeoButton label="Close" variant="secondary" fullWidth onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: C.background,
    },
    content: {
      paddingBottom: 160,
    },
    titleBlock: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.sm,
      paddingBottom: SPACING.sm,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    titleText: {
      flex: 1,
      minWidth: 0,
    },
    screenTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
    },
    screenSubtitle: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      marginTop: 2,
    },
    tiles: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.md,
      gap: SPACING.lg,
    },
    joinWrap: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: SPACING.xl,
      paddingTop: SPACING.md,
    },
    stateCard: {
      borderWidth: BORDER_WIDTH,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    emptyIconRow: {
      alignItems: 'center',
      paddingVertical: SPACING.sm,
    },
    stateTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    stateBody: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      textAlign: 'center',
      marginTop: SPACING.sm,
      marginBottom: SPACING.md,
    },
    stateFootnote: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.md,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerCount: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: C.shadow,
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 2,
    },
    closePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    infoBody: {
      flex: 1,
      minHeight: 0,
      gap: SPACING.lg,
    },
    infoCard: {
      borderWidth: BORDER_WIDTH,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      gap: SPACING.md,
      alignItems: 'flex-start',
    },
    infoText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
    },
  });
