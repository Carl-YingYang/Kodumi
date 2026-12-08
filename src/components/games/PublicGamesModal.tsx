import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { CourseSearchBar } from '@/components/courses/CourseSearchBar';
import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { GamesListSkeleton } from '@/components/games/GamesListSkeleton';
import { PublicGameRow } from '@/components/games/PublicGameRow';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';
import { JOIN_ERROR_MESSAGES, type JoinErrorCode } from '@/features/games/joinErrors';

/** Row of the discover_public_games RPC result (migration 00005). */
export interface DiscoverGame {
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

/** A joined game resolved for the "Your games" section (real data only). */
interface JoinedGameRow {
  id: string;
  name: string;
  description: string;
  ownerName: string | null;
  status: string;
}

const SHEET_NATIVE_ID = 'public-games-sheet';
const DISCOVER_PAGE_SIZE = 20;

export interface PublicGamesModalProps {
  visible: boolean;
  onClose: () => void;
  /** Switches to the Create flow (empty-state button). */
  onCreateGame: () => void;
}

/**
 * Public Games sheet: your joined games (including private ones, so a code
 * join stays reachable) on top, then the discoverable public games with
 * search and pagination. Joining reuses the existing join_public_game RPC;
 * row routing matches the previous screen exactly.
 */
export function PublicGamesModal({ visible, onClose, onCreateGame }: PublicGamesModalProps) {
  const router = useRouter();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user } = useAuth();

  // Ephemeral search, reset whenever the modal closes.
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Your games (joined, incl. private).
  const [yourGames, setYourGames] = useState<JoinedGameRow[]>([]);
  const [yourLoading, setYourLoading] = useState(false);
  const [yourError, setYourError] = useState<string | null>(null);

  // Discover public games.
  const [discoverGames, setDiscoverGames] = useState<DiscoverGame[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverLoadingMore, setDiscoverLoadingMore] = useState(false);
  const [discoverExhausted, setDiscoverExhausted] = useState(false);
  const [discoverTick, setDiscoverTick] = useState(0);

  // Per-row join state.
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<{ gameId: string; message: string } | null>(null);
  const [welcomeGame, setWelcomeGame] = useState<{ name: string; ownerName: string | null } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim().toLowerCase()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset ephemeral state when closed.
  useEffect(() => {
    if (!visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearch('');
      setDebouncedSearch('');
      setJoinError(null);
      setWelcomeGame(null);
    }
  }, [visible]);

  const loadYourGames = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setYourGames([]);
      return;
    }
    setYourLoading(true);
    setYourError(null);
    try {
      const { data, error } = await supabase
        .from('game_members')
        .select('game_id, game:games(id, name, description, status)')
        .eq('player_id', user.id)
        .eq('status', 'active')
        .order('joined_at', { ascending: false });
      if (error) throw error;

      const rows = (data ?? []) as unknown as {
        game_id: string;
        game: { id: string; name: string; description: string; status: string } | null;
      }[];

      // Owner display name resolves through the member-safe RPC.
      const detailed = await Promise.all(
        rows.slice(0, 20).map(async (row): Promise<JoinedGameRow> => {
          const game = row.game;
          if (!game) {
            return { id: row.game_id, name: 'Game', description: '', ownerName: null, status: 'active' };
          }
          const { data: overview } = await supabase.rpc('get_game_overview', { p_game_id: game.id });
          return {
            id: game.id,
            name: game.name,
            description: game.description,
            ownerName: (overview as { owner_name?: string } | null)?.owner_name ?? null,
            status: game.status,
          };
        }),
      );
      setYourGames(detailed);
    } catch {
      setYourError('Could not load your Games.');
    } finally {
      setYourLoading(false);
    }
  }, [user]);

  const loadDiscover = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      // Guests never fetch discovery - the sheet shows the signed-out state.
      setDiscoverGames([]);
      setDiscoverError(null);
      setDiscoverExhausted(true);
      return;
    }
    setDiscoverLoading(true);
    setDiscoverError(null);
    try {
      const { data, error } = await supabase.rpc('discover_public_games', {
        p_search: debouncedSearch.length > 0 ? debouncedSearch : null,
        p_limit: DISCOVER_PAGE_SIZE,
        p_offset: 0,
      });
      const result = (data ?? {}) as DiscoverRpcResult;
      if (error) throw error;
      if (result.error) {
        throw new Error(
          JOIN_ERROR_MESSAGES[result.error as JoinErrorCode] ?? JOIN_ERROR_MESSAGES.unknown,
        );
      }
      const page = result.games ?? [];
      setDiscoverGames(page);
      setDiscoverExhausted(page.length < DISCOVER_PAGE_SIZE);
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : 'Could not load public Games.');
    } finally {
      setDiscoverLoading(false);
    }
  }, [user, debouncedSearch]);

  // (Re)load both sections when the sheet opens, search changes or a join
  // needs a refresh.
  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- same async-load pattern as the Courses/Auth providers: async load with a sync UI reset
    void loadYourGames();
    void loadDiscover();
  }, [visible, loadYourGames, loadDiscover, discoverTick]);

  async function loadMoreDiscover() {
    const supabase = getSupabaseClient();
    if (!supabase || !user) return;
    if (discoverLoading || discoverLoadingMore || discoverExhausted) return;
    setDiscoverLoadingMore(true);
    try {
      const { data, error } = await supabase.rpc('discover_public_games', {
        p_search: debouncedSearch.length > 0 ? debouncedSearch : null,
        p_limit: DISCOVER_PAGE_SIZE,
        p_offset: discoverGames.length,
      });
      const result = (data ?? {}) as DiscoverRpcResult;
      if (error || result.error) throw new Error(JOIN_ERROR_MESSAGES.unknown);
      const page = result.games ?? [];
      setDiscoverGames((prev) => [...prev, ...page]);
      setDiscoverExhausted(page.length < DISCOVER_PAGE_SIZE);
    } catch {
      setJoinError({ gameId: '__more__', message: 'Could not load more public Games. Try again.' });
    } finally {
      setDiscoverLoadingMore(false);
    }
  }

  /** Same routing as the previous screen: members/owners open the game. */
  function openGameById(gameId: string, isMember: boolean) {
    onClose();
    router.push({
      pathname: isMember ? '/game/[gameId]' : '/discover/[gameId]',
      params: { gameId },
    });
  }

  /** Existing join_public_game flow (error mapping and refresh unchanged). */
  async function joinDiscoverGame(game: DiscoverGame) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setJoinError({ gameId: game.id, message: 'Cloud is not configured on this device.' });
      return;
    }
    if (!user) {
      setJoinError({ gameId: game.id, message: JOIN_ERROR_MESSAGES.not_authenticated });
      return;
    }
    setJoiningId(game.id);
    setJoinError(null);
    try {
      const { data, error } = await supabase.rpc('join_public_game', { p_game_id: game.id });
      const result = (data ?? {}) as JoinPublicRpcResult;
      if (error || result.error) {
        setJoinError({
          gameId: game.id,
          message:
            JOIN_ERROR_MESSAGES[(result.error ?? 'unknown') as JoinErrorCode] ??
            JOIN_ERROR_MESSAGES.unknown,
        });
        return;
      }
      setWelcomeGame({
        name: result.game?.name ?? game.name,
        ownerName: result.game?.owner_name ?? game.owner_name,
      });
      setDiscoverTick((t) => t + 1); // refresh joined flags + your games
    } catch {
      setJoinError({ gameId: game.id, message: 'Could not reach Kodumi cloud. Check your connection.' });
    } finally {
      setJoiningId(null);
    }
  }

  // Client-side filter for your games (discover filters server-side).
  const filteredYourGames = useMemo(() => {
    if (!debouncedSearch) return yourGames;
    return yourGames.filter(
      (game) =>
        game.name.toLowerCase().includes(debouncedSearch) ||
        (game.ownerName ?? '').toLowerCase().includes(debouncedSearch),
    );
  }, [yourGames, debouncedSearch]);

  const yourSectionVisible = Boolean(user) && (yourLoading || yourError || filteredYourGames.length > 0);
  const listEmpty =
    !yourLoading &&
    !discoverLoading &&
    !yourError &&
    !discoverError &&
    filteredYourGames.length === 0 &&
    discoverGames.length === 0;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Public Games"
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          <Ionicons name="compass" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Public Games
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>Browse and join open games</Text>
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

      {!user ? (
        // Signed-out state (guests never fetch discovery)
        <View style={styles.stateBox}>
          <AnimatedSprite companion="nimbus" state="idle" size="md" float />
          <Text style={[styles.stateTitle, { color: C.navy }]}>Sign in to browse games</Text>
          <Text style={[styles.stateBody, { color: C.textMuted }]}>
            Public games and your joined games show up here.
          </Text>
          <NeoButton
            label="Sign in"
            icon="log-in"
            onPress={() => {
              onClose();
              router.push('/(auth)/sign-in');
            }}
          />
        </View>
      ) : (
        <ScrollView
          style={styles.listFill}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <CourseSearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search game or host"
            accessibilityLabel="Search public games"
          />

          {yourLoading && discoverLoading ? <GamesListSkeleton rows={4} /> : null}

          {/* Your games (joined, incl. private) */}
          {yourSectionVisible ? (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: C.textMuted }]}>Your games</Text>
              {yourError ? (
                <View style={styles.errorBox}>
                  <Text style={[styles.errorText, { color: C.danger }]} aria-live="polite">
                    {yourError}
                  </Text>
                  <NeoButton
                    label="Try again"
                    icon="refresh"
                    size="sm"
                    variant="secondary"
                    onPress={() => void loadYourGames()}
                  />
                </View>
              ) : yourLoading ? (
                <GamesListSkeleton rows={2} />
              ) : (
                filteredYourGames.map((game) => (
                  <PublicGameRow
                    key={game.id}
                    name={game.name}
                    description={game.description || null}
                    hostName={game.ownerName}
                    joined
                    onPress={() => openGameById(game.id, true)}
                  />
                ))
              )}
            </View>
          ) : null}

          {/* Discover public games */}
          <View style={styles.section}>
            {!discoverLoading && !discoverError && discoverGames.length > 0 ? (
              <Text style={[styles.sectionLabel, { color: C.textMuted }]}>Public games</Text>
            ) : null}

            {discoverError ? (
              <View style={styles.errorBox}>
                <Text style={[styles.errorText, { color: C.danger }]} aria-live="polite">
                  {discoverError}
                </Text>
                <NeoButton
                  label="Try again"
                  icon="refresh"
                  size="sm"
                  variant="secondary"
                  onPress={() => setDiscoverTick((t) => t + 1)}
                />
              </View>
            ) : discoverLoading ? (
              <GamesListSkeleton rows={3} />
            ) : (
              discoverGames.map((game) => (
                <PublicGameRow
                  key={game.id}
                  name={game.name}
                  description={game.description || null}
                  hostName={game.owner_name}
                  playersLabel={
                    game.max_players !== null
                      ? `${game.member_count}/${game.max_players} players`
                      : `${game.member_count} player${game.member_count === 1 ? '' : 's'}`
                  }
                  coursesLabel={`${game.course_count} course${game.course_count === 1 ? '' : 's'}`}
                  joined={game.joined}
                  isOwner={game.is_owner}
                  join={
                    !game.joined && !game.is_owner
                      ? {
                          joining: joiningId === game.id,
                          error: joinError?.gameId === game.id ? joinError.message : null,
                          onJoin: () => void joinDiscoverGame(game),
                        }
                      : null
                  }
                  onPress={() => openGameById(game.id, game.joined || game.is_owner)}
                />
              ))
            )}

            {joinError?.gameId === '__more__' ? (
              <Text style={[styles.errorText, { color: C.danger }]} aria-live="polite">
                {joinError.message}
              </Text>
            ) : null}

            {!discoverLoading && !discoverError && !discoverExhausted && discoverGames.length > 0 ? (
              <NeoButton
                label={discoverLoadingMore ? 'Loading more...' : 'Load more'}
                icon="chevron-down"
                variant="secondary"
                fullWidth
                disabled={discoverLoadingMore}
                onPress={() => void loadMoreDiscover()}
              />
            ) : null}
          </View>

          {/* Empty states */}
          {listEmpty && debouncedSearch ? (
            <View style={styles.stateBox}>
              <Ionicons name="search" size={26} color={C.textFaint} />
              <Text style={[styles.stateTitle, { color: C.navy }]}>No games match</Text>
              <Text style={[styles.stateBody, { color: C.textMuted }]}>
                Nothing matches {'\u201C'}{debouncedSearch}{'\u201D'}.
              </Text>
              <Pressable
                onPress={() => setSearch('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                style={({ pressed }) => [
                  styles.clearButton,
                  { backgroundColor: C.secondaryBlue, borderColor: C.outline },
                  pressed && styles.clearPressed,
                ]}
              >
                <Ionicons name="refresh" size={15} color={C.navy} />
                <Text style={[styles.clearText, { color: C.navy }]}>Clear search</Text>
              </Pressable>
            </View>
          ) : null}

          {listEmpty && !debouncedSearch ? (
            <View style={styles.stateBox}>
              <AnimatedSprite companion="mochi" state="idle" size="md" float />
              <Text style={[styles.stateTitle, { color: C.navy }]}>No public games yet</Text>
              <Text style={[styles.stateBody, { color: C.textMuted }]}>
                When Game Masters open games to everyone, they show up here.
              </Text>
              <NeoButton label="Create a Game" icon="add" onPress={onCreateGame} />
            </View>
          ) : null}
        </ScrollView>
      )}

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
        onConfirm={() => setWelcomeGame(null)}
        onCancel={() => setWelcomeGame(null)}
      />
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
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
    listFill: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      gap: SPACING.md,
      paddingBottom: SPACING.xl,
    },
    section: {
      gap: SPACING.sm,
    },
    sectionLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginLeft: 2,
    },
    errorBox: {
      gap: SPACING.md,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
    },
    stateBox: {
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
      paddingHorizontal: SPACING.lg,
    },
    stateTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      marginTop: SPACING.xs,
    },
    stateBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
      maxWidth: 280,
    },
    clearButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xs,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.lg,
      minHeight: 44,
      marginTop: SPACING.xs,
      ...neoShadow(2, C.shadow),
    },
    clearPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    clearText: {
      fontFamily: FONT.extrabold,
      fontSize: 13,
    },
  });
