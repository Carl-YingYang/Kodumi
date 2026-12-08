import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoInput } from '@/components/ui/NeoInput';
import { GamesListSkeleton } from '@/components/games/GamesListSkeleton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { getSupabaseClient } from '@/service/supabaseClient';

/** Row of the cloud courses table (is_available = true), same as teacher-web. */
interface CloudCourse {
  id: string;
  title: string;
}

const SHEET_NATIVE_ID = 'create-game-sheet';

/** create_game raises Postgres exceptions; map the known messages. */
const CREATE_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sign in with a Game Master account first.',
  forbidden_role: 'Only Game Master accounts can create games.',
  invalid_name: 'Pick a name between 1 and 80 characters.',
  invalid_course: 'One of the selected topics is not available anymore.',
  invalid_visibility: 'Visibility must be private or public.',
  invalid_capacity: 'Player capacity is out of range.',
  code_generation_failed: 'Could not generate a join code. Try again.',
};

function mapCreateError(message: string | null | undefined): string {
  const raw = (message ?? '').trim();
  if (CREATE_ERROR_MESSAGES[raw]) return CREATE_ERROR_MESSAGES[raw];
  // Supabase prefixes raised exceptions (e.g. '{"message":"forbidden_role"}').
  for (const key of Object.keys(CREATE_ERROR_MESSAGES)) {
    if (raw.includes(key)) return CREATE_ERROR_MESSAGES[key];
  }
  return 'Could not create the game right now. Try again.';
}

export interface CreateGameModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Game Master tool: creates a game whose players compete on the chosen
 * topics (existing courses). Questions come from the courses' existing
 * lesson/exercise data - no AI and no new endpoints. Reuses the existing
 * create_game RPC (join code generated server-side) and get_game_join_code.
 */
export function CreateGameModal({ visible, onClose }: CreateGameModalProps) {
  const router = useRouter();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile } = useAuth();

  // Form state
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<'private' | 'public'>('private');

  // Course picker data (cloud courses table, available only)
  const [courses, setCourses] = useState<CloudCourse[] | null>(null);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  // Creation
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const loadCourses = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setCourses([]);
      return;
    }
    setCoursesLoading(true);
    setCoursesError(null);
    try {
      const { data, error } = await supabase
        .from('courses')
        .select('id, title')
        .eq('is_available', true)
        .order('title');
      if (error) throw error;
      setCourses((data as CloudCourse[]) ?? []);
    } catch {
      setCoursesError('Could not load topics. Check your connection.');
    } finally {
      setCoursesLoading(false);
    }
  }, [user]);

  // Fresh form + data on every open; closed state keeps the success view
  // alive for the exit beat (BottomSheet unmounts it).
  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot reset per open
    setName('');
    setSelected([]);
    setVisibility('private');
    setCreateError(null);
    setCreated(null);
    setCopied(false);
    void loadCourses();
  }, [visible, loadCourses]);

  const nameValid = name.trim().length >= 1 && name.trim().length <= 80;
  const canCreate = nameValid && selected.length > 0 && !creating && coursesLoading === false;

  async function createGame() {
    const supabase = getSupabaseClient();
    if (!supabase || !user) {
      setCreateError('Sign in with a Game Master account first.');
      return;
    }
    if (!canCreate) return;
    setCreating(true);
    setCreateError(null);
    try {
      const { data, error } = await supabase.rpc('create_game', {
        p_name: name.trim(),
        p_description: '',
        // Games start active: a draft game rejects its own join code, and
        // public listing requires status='active'.
        p_status: 'active',
        p_course_ids: selected,
        p_max_players: null,
        p_visibility: visibility,
      });
      if (error) {
        setCreateError(mapCreateError(error.message));
        return;
      }
      const gameId = typeof data === 'string' ? data : (data as { id?: string } | null)?.id ?? null;
      if (!gameId) {
        setCreateError(mapCreateError(null));
        return;
      }
      const { data: code } = await supabase.rpc('get_game_join_code', { p_game_id: gameId });
      setCreated({ id: gameId, code: typeof code === 'string' ? code : '' });
    } catch {
      setCreateError('Could not reach Kodumi cloud. Check your connection.');
    } finally {
      setCreating(false);
    }
  }

  async function copyCode() {
    if (!created?.code) return;
    try {
      await Clipboard.setStringAsync(created.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable - the code stays visible for manual sharing.
    }
  }

  function openGame() {
    if (!created) return;
    const id = created.id;
    onClose();
    router.push({ pathname: '/game/[gameId]', params: { gameId: id } });
  }

  function toggleCourse(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const isGameMaster = profile?.role === 'teacher';

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Create a Game"
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.lavender, borderColor: C.outline }]}>
          <Ionicons name="construct" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Create a Game
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>Game Master tool</Text>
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

      {created ? (
        // Success view: share the code
        <ScrollView
          style={styles.listFill}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.successBox}>
            <Ionicons name="checkmark-circle" size={30} color={C.success} />
            <Text style={[styles.successTitle, { color: C.navy }]}>Game created</Text>
            <Text style={[styles.successBody, { color: C.textMuted }]}>
              Share this join code with your players.
            </Text>
            <View style={[styles.codeBox, { backgroundColor: C.background, borderColor: C.outline }]}>
              <Text style={[styles.codeText, { color: C.navy }]} accessibilityRole="text">
                {created.code || '---------'}
              </Text>
            </View>
            <NeoButton
              label={copied ? 'Copied!' : 'Copy code'}
              icon={copied ? 'checkmark' : 'copy'}
              variant={copied ? 'mint' : 'secondary'}
              onPress={() => void copyCode()}
              disabled={!created.code}
              fullWidth
            />
            <NeoButton label="Go to game" icon="arrow-forward" onPress={openGame} fullWidth />
            <NeoButton
              label="Done"
              variant="secondary"
              onPress={onClose}
              fullWidth
            />
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.listFill}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Section 1: name */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: C.navy }]}>Game name</Text>
            <NeoInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Friday Python Battle"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={80}
              accessibilityLabel="Game name"
            />
          </View>

          {/* Section 2: topics (existing courses) */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: C.navy }]}>Topics</Text>
            <Text style={[styles.sectionHint, { color: C.textMuted }]}>
              Players compete on the lessons of the topics you pick.
            </Text>
            {coursesLoading ? (
              <GamesListSkeleton rows={2} />
            ) : coursesError ? (
              <View style={styles.inlineError}>
                <Text style={[styles.errorText, { color: C.danger }]} aria-live="polite">
                  {coursesError}
                </Text>
                <NeoButton
                  label="Try again"
                  icon="refresh"
                  size="sm"
                  variant="secondary"
                  onPress={() => void loadCourses()}
                />
              </View>
            ) : (courses?.length ?? 0) === 0 ? (
              <Text style={[styles.sectionHint, { color: C.textMuted }]}>
                No topics are available right now.
              </Text>
            ) : (
              <View style={styles.chipWrap}>
                {courses!.map((course) => {
                  const active = selected.includes(course.id);
                  return (
                    <Pressable
                      key={course.id}
                      onPress={() => toggleCourse(course.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${course.title}${active ? ', selected' : ''}`}
                      accessibilityState={{ selected: active }}
                      style={({ pressed }) => [
                        styles.topicChip,
                        {
                          backgroundColor: active ? C.primary : C.surface,
                          borderColor: C.outline,
                        },
                        pressed && styles.chipPressed,
                      ]}
                    >
                      {active ? <Ionicons name="checkmark" size={13} color={C.onFill} /> : null}
                      <Text style={[styles.topicChipText, { color: active ? C.onFill : C.navy }]} numberOfLines={1}>
                        {course.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {/* Section 3: visibility */}
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: C.navy }]}>Visibility</Text>
            <View style={styles.segmentRow}>
              {(
                [
                  { key: 'private', label: 'Private', hint: 'Join code only', icon: 'lock-closed' },
                  { key: 'public', label: 'Public', hint: 'Listed publicly', icon: 'globe' },
                ] as const
              ).map((option) => (
                <Pressable
                  key={option.key}
                  onPress={() => setVisibility(option.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${option.label}: ${option.hint}`}
                  accessibilityState={{ selected: visibility === option.key }}
                  style={({ pressed }) => [
                    styles.segment,
                    {
                      backgroundColor: visibility === option.key ? C.primary : C.surface,
                      borderColor: C.outline,
                    },
                    pressed && styles.chipPressed,
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={15}
                    color={visibility === option.key ? C.onFill : C.textMuted}
                  />
                  <Text
                    style={[styles.segmentLabel, { color: visibility === option.key ? C.onFill : C.navy }]}
                  >
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.segmentHint,
                      { color: visibility === option.key ? C.onFill : C.textMuted },
                    ]}
                    numberOfLines={1}
                  >
                    {option.hint}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Inline creation error */}
          {createError ? (
            <Text style={[styles.errorText, { color: C.danger }]} aria-live="polite">
              {createError}
            </Text>
          ) : null}

          {/* Create action */}
          <NeoButton
            label={creating ? 'Creating...' : 'Create game'}
            icon="game-controller"
            fullWidth
            disabled={!canCreate}
            onPress={() => void createGame()}
          />
          {!nameValid && name.length > 0 ? (
            <Text style={[styles.sectionHint, { color: C.textMuted }]}>
              Pick a name between 1 and 80 characters.
            </Text>
          ) : null}
          {!isGameMaster ? (
            <Text style={[styles.sectionHint, { color: C.textMuted }]}>
              Creating needs a Game Master account.
            </Text>
          ) : null}
        </ScrollView>
      )}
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
      gap: SPACING.lg,
      paddingBottom: SPACING.xl,
    },
    section: {
      gap: SPACING.sm,
    },
    sectionLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    sectionHint: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
    },
    chipWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
    },
    topicChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 12,
      minHeight: 40,
    },
    chipPressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    topicChipText: {
      fontFamily: FONT.bold,
      fontSize: 13,
    },
    segmentRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
    },
    segment: {
      flex: 1,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 2,
      minHeight: 76,
      justifyContent: 'center',
    },
    segmentLabel: {
      fontFamily: FONT.extrabold,
      fontSize: 13.5,
    },
    segmentHint: {
      fontFamily: FONT.semibold,
      fontSize: 11,
    },
    inlineError: {
      gap: SPACING.md,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
    },
    successBox: {
      alignItems: 'center',
      gap: SPACING.md,
      paddingVertical: SPACING.lg,
    },
    successTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
    },
    successBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
      maxWidth: 280,
    },
    codeBox: {
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.lg,
      minWidth: 200,
      alignItems: 'center',
      ...neoShadow(4, C.shadow),
      marginTop: SPACING.sm,
    },
    codeText: {
      fontFamily: FONT.monoBold,
      fontSize: 30,
      letterSpacing: 5,
    },
  });
