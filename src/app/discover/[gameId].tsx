import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { Chip, LoadingView, NeoCard, SectionTitle } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { StatusBarScrim } from '@/components/ui/StatusBarScrim';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';

/**
 * Public game preview ("discover"): what a Player sees before joining a
 * public Game. Data comes from get_public_game_preview and joining uses
 * join_public_game - both jsonb-returning RPCs from migration 00005. Private,
 * paused and archived games are never previewable (RPC returns not_available).
 */

interface PreviewCourse {
  id: string;
  title: string;
  description: string;
  language: string;
  difficulty: string;
  lesson_count: number;
  type: 'catalog' | 'custom';
}

/** jsonb payload of get_public_game_preview (supabase-js v2 returns it as data). */
interface PublicGamePreview {
  error: 'not_authenticated' | 'not_found' | 'not_available' | null;
  id: string;
  name: string;
  description: string;
  status: string;
  visibility: string;
  owner_name: string | null;
  member_count: number;
  max_players: number | null;
  joined: boolean;
  is_owner: boolean;
  created_at: string;
  courses: PreviewCourse[] | null;
  custom_courses: PreviewCourse[] | null;
}

/** jsonb payload of join_public_game. */
interface JoinPublicResult {
  error:
    | 'not_authenticated'
    | 'not_found'
    | 'is_owner'
    | 'not_public'
    | 'too_many_attempts'
    | 'game_archived'
    | 'game_not_open'
    | 'game_paused'
    | 'game_full'
    | 'already_joined'
    | null;
  game?: {
    id: string;
    name: string;
    description: string;
    status: string;
    owner_name: string | null;
  };
}

const JOIN_PUBLIC_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sign in with a Player account before joining a Game.',
  not_found: 'That game no longer exists.',
  is_owner: 'You own this game.',
  not_public: 'This game is private — ask the Game Master for a join code.',
  too_many_attempts: 'Too many join attempts. Wait a few minutes and try again.',
  game_archived: 'This Game is archived and no longer accepts Players.',
  game_not_open: 'This Game has not opened yet.',
  game_paused: 'This Game is paused right now. Ask your Game Master to activate it.',
  game_full: 'This Game is full - no open player slots left.',
  already_joined: 'You are already a member of this Game.',
  unknown: 'Could not connect right now. Try again later.',
};

function friendlyDate(iso: string | null): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function DiscoverGameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user } = useAuth();
  const { gameId } = useLocalSearchParams<{ gameId: string }>();

  const [preview, setPreview] = useState<PublicGamePreview | null>(null);
  const [notAvailable, setNotAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [welcomeName, setWelcomeName] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoadError('Cloud is not configured on this device.');
      setNotAvailable(false);
      setLoading(false);
      return;
    }
    if (!user) {
      setLoadError('Sign in with a Player account to preview this Game.');
      setNotAvailable(false);
      setLoading(false);
      return;
    }
    if (typeof gameId !== 'string' || gameId.length === 0) {
      setLoadError('This Game link is invalid.');
      setNotAvailable(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotAvailable(false);
    try {
      const { data, error } = await supabase.rpc('get_public_game_preview', { p_game_id: gameId });
      const result = (data ?? {}) as PublicGamePreview;
      if (error) throw error;
      if (result.error === 'not_found' || result.error === 'not_available') {
        // Private, paused or archived games are not publicly previewable.
        setNotAvailable(true);
        return;
      }
      if (result.error) {
        setLoadError(
          result.error === 'not_authenticated'
            ? 'Sign in with a Player account to preview this Game.'
            : 'Could not load this Game right now.',
        );
        return;
      }
      setPreview(result);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load this Game.');
    } finally {
      setLoading(false);
    }
  }, [gameId, user]);

  useEffect(() => {
    // One-time load of the public preview (external system: Supabase).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, reloadTick]);

  async function joinGame() {
    const supabase = getSupabaseClient();
    if (!supabase || !user || !preview) return;
    setJoining(true);
    setJoinError(null);
    try {
      const { data, error } = await supabase.rpc('join_public_game', { p_game_id: preview.id });
      const result = (data ?? {}) as JoinPublicResult;
      if (error || result.error) {
        const key = result.error ?? 'unknown';
        setJoinError(JOIN_PUBLIC_ERROR_MESSAGES[key] ?? JOIN_PUBLIC_ERROR_MESSAGES.unknown);
        return;
      }
      setPreview((prev) =>
        prev ? { ...prev, joined: true, member_count: prev.member_count + 1 } : prev,
      );
      setWelcomeName(result.game?.name ?? preview.name);
    } catch {
      setJoinError('Could not reach Kodumi cloud. Check your connection.');
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <LoadingView label="Loading Game..." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 }]}
      showsVerticalScrollIndicator={false}
    >
      <NeoButton label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

      {notAvailable ? (
        <NeoCard bg={C.lockedBg}>
          <View style={styles.emptyIconRow}>
            <Ionicons name="eye-off" size={26} color={C.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Game not available</Text>
          <Text style={styles.emptyText}>
            This game is not available right now. It may be private, paused or archived.
          </Text>
          <NeoButton
            label="Back"
            icon="chevron-back"
            variant="secondary"
            onPress={() => router.back()}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>
      ) : null}

      {!notAvailable && loadError ? (
        <NeoCard bg={C.coral}>
          <Text style={styles.errorText}>{loadError}</Text>
          <NeoButton
            label="Retry"
            icon="refresh"
            size="sm"
            variant="secondary"
            onPress={() => setReloadTick((t) => t + 1)}
            style={{ marginTop: SPACING.md }}
          />
          <NeoButton
            label="Back"
            icon="chevron-back"
            variant="secondary"
            onPress={() => router.back()}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>
      ) : null}

      {!notAvailable && !loadError && preview ? (
        <>
          {/* Title header */}
          <NeoCard bg={C.mint}>
            <Text style={styles.pageTitle}>{preview.name}</Text>
            <Text style={styles.ownerText}>
              Game Master: {preview.owner_name ?? 'Unknown'}
            </Text>
            {preview.description ? <Text style={styles.descText}>{preview.description}</Text> : null}
            <View style={styles.metaRow}>
              <Chip
                label={
                  preview.max_players !== null
                    ? `${preview.member_count} of ${preview.max_players} players`
                    : `${preview.member_count} players · Unlimited capacity`
                }
                icon="people"
                bg={C.surface}
              />
              <Chip label={`Created ${friendlyDate(preview.created_at)}`} icon="calendar" bg={C.surface} />
            </View>
          </NeoCard>

          {/* Already a member / owner states */}
          {preview.joined ? (
            <NeoCard bg={C.mint}>
              <View style={styles.stateRow}>
                <Ionicons name="checkmark-circle" size={24} color={C.navy} />
                <Text style={styles.stateTitle}>You&apos;re already in this game</Text>
                <Text style={styles.stateText}>
                  Courses and quests are waiting for you inside.
                </Text>
                <NeoButton
                  label="Open game"
                  icon="arrow-forward"
                  fullWidth
                  onPress={() => router.replace('/game/' + preview.id)}
                  style={{ marginTop: SPACING.md }}
                />
              </View>
            </NeoCard>
          ) : null}

          {preview.is_owner ? (
            <NeoCard bg={C.lavender}>
              <View style={styles.stateRow}>
                <Ionicons name="star" size={24} color={C.navy} />
                <Text style={styles.stateTitle}>You own this game</Text>
                <Text style={styles.stateText}>
                  Manage players, courses and quests from the web dashboard.
                </Text>
                <NeoButton
                  label="Open game"
                  icon="arrow-forward"
                  fullWidth
                  onPress={() => router.replace('/game/' + preview.id)}
                  style={{ marginTop: SPACING.md }}
                />
              </View>
            </NeoCard>
          ) : null}

          {/* Join (hidden for members and owners) */}
          {!preview.joined && !preview.is_owner ? (
            joinError ? (
              <NeoCard bg={C.coral}>
                <Text style={styles.errorText}>{joinError}</Text>
                <NeoButton
                  label={joining ? 'Joining...' : 'Try again'}
                  icon="add-circle"
                  fullWidth
                  disabled={joining}
                  onPress={() => void joinGame()}
                  style={{ marginTop: SPACING.md }}
                />
              </NeoCard>
            ) : (
              <NeoCard>
                <NeoButton
                  label={joining ? 'Joining...' : 'Join this game'}
                  icon="add-circle"
                  fullWidth
                  disabled={joining}
                  onPress={() => void joinGame()}
                />
                <Text style={styles.joinNote}>
                  No join code needed - this Game is open to everyone.
                </Text>
              </NeoCard>
            )
          ) : null}

          {/* Courses */}
          <SectionTitle
            title="Courses in this game"
            subtitle="What the Game Master prepared for this world."
          />
          {(preview.courses ?? []).length === 0 && (preview.custom_courses ?? []).length === 0 ? (
            <NeoCard bg={C.lockedBg}>
              <View style={styles.emptyIconRow}>
                <Ionicons name="map" size={24} color={C.textMuted} />
              </View>
              <Text style={styles.emptyText}>No courses attached yet.</Text>
            </NeoCard>
          ) : (
            <>
              {(preview.courses ?? []).map((course) => (
                <NeoCard key={course.id} bg={C.secondaryBlue}>
                  <View style={styles.courseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courseTitle}>{course.title}</Text>
                      <Text style={styles.courseMeta}>
                        {course.language} - {course.difficulty}
                      </Text>
                    </View>
                    <Chip label="Catalog" icon="map" bg={C.surface} />
                  </View>
                </NeoCard>
              ))}
              {(preview.custom_courses ?? []).map((course) => (
                <NeoCard key={course.id} bg={C.lavender}>
                  <View style={styles.courseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.courseTitle}>{course.title}</Text>
                      <Text style={styles.courseMeta}>
                        {course.lesson_count} lesson{course.lesson_count === 1 ? '' : 's'} -{' '}
                        {course.language} - {course.difficulty}
                      </Text>
                    </View>
                    <Chip label="Custom" icon="sparkles" bg={C.surface} />
                  </View>
                </NeoCard>
              ))}
            </>
          )}

          <Text style={styles.footnote}>
            Preview only - join the game to open its courses and quests.
          </Text>
        </>
      ) : null}

      <ConfirmDialog
        visible={welcomeName !== null}
        title="Welcome!"
        message={
          welcomeName
            ? `Welcome to "${welcomeName}"! Courses and quests in this Game are now yours to explore.`
            : ''
        }
        confirmLabel="Open Game"
        cancelLabel="Stay here"
        onConfirm={() => {
          setWelcomeName(null);
          if (preview) {
            router.replace('/game/' + preview.id);
          }
        }}
        onCancel={() => setWelcomeName(null)}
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
    center: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    pageTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
      lineHeight: 28,
      color: C.navy,
    },
    ownerText: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      color: C.textMuted,
      marginTop: 2,
    },
    descText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.md,
    },
    metaRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.md,
    },
    stateRow: {
      alignItems: 'center',
      gap: SPACING.sm,
    },
    stateTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
      textAlign: 'center',
    },
    stateText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.textMuted,
      textAlign: 'center',
    },
    joinNote: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 17,
      color: C.textMuted,
      textAlign: 'center',
      marginTop: SPACING.md,
    },
    courseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    courseTitle: {
      fontFamily: FONT.bold,
      fontSize: 15,
      color: C.navy,
    },
    courseMeta: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      marginTop: 2,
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
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
    },
  });
