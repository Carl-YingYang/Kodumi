import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Header,
    Screen,
    Skeleton,
    friendlyError,
} from '@/components/ui/core';
import { TextField } from '@/components/ui/inputs';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';

/**
 * Classes (learner-facing stack screen): discover public classes, join one
 * with an invite code (manual or deep link) and open joined classes.
 * Instructor admin lives on the web; this screen only connects learners.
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

/** Row of the discover_public_games RPC result (migration 00005). */
interface DiscoverGame {
  id: string;
  name: string;
  description: string;
  status: string;
  visibility: string;
  owner_name: string | null;
  member_count: number;
  max_players: number | null;
  course_count: number;
  joined: boolean;
  is_owner: boolean;
  created_at: string;
}

/** supabase-js v2 returns the jsonb payload of discover_public_games directly. */
interface DiscoverRpcResult {
  error: 'not_authenticated' | null;
  games: DiscoverGame[] | null;
}

/** jsonb payload of join_public_game (error codes mirror join_game_by_code). */
interface JoinPublicRpcResult {
  error: string | null;
  game?: {
    id: string;
    name: string;
    description: string;
    status: string;
    owner_name: string | null;
  };
}

const DISCOVER_PAGE_SIZE = 20;

type JoinErrorCode =
  | 'not_authenticated'
  | 'too_many_attempts'
  | 'invalid_code'
  | 'not_found'
  | 'not_public'
  | 'is_owner'
  | 'game_archived'
  | 'game_not_open'
  | 'game_paused'
  | 'game_full'
  | 'already_joined'
  | 'unknown';

const JOIN_ERROR_MESSAGES: Record<JoinErrorCode, string> = {
  not_authenticated: 'Sign in first to join a class.',
  too_many_attempts: 'Too many code attempts. Wait a few minutes and try again.',
  invalid_code: "That code isn't valid. Check it with your instructor.",
  not_found: "That class no longer exists. Double-check the code or link.",
  not_public: 'This class is private. Ask the instructor for an invite code.',
  is_owner: 'You own this class.',
  game_archived: 'This class is archived and no longer accepts learners.',
  game_not_open: 'This class has not opened yet. Ask your instructor to open it.',
  game_paused: 'Joining is closed right now. Ask your instructor to reopen it.',
  game_full: 'This class is full.',
  already_joined: 'You are already in this class.',
  unknown: 'Could not connect right now. Try again later.',
};

/**
 * Extracts an invite code from a Kodumi deep link: kodumi://join?code=XXXX or
 * https://<host>/join?code=XXXX. Returns null for anything else (defensive).
 */
function joinCodeFromUrl(url: string): string | null {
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
}

const CLASS_STATUS_LABELS: Record<string, string> = {
  active: 'Open',
  draft: 'Draft',
  paused: 'Joining closed',
  archived: 'Archived',
};

function friendlyDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function ClassesScreen() {
  const router = useRouter();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, loading } = useAuth();

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [games, setGames] = useState<JoinedGame[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [welcomeGame, setWelcomeGame] = useState<{ name: string; ownerName: string | null } | null>(null);

  // --- Discover public classes -------------------------------------------
  const [discoverSearch, setDiscoverSearch] = useState('');
  const [debouncedDiscoverSearch, setDebouncedDiscoverSearch] = useState('');
  const [discoverGames, setDiscoverGames] = useState<DiscoverGame[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverLoadingMore, setDiscoverLoadingMore] = useState(false);
  const [discoverLoadMoreError, setDiscoverLoadMoreError] = useState<string | null>(null);
  const [discoverExhausted, setDiscoverExhausted] = useState(false);
  const [discoverTick, setDiscoverTick] = useState(0);
  const [joiningDiscoverId, setJoiningDiscoverId] = useState<string | null>(null);
  const [discoverJoinError, setDiscoverJoinError] = useState<{ gameId: string; message: string } | null>(null);

  // --- Deep-link join (kodumi://join?code=... / https://.../join?code=...)
  const lastLinkUrl = useRef<string | null>(null);
  const [pendingLinkCode, setPendingLinkCode] = useState<string | null>(null);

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
              name: 'Class',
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
      setGamesError(friendlyError(err));
    } finally {
      setGamesLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // One-time load of joined classes (external system: Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadGames();
  }, [loadGames]);

  // --- Discover: debounced search input --------------------------------
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedDiscoverSearch(discoverSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [discoverSearch]);

  const loadDiscover = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      // Guests never fetch discovery - the UI shows the signed-out state.
      setDiscoverGames([]);
      setDiscoverError(null);
      setDiscoverExhausted(true);
      return;
    }
    setDiscoverLoading(true);
    setDiscoverError(null);
    setDiscoverLoadMoreError(null);
    try {
      const { data, error } = await supabase.rpc('discover_public_games', {
        p_search: debouncedDiscoverSearch.length > 0 ? debouncedDiscoverSearch : null,
        p_limit: DISCOVER_PAGE_SIZE,
        p_offset: 0,
      });
      const result = (data ?? {}) as DiscoverRpcResult;
      if (error) throw error;
      if (result.error) {
        throw new Error(JOIN_ERROR_MESSAGES.not_authenticated);
      }
      const page = result.games ?? [];
      setDiscoverGames(page);
      // A full page means more results may exist -> offer "Load more".
      setDiscoverExhausted(page.length < DISCOVER_PAGE_SIZE);
    } catch (err) {
      setDiscoverError(friendlyError(err));
    } finally {
      setDiscoverLoading(false);
    }
  }, [user, debouncedDiscoverSearch]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadDiscover();
  }, [loadDiscover, discoverTick]);

  useEffect(() => {
    // Deep links: prefill the input and auto-attempt the join once per link.
    const processLink = (url: string) => {
      const parsedCode = joinCodeFromUrl(url);
      if (!parsedCode) return;
      if (lastLinkUrl.current === url) return; // auto-join only once per link
      lastLinkUrl.current = url;
      setCode(parsedCode); // prefill the invite-code input
      setPendingLinkCode(parsedCode);
    };
    void Linking.getInitialURL()
      .then((url) => {
        if (url) processLink(url);
      })
      .catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => processLink(url));
    return () => subscription.remove();
  }, []);

  async function joinGame(forcedCode?: string) {
    const supabase = getSupabaseClient();
    const value = (typeof forcedCode === 'string' ? forcedCode : code).trim().toUpperCase();
    if (!supabase) {
      setCodeError('Online joining is not set up on this device.');
      return;
    }
    if (!user) {
      setCodeError(JOIN_ERROR_MESSAGES.not_authenticated);
      return;
    }
    // Local format check only; the server validates the real code.
    if (value.length < 4 || value.length > 16) {
      setCodeError('Enter the code from your instructor.');
      return;
    }
    setJoining(true);
    setCodeError(null);
    try {
      const { data, error } = await supabase.rpc('join_game_by_code', { p_code: value });
      const result = (data ?? {}) as { error: string | null; game?: { name: string; owner_name: string | null } };
      if (error || result.error) {
        const codeKey = (result.error ?? 'unknown') as JoinErrorCode;
        setCodeError(JOIN_ERROR_MESSAGES[codeKey] ?? JOIN_ERROR_MESSAGES.unknown);
        return;
      }
      setCode('');
      setWelcomeGame({ name: result.game?.name ?? 'Class', ownerName: result.game?.owner_name ?? null });
      await loadGames();
    } catch {
      setCodeError('Could not reach Kodumi right now. Check your connection.');
    } finally {
      setJoining(false);
    }
  }

  useEffect(() => {
    // Auto-join from a deep link once the auth state has settled.
    if (!pendingLinkCode || loading) return;
    const linkCode = pendingLinkCode;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consuming the queued deep-link code requires clearing it here
    setPendingLinkCode(null);
    void joinGame(linkCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLinkCode, loading]);

  async function loadMoreDiscover() {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    if (discoverLoading || discoverLoadingMore || discoverExhausted) return;
    setDiscoverLoadingMore(true);
    setDiscoverLoadMoreError(null);
    try {
      const { data, error } = await supabase.rpc('discover_public_games', {
        p_search: debouncedDiscoverSearch.length > 0 ? debouncedDiscoverSearch : null,
        p_limit: DISCOVER_PAGE_SIZE,
        p_offset: discoverGames.length,
      });
      const result = (data ?? {}) as DiscoverRpcResult;
      if (error || result.error) throw new Error(JOIN_ERROR_MESSAGES.unknown);
      const page = result.games ?? [];
      setDiscoverGames((prev) => [...prev, ...page]);
      setDiscoverExhausted(page.length < DISCOVER_PAGE_SIZE);
    } catch {
      setDiscoverLoadMoreError("Couldn't load more classes. Check your connection and try again.");
    } finally {
      setDiscoverLoadingMore(false);
    }
  }

  function openDiscoverGame(game: DiscoverGame) {
    // Joined learners and owners go straight into the class; everyone else
    // sees the public preview screen first.
    if (game.joined || game.is_owner) {
      router.push({ pathname: '/game/[gameId]', params: { gameId: game.id } });
      return;
    }
    router.push({ pathname: '/discover/[gameId]', params: { gameId: game.id } });
  }

  async function joinDiscoverGame(game: DiscoverGame) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setDiscoverJoinError({ gameId: game.id, message: 'Online joining is not set up on this device.' });
      return;
    }
    if (!user) {
      setDiscoverJoinError({ gameId: game.id, message: JOIN_ERROR_MESSAGES.not_authenticated });
      return;
    }
    setJoiningDiscoverId(game.id);
    setDiscoverJoinError(null);
    try {
      const { data, error } = await supabase.rpc('join_public_game', { p_game_id: game.id });
      const result = (data ?? {}) as JoinPublicRpcResult;
      if (error || result.error) {
        const codeKey = (result.error ?? 'unknown') as JoinErrorCode;
        setDiscoverJoinError({
          gameId: game.id,
          message: JOIN_ERROR_MESSAGES[codeKey] ?? JOIN_ERROR_MESSAGES.unknown,
        });
        return;
      }
      setWelcomeGame({
        name: result.game?.name ?? game.name,
        ownerName: result.game?.owner_name ?? game.owner_name,
      });
      setDiscoverTick((t) => t + 1); // refresh discover list (joined flags)
      await loadGames(); // refresh joined classes
    } catch {
      setDiscoverJoinError({ gameId: game.id, message: 'Could not reach Kodumi right now. Check your connection.' });
    } finally {
      setJoiningDiscoverId(null);
    }
  }

  // --- Signed-out prompt ------------------------------------------------
  if (!user) {
    return (
      <Screen>
        <Header title="Classes" onBack={() => router.back()} />
        <EmptyState
          icon="school"
          title="Sign in to join classes"
          description="Your instructor shares a code or link that adds you to a class."
          actionLabel="Sign in or create account"
          onAction={() => router.push('/(auth)/sign-in')}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title="Classes" onBack={() => router.back()} />

      {/* Join with a code */}
      <Card>
        <Text style={styles.sectionTitle}>Join with a code</Text>
        <TextField
          label="Invite code"
          value={code}
          onChangeText={(value) => {
            setCode(value.toUpperCase());
            setCodeError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="ABCD2345"
          maxLength={16}
          error={codeError}
        />
        <Button
          label={joining ? 'Joining...' : 'Join'}
          icon="link"
          fullWidth
          loading={joining}
          disabled={joining}
          onPress={() => void joinGame()}
        />
      </Card>

      {/* Joined classes */}
      <View style={styles.sectionGap}>
        <Text style={styles.sectionTitle}>Your classes</Text>
        {gamesLoading ? (
          <Card style={styles.skeletonCard}>
            <Skeleton height={18} width="60%" />
            <Skeleton height={13} width="40%" />
            <Skeleton height={44} />
          </Card>
        ) : gamesError ? (
          <Card>
            <Text style={styles.errorText}>{gamesError}</Text>
            <Button label="Retry" icon="refresh" size="sm" variant="secondary" onPress={() => void loadGames()} />
          </Card>
        ) : games.length === 0 ? (
          <EmptyState
            icon="school"
            title="No classes yet"
            description="Ask your instructor for an invite code."
          />
        ) : (
          games.map((game) => (
            <Card key={game.gameId}>
              <View style={styles.gameHeader}>
                <View style={styles.gameHeaderText}>
                  <Text style={styles.gameName}>{game.name}</Text>
                  <Text style={styles.gameOwner}>
                    Instructor: {game.ownerName ?? 'Unknown'}
                  </Text>
                </View>
                {game.status !== 'active' ? (
                  <Badge label={CLASS_STATUS_LABELS[game.status] ?? game.status} tone="neutral" />
                ) : null}
              </View>
              {game.description ? (
                <Text style={styles.gameDesc} numberOfLines={2}>{game.description}</Text>
              ) : null}
              <View style={styles.gameMeta}>
                <Text style={styles.metaText}>
                  {game.courseCount !== null
                    ? `${game.courseCount} course${game.courseCount === 1 ? '' : 's'} · joined ${friendlyDate(game.joinedAt)}`
                    : `Joined ${friendlyDate(game.joinedAt)}`}
                </Text>
              </View>
              <Button
                label="Open"
                fullWidth
                onPress={() =>
                  router.push({
                    pathname: '/game/[gameId]',
                    params: { gameId: game.gameId },
                  })
                }
              />
            </Card>
          ))
        )}
      </View>

      {/* Discover public classes */}
      <View style={styles.sectionGap}>
        <Text style={styles.sectionTitle}>Find open classes</Text>
        <TextField
          label="Search"
          value={discoverSearch}
          onChangeText={setDiscoverSearch}
          placeholder="Class name"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />

        {discoverLoading ? (
          <Card style={styles.skeletonCard}>
            <Skeleton height={18} width="55%" />
            <Skeleton height={13} width="45%" />
            <Skeleton height={44} />
          </Card>
        ) : null}

        {discoverError ? (
          <Card>
            <Text style={styles.errorText}>{discoverError}</Text>
            <Button
              label="Retry"
              icon="refresh"
              size="sm"
              variant="secondary"
              onPress={() => setDiscoverTick((t) => t + 1)}
            />
          </Card>
        ) : null}

        {!discoverLoading && !discoverError && discoverGames.length === 0 ? (
          <EmptyState
            icon="compass"
            title={debouncedDiscoverSearch ? 'No matches' : 'No open classes yet'}
            description={debouncedDiscoverSearch ? 'Try a different search.' : 'Classes opened to everyone will appear here.'}
          />
        ) : null}

        {!discoverLoading && !discoverError
          ? discoverGames.map((game) => (
              <Pressable
                key={game.id}
                onPress={() => openDiscoverGame(game)}
                accessibilityRole="button"
                accessibilityLabel={
                  game.joined || game.is_owner
                    ? `Open ${game.name}`
                    : `Preview ${game.name}`
                }
              >
                <Card>
                  <View style={styles.gameHeader}>
                    <View style={styles.gameHeaderText}>
                      <Text style={styles.gameName}>{game.name}</Text>
                      <Text style={styles.gameOwner}>
                        by {game.owner_name ?? 'Unknown'}
                      </Text>
                    </View>
                  </View>
                  {game.description ? (
                    <Text style={styles.gameDesc} numberOfLines={2}>
                      {game.description}
                    </Text>
                  ) : null}
                  <View style={styles.gameMeta}>
                    <Text style={styles.metaText}>
                      {game.course_count} course{game.course_count === 1 ? '' : 's'} · {game.member_count}
                      {game.max_players !== null ? `/${game.max_players}` : ''} learner
                      {game.member_count === 1 ? '' : 's'}
                    </Text>
                    {game.joined ? <Badge label="Joined" tone="success" icon="checkmark" /> : null}
                    {game.is_owner ? <Badge label="Yours" tone="primary" icon="star" /> : null}
                  </View>
                  {discoverJoinError?.gameId === game.id ? (
                    <Text style={styles.errorText}>{discoverJoinError.message}</Text>
                  ) : null}
                  {!game.joined && !game.is_owner ? (
                    <Button
                      label={joiningDiscoverId === game.id ? 'Joining...' : 'Join'}
                      loading={joiningDiscoverId === game.id}
                      fullWidth
                      disabled={joiningDiscoverId === game.id}
                      onPress={() => void joinDiscoverGame(game)}
                    />
                  ) : null}
                </Card>
              </Pressable>
            ))
          : null}

        {!discoverLoading && !discoverError && !discoverExhausted && discoverGames.length > 0 ? (
          <Button
            label={discoverLoadingMore ? 'Loading...' : 'Load more'}
            icon="chevron-down"
            variant="secondary"
            fullWidth
            loading={discoverLoadingMore}
            disabled={discoverLoadingMore}
            onPress={() => void loadMoreDiscover()}
          />
        ) : null}

        {discoverLoadMoreError ? (
          <Card>
            <Text style={styles.errorText}>{discoverLoadMoreError}</Text>
            <Button
              label="Retry"
              icon="refresh"
              size="sm"
              variant="secondary"
              onPress={() => void loadMoreDiscover()}
            />
          </Card>
        ) : null}
      </View>

      <ConfirmDialog
        visible={welcomeGame !== null}
        title="You're in"
        message={
          welcomeGame
            ? `You joined "${welcomeGame.name}"${welcomeGame.ownerName ? ` with ${welcomeGame.ownerName}` : ''}. Courses and assignments from this class are now in your Courses tab.`
            : ''
        }
        confirmLabel="Done"
        onConfirm={() => setWelcomeGame(null)}
        onCancel={() => setWelcomeGame(null)}
      />
    </Screen>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    sectionTitle: {
      fontFamily: FONT.bold,
      fontSize: 18,
      lineHeight: 24,
      color: C.text,
    },
    sectionGap: {
      gap: SPACING.md,
      marginTop: SPACING.sm,
    },
    skeletonCard: {
      gap: SPACING.md,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
      marginBottom: SPACING.md,
    },
    gameHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.md,
    },
    gameHeaderText: {
      flex: 1,
      gap: 2,
    },
    gameName: {
      fontFamily: FONT.bold,
      fontSize: 16,
      lineHeight: 22,
      color: C.text,
    },
    gameOwner: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.textMuted,
    },
    gameDesc: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
      color: C.textMuted,
      marginTop: SPACING.md,
    },
    gameMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
    metaText: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.textFaint,
    },
  });
