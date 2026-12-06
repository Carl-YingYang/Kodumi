import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoFieldLabel, NeoInput } from '@/components/ui/NeoInput';
import { Chip, NeoCard, SectionTitle } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';
import { getSyncStatus, flushSyncQueue, type SyncStatus } from '@/service/syncService';

/**
 * Game Master tab (Player-facing): connect to a learning Game with a Join
 * Code, manage joined Games and see cloud sync status. This is a connection
 * area for Players - the Game Master admin dashboard lives on the web.
 */

interface JoinedGame {
  gameId: string;
  joinedAt: string;
  name: string;
  description: string;
  status: string;
  ownerName: string | null;
  courseCount: number | null;
}

type JoinErrorCode =
  | 'not_authenticated'
  | 'too_many_attempts'
  | 'invalid_code'
  | 'game_archived'
  | 'game_not_open'
  | 'game_paused'
  | 'game_full'
  | 'already_joined'
  | 'unknown';

const JOIN_ERROR_MESSAGES: Record<JoinErrorCode, string> = {
  not_authenticated: 'Sign in with a Player account before joining a Game.',
  too_many_attempts: 'Too many code attempts. Wait a few minutes and try again.',
  invalid_code: 'That code is not valid. Check it with your Game Master.',
  game_archived: 'This Game is archived and no longer accepts Players.',
  game_not_open: 'This Game has not opened yet. Ask your Game Master to activate it.',
  game_paused: 'This Game is paused right now. Ask your Game Master to activate it.',
  game_full: 'This Game is full - no open player slots left.',
  already_joined: 'You are already a member of this Game.',
  unknown: 'Could not connect right now. Try again later.',
};

const GAME_STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  draft: 'Draft',
  paused: 'Paused',
  archived: 'Archived',
};

function friendlyDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function GameMasterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile, configured, loading } = useAuth();

  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [games, setGames] = useState<JoinedGame[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [welcomeGame, setWelcomeGame] = useState<{ name: string; ownerName: string | null } | null>(null);

  const loadGames = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setGames([]);
      return;
    }
    setGamesLoading(true);
    setGamesError(null);
    try {
      const { data, error } = await supabase
        .from('game_members')
        .select('game_id, joined_at, game:games(id, name, description, status, created_at)')
        .eq('player_id', user.id)
        .eq('status', 'active')
        .order('joined_at', { ascending: false });
      if (error) throw error;

      const rows = (data ?? []) as unknown as {
        game_id: string;
        joined_at: string;
        game: { id: string; name: string; description: string; status: string; created_at: string } | null;
      }[];

      // Owner display name + course counts resolve through the member-safe RPC.
      const detailed = await Promise.all(
        rows.slice(0, 20).map(async (row): Promise<JoinedGame> => {
          const game = row.game;
          if (!game) {
            return {
              gameId: row.game_id,
              joinedAt: row.joined_at,
              name: 'Game',
              description: '',
              status: 'active',
              ownerName: null,
              courseCount: null,
            };
          }
          const { data: overview } = await supabase.rpc('get_game_overview', {
            p_game_id: game.id,
          });
          return {
            gameId: game.id,
            joinedAt: row.joined_at,
            name: game.name,
            description: game.description,
            status: game.status,
            ownerName: (overview as { owner_name?: string } | null)?.owner_name ?? null,
            courseCount: Array.isArray((overview as { courses?: unknown[] } | null)?.courses)
              ? ((overview as { courses: unknown[] }).courses.length)
              : null,
          };
        }),
      );
      setGames(detailed);
    } catch (err) {
      setGamesError(err instanceof Error ? err.message : 'Could not load your Games.');
    } finally {
      setGamesLoading(false);
    }
  }, [user]);

  const loadSync = useCallback(async () => {
    try {
      setSync(await getSyncStatus());
    } catch {
      setSync(null);
    }
  }, []);

  useEffect(() => {
    // One-time load of the player's Games (external system: Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadGames();
    void loadSync();
  }, [loadGames, loadSync]);

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();
    return games.filter((game) => {
      if (statusFilter === 'active' && game.status !== 'active' && game.status !== 'paused') return false;
      if (statusFilter === 'archived' && game.status !== 'archived') return false;
      if (!query) return true;
      return (
        game.name.toLowerCase().includes(query) ||
        (game.ownerName ?? '').toLowerCase().includes(query)
      );
    });
  }, [games, search, statusFilter]);

  async function joinGame() {
    const supabase = getSupabaseClient();
    const value = code.trim().toUpperCase();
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
      if (result.error === 'already_joined') {
        setJoinError(JOIN_ERROR_MESSAGES.already_joined);
        return;
      }
      setCode('');
      setWelcomeGame({ name: result.game?.name ?? 'Game', ownerName: result.game?.owner_name ?? null });
      await loadGames();
    } catch {
      setJoinError('Could not reach Kodumi cloud. Check your connection.');
    } finally {
      setJoining(false);
    }
  }

  async function manualSync() {
    setSyncing(true);
    await flushSyncQueue();
    await loadSync();
    setSyncing(false);
  }

  // --- Guest / unconfigured state -------------------------------------
  if (!configured) {
    return (
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 }]}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle
          title="Game Master"
          subtitle="Connect to your learning Games."
        />
        <NeoCard bg={C.lockedBg}>
          <View style={styles.emptyIconRow}>
            <Ionicons name="cloud-offline" size={26} color={C.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Cloud not configured</Text>
          <Text style={styles.emptyText}>
            Kodumi keeps learning fully offline. To join Games, the app needs the
            shared Supabase environment (EXPO_PUBLIC_SUPABASE_URL and
            EXPO_PUBLIC_SUPABASE_ANON_KEY) before building.
          </Text>
        </NeoCard>
        <Text style={styles.footnote}>
          Lessons, exams, XP and companions keep working without any connection.
        </Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 }]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Game Master"
        subtitle="Connect to your learning Games."
        right={
          user && profile ? <Chip label={profile.display_name} icon="person" bg={C.lavender} /> : undefined
        }
      />

      {/* Join by code */}
      <NeoCard>
        <SectionTitle title="Join a Game" subtitle="Enter the Join Code from your Game Master." />
        {user ? (
          <View style={styles.joinRow}>
            <NeoFieldLabel text="Join code" />
            <NeoInput
              value={code}
              onChangeText={(value) => setCode(value.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="ABCD2345"
              maxLength={16}
              invalid={Boolean(joinError)}
            />
            {joinError ? <Text style={styles.errorText}>{joinError}</Text> : null}
            <NeoButton
              label={joining ? 'Connecting...' : 'Connect'}
              icon="link"
              fullWidth
              disabled={joining}
              onPress={joinGame}
              style={{ marginTop: SPACING.md }}
            />
          </View>
        ) : (
          <View style={styles.guestBox}>
            <Text style={styles.guestText}>
              Connect to a Game Master to join a learning Game. Guests can keep
              learning offline - joining a Game needs a Player account.
            </Text>
            <NeoButton
              label="Sign in"
              icon="log-in"
              fullWidth
              onPress={() => router.push('/(auth)/sign-in')}
              style={{ marginTop: SPACING.md }}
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
      </NeoCard>

      {/* Joined games */}
      <SectionTitle
        title="My Games"
        subtitle={user ? `${games.length} joined Game${games.length === 1 ? '' : 's'}` : 'Available after you sign in.'}
      />

      {loading && !user ? (
        <NeoCard>
          <Text style={styles.mutedText}>Checking your account...</Text>
        </NeoCard>
      ) : null}

      {!loading && user && gamesLoading ? (
        <NeoCard>
          <Text style={styles.mutedText}>Loading your Games...</Text>
        </NeoCard>
      ) : null}

      {!loading && user && gamesError ? (
        <NeoCard bg={C.coral}>
          <Text style={styles.errorText}>{gamesError}</Text>
          <NeoButton label="Retry" icon="refresh" size="sm" variant="secondary" onPress={() => void loadGames()} style={{ marginTop: SPACING.md }} />
        </NeoCard>
      ) : null}

      {!loading && user && !gamesLoading && !gamesError && games.length === 0 ? (
        <NeoCard bg={C.lockedBg}>
          <View style={styles.emptyIconRow}>
            <Ionicons name="game-controller" size={26} color={C.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>No Games yet</Text>
          <Text style={styles.emptyText}>
            Ask your Game Master for a Join Code and connect above. Quests,
            assignments and shared progress show up here.
          </Text>
        </NeoCard>
      ) : null}

      {!loading && user && games.length > 0 ? (
        <>
          <NeoCard>
            <NeoFieldLabel text="Search my Games" />
            <NeoInput
              value={search}
              onChangeText={setSearch}
              placeholder="Game or Game Master name"
              autoCapitalize="none"
            />
            <View style={styles.filterRow}>
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'active', label: 'Active' },
                  { key: 'archived', label: 'Archived' },
                ] as const
              ).map((option) => (
                <NeoButton
                  key={option.key}
                  label={option.label}
                  size="sm"
                  variant={statusFilter === option.key ? 'primary' : 'secondary'}
                  onPress={() => setStatusFilter(option.key)}
                />
              ))}
            </View>
          </NeoCard>

          {filteredGames.length === 0 ? (
            <NeoCard bg={C.lockedBg}>
              <Text style={styles.emptyTitle}>No matching Games</Text>
              <Text style={styles.emptyText}>Try a different search or filter.</Text>
            </NeoCard>
          ) : (
            filteredGames.map((game) => (
              <NeoCard key={game.gameId} bg={game.status === 'active' ? C.mint : C.lockedBg}>
                <View style={styles.gameHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gameName}>{game.name}</Text>
                    <Text style={styles.gameOwner}>
                      Game Master: {game.ownerName ?? 'Unknown'}
                    </Text>
                  </View>
                  <Chip label={GAME_STATUS_LABELS[game.status] ?? game.status} bg={C.surface} />
                </View>
                {game.description ? <Text style={styles.gameDesc}>{game.description}</Text> : null}
                <View style={styles.gameMeta}>
                  <Chip label={`Joined ${friendlyDate(game.joinedAt)}`} icon="calendar" bg={C.surface} />
                  {game.courseCount !== null ? (
                    <Chip
                      label={`${game.courseCount} course${game.courseCount === 1 ? '' : 's'}`}
                      icon="map"
                      bg={C.surface}
                    />
                  ) : null}
                </View>
                <NeoButton
                  label={game.status === 'active' ? 'Open Game' : 'View Game'}
                  icon="arrow-forward"
                  fullWidth
                  variant={game.status === 'active' ? 'primary' : 'secondary'}
                  onPress={() =>
                    router.push({
                      pathname: '/game/[gameId]',
                      params: { gameId: game.gameId },
                    })
                  }
                  style={{ marginTop: SPACING.md }}
                />
              </NeoCard>
            ))
          )}
        </>
      ) : null}

      {/* Sync status (signed-in Players only) */}
      {user ? (
        <NeoCard>
          <SectionTitle
            title="Progress sync"
            subtitle="Finished lessons and exams upload automatically when online."
            right={
              sync && sync.pending > 0 ? (
                <Chip label={`${sync.pending} pending`} icon="albums" bg={C.yellow} />
              ) : (
                <Chip label="Up to date" icon="checkmark" bg={C.mint} />
              )
            }
          />
          <View style={styles.syncMeta}>
            <Text style={styles.syncText}>
              Last sync: {sync?.lastSyncAt ? friendlyDate(sync.lastSyncAt) : 'Never'}
            </Text>
            <NeoButton
              label={syncing ? 'Syncing...' : 'Sync now'}
              icon="cloud-upload"
              size="sm"
              variant="secondary"
              disabled={syncing}
              onPress={manualSync}
            />
          </View>
          <Text style={styles.syncNote}>
            Sync never blocks lessons or exams. Anything finished offline uploads
            when you are back online.
          </Text>
        </NeoCard>
      ) : null}

      <Text style={styles.footnote}>
        The Game Master manages Games and quests from the web dashboard - this tab
        is your Player-side connection.
      </Text>

      <ConfirmDialog
        visible={welcomeGame !== null}
        title="Connected"
        message={
          welcomeGame
            ? `You joined "${welcomeGame.name}"${welcomeGame.ownerName ? ` with Game Master ${welcomeGame.ownerName}` : ''}. Assignments and courses are now visible in this Game.`
            : ''
        }
        confirmLabel="Great"
        cancelLabel="Close"
        onConfirm={() => setWelcomeGame(null)}
        onCancel={() => setWelcomeGame(null)}
      />
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    joinRow: {
      marginTop: SPACING.lg,
      gap: SPACING.sm,
    },
    guestBox: {
      marginTop: SPACING.lg,
    },
    guestText: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
      color: C.navy,
      opacity: 0.85,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
    },
    filterRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: 'wrap',
    },
    gameHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    gameName: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      color: C.navy,
    },
    gameOwner: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
      marginTop: 2,
    },
    gameDesc: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.md,
    },
    gameMeta: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
    emptyIconRow: {
      alignItems: 'center',
      paddingVertical: SPACING.sm,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    emptyText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.textMuted,
      textAlign: 'center',
      marginTop: SPACING.sm,
    },
    mutedText: {
      fontFamily: FONT.semibold,
      fontSize: 13.5,
      color: C.textMuted,
    },
    syncMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: SPACING.lg,
      gap: SPACING.md,
    },
    syncText: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      color: C.navy,
      flex: 1,
    },
    syncNote: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
      marginTop: SPACING.md,
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
      marginTop: SPACING.sm,
    },
  });
