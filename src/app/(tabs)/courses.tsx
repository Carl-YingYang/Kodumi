import { useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { Chip, NeoCard, ProgressBar, SectionTitle } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoFieldLabel, NeoInput } from '@/components/ui/NeoInput';
import { FONT, RADIUS, SPACING, accentBg, neoShadow, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { CATALOG, courseCompletionPercent, getCourse } from '@/features/learning/courseRegistry';
import { loadJoinedCourses, type JoinedCourse } from '@/features/learning/joinedCourses';
import { useAppState } from '@/state/AppStateProvider';

const DIFFICULTY_LABELS: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

/** Course library: discover, search and enter courses. */
export default function CoursesScreen() {
  const { state } = useAppState();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);
  // Signed-in only: courses assigned to Games the Player joined (guests never see them).
  const { user } = useAuth();

  const [search, setSearch] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string | null>(null);
  const [difficultyFilter, setDifficultyFilter] = useState<string | null>(null);
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'planned'>('all');
  const [joinedCourses, setJoinedCourses] = useState<JoinedCourse[]>([]);

  // Reload on every focus (cheap, RLS-guarded) so freshly joined games show up.
  // user is referenced so the effect re-runs after sign-in/sign-out.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!user) {
        setJoinedCourses([]);
        return;
      }
      loadJoinedCourses().then((rows) => {
        if (alive) setJoinedCourses(rows);
      });
      return () => {
        alive = false;
      };
    }, [user]),
  );

  const languages = useMemo(
    () => Array.from(new Set(CATALOG.map((entry) => entry.language))).sort(),
    [],
  );
  const difficulties = useMemo(
    () => Array.from(new Set(CATALOG.map((entry) => entry.difficulty))).sort(),
    [],
  );

  const filtersActive =
    search.trim() !== '' || languageFilter !== null || difficultyFilter !== null || availabilityFilter !== 'all';

  const match = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (entryId: string): boolean => {
      const entry = CATALOG.find((c) => c.id === entryId);
      if (!entry) return false;
      if (languageFilter && entry.language !== languageFilter) return false;
      if (difficultyFilter && entry.difficulty !== difficultyFilter) return false;
      if (availabilityFilter === 'available' && !entry.available) return false;
      if (availabilityFilter === 'planned' && entry.available) return false;
      if (!query) return true;
      return (
        entry.title.toLowerCase().includes(query) ||
        entry.description.toLowerCase().includes(query) ||
        entry.language.toLowerCase().includes(query)
      );
    };
  }, [search, languageFilter, difficultyFilter, availabilityFilter]);

  const filteredAvailable = CATALOG.filter((c) => c.available && match(c.id));
  const filteredUpcoming = CATALOG.filter((c) => !c.available && match(c.id));
  const resultCount = filteredAvailable.length + filteredUpcoming.length;

  // "From your Games" follows the search box only (language/difficulty filters
  // stay catalog-only); matching is case-insensitive on title and game name.
  const joinedMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!user) return [];
    if (!query) return joinedCourses;
    return joinedCourses.filter(
      (course) =>
        course.title.toLowerCase().includes(query) ||
        course.gameName.toLowerCase().includes(query),
    );
  }, [joinedCourses, search, user]);

  function clearFilters() {
    setSearch('');
    setLanguageFilter(null);
    setDifficultyFilter(null);
    setAvailabilityFilter('all');
  }

  if (!state) return null;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.lg, paddingBottom: 140 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Course library"
        subtitle="Pick a course. Each one tracks its own progress."
      />

      {/* Search and filters */}
      <NeoCard>
        <NeoFieldLabel text="Search courses" />
        <NeoInput
          value={search}
          onChangeText={setSearch}
          placeholder="Course name, language or topic"
          autoCapitalize="none"
        />
        <NeoFieldLabel text="Language" />
        <View style={styles.filterRow}>
          {languages.map((language) => (
            <NeoButton
              key={language}
              label={language.charAt(0).toUpperCase() + language.slice(1)}
              size="sm"
              variant={languageFilter === language ? 'primary' : 'secondary'}
              onPress={() => setLanguageFilter(languageFilter === language ? null : language)}
            />
          ))}
        </View>
        <NeoFieldLabel text="Difficulty" />
        <View style={styles.filterRow}>
          {difficulties.map((difficulty) => (
            <NeoButton
              key={difficulty}
              label={DIFFICULTY_LABELS[difficulty] ?? difficulty}
              size="sm"
              variant={difficultyFilter === difficulty ? 'primary' : 'secondary'}
              onPress={() => setDifficultyFilter(difficultyFilter === difficulty ? null : difficulty)}
            />
          ))}
        </View>
        <NeoFieldLabel text="Availability" />
        <View style={styles.filterRow}>
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'available', label: 'Available' },
              { key: 'planned', label: 'Coming soon' },
            ] as const
          ).map((option) => (
            <NeoButton
              key={option.key}
              label={option.label}
              size="sm"
              variant={availabilityFilter === option.key ? 'primary' : 'secondary'}
              onPress={() => setAvailabilityFilter(option.key)}
            />
          ))}
        </View>
        <View style={styles.resultRow}>
          <Chip
            label={`${resultCount} course${resultCount === 1 ? '' : 's'}${filtersActive ? ' found' : ' in the library'}`}
            icon="funnel"
            bg={C.surface}
          />
          {filtersActive ? (
            <NeoButton label="Clear filters" icon="close" size="sm" variant="secondary" onPress={clearFilters} />
          ) : null}
        </View>
      </NeoCard>

      {/* No-match state */}
      {filtersActive && resultCount === 0 && joinedMatches.length === 0 ? (
        <NeoCard bg={C.lockedBg}>
          <View style={styles.noMatchBox}>
            <Ionicons name="search" size={24} color={C.textMuted} />
            <Text style={styles.noMatchTitle}>No courses match</Text>
            <Text style={styles.noMatchText}>
              Nothing matches your search and filters. Try different words or clear
              the filters to see the full library.
            </Text>
            <NeoButton label="Clear filters" icon="close" variant="secondary" onPress={clearFilters} style={{ marginTop: SPACING.md }} />
          </View>
        </NeoCard>
      ) : null}

      {/* From your Games - assigned to games the Player joined (signed-in only) */}
      {joinedMatches.length > 0 ? (
        <>
          <SectionTitle
            title="From your Games"
            subtitle="Courses your Game Master assigned to you."
          />
          {joinedMatches.map((course) => (
            <NeoCard
              key={`${course.gameId}-${course.courseId}`}
              bg={course.type === 'custom' ? C.lavender : C.mint}
              style={styles.courseCard}
            >
              <View style={styles.courseTop}>
                <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.outline }]}>
                  <Ionicons
                    name={course.type === 'custom' ? 'sparkles' : 'library'}
                    size={26}
                    color={C.navy}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.courseTitle}>{course.title}</Text>
                    <View style={[styles.badge, { backgroundColor: C.surface, borderColor: C.outline }]}>
                      <Ionicons
                        name={course.type === 'custom' ? 'happy' : 'game-controller'}
                        size={12}
                        color={C.textMuted}
                      />
                      <Text style={styles.badgeText}>
                        {course.type === 'custom' ? 'Custom course' : 'Course'} · {course.gameName}
                      </Text>
                    </View>
                  </View>
                  {course.description ? (
                    <Text style={styles.courseDesc} numberOfLines={2}>
                      {course.description}
                    </Text>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Chip
                      label={DIFFICULTY_LABELS[course.difficulty] ?? course.difficulty}
                      icon="barbell"
                      bg={C.surface}
                    />
                    <Chip
                      label={`${course.lessonCount} lesson${course.lessonCount === 1 ? '' : 's'}`}
                      icon="list"
                      bg={C.surface}
                    />
                  </View>
                </View>
              </View>
              <NeoButton
                label="View course"
                icon="arrow-forward"
                fullWidth
                size="lg"
                onPress={() =>
                  router.push({ pathname: '/course/[courseId]', params: { courseId: course.courseId } })
                }
              />
            </NeoCard>
          ))}
        </>
      ) : null}

      {/* Available courses */}
      {filteredAvailable.map((entry) => {
        const course = getCourse(entry.id);
        const progress = state.courses[entry.id];
        const percent = course && progress ? courseCompletionPercent(course, progress) : 0;
        const lessonCount = progress?.completedLessonIds.length ?? 0;
        return (
          <NeoCard key={entry.id} bg={accents[entry.accent] ?? C.secondaryBlue} style={styles.courseCard}>
            <View style={styles.courseTop}>
              <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <Ionicons name={entry.icon as keyof typeof Ionicons.glyphMap} size={26} color={C.navy} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={styles.courseTitle}>{entry.title}</Text>
                  <View style={[styles.badge, { backgroundColor: C.mint, borderColor: C.outline }]}>
                    <Ionicons name="checkmark" size={12} color={C.success} />
                    <Text style={styles.badgeText}>Available</Text>
                  </View>
                </View>
                <Text style={styles.courseDesc}>{entry.description}</Text>
                <View style={styles.metaRow}>
                  <Chip label={DIFFICULTY_LABELS[entry.difficulty] ?? entry.difficulty} icon="barbell" bg={C.surface} />
                  <Chip label={entry.language} icon="code-slash" bg={C.surface} />
                </View>
              </View>
            </View>

            {progress ? (
              <View style={[styles.progressBox, { backgroundColor: C.surface, borderColor: C.outline }]}>
                <View style={styles.progressRow}>
                  <Text style={styles.progressText}>Your progress</Text>
                  <Text style={styles.progressValue}>{percent}%</Text>
                </View>
                <ProgressBar value={percent} max={100} />
                <Text style={styles.progressSub}>{lessonCount} lessons completed</Text>
              </View>
            ) : null}

            <NeoButton
              label={progress ? 'Continue course' : 'View course'}
              icon={progress ? 'play' : 'arrow-forward'}
              fullWidth
              size="lg"
              onPress={() => router.push({ pathname: '/course/[courseId]', params: { courseId: entry.id } })}
            />
          </NeoCard>
        );
      })}

      {/* Coming soon */}
      {filteredUpcoming.length > 0 ? (
        <>
          <SectionTitle
            title="Coming soon"
            subtitle="New courses are on the way."
            style={{ marginTop: SPACING.md }}
          />
          <View style={styles.upcomingList}>
            {filteredUpcoming.map((entry) => (
              <View key={entry.id} style={[styles.upcomingCard, neoShadow(3, C.shadow), { backgroundColor: C.surface, borderColor: C.outline }]}>
                <View style={styles.upcomingTop}>
                  <View
                    style={[
                      styles.iconBox,
                      styles.iconBoxSmall,
                      { backgroundColor: accents[entry.accent] ?? C.lockedBg, borderColor: C.outline },
                    ]}
                  >
                    <Ionicons name={entry.icon as keyof typeof Ionicons.glyphMap} size={20} color={C.textFaint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.courseTitle, styles.upcomingTitle]}>{entry.title}</Text>
                      <View style={[styles.badge, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                        <Ionicons name="time" size={12} color={C.textMuted} />
                        <Text style={[styles.badgeText, { color: C.textMuted }]}>
                          {entry.statusNote ?? 'Coming soon'}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.courseDesc, styles.upcomingDesc]}>{entry.description}</Text>
                  </View>
                </View>
                <View style={[styles.lockedBar, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                  <Ionicons name="lock-closed" size={14} color={C.textMuted} />
                  <Text style={styles.lockedText}>Not available yet</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.footnote}>
        Kodumi keeps every course&apos;s progress separate - finishing Python will never mix with
        future courses.
      </Text>
    </ScrollView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    filterRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      flexWrap: 'wrap',
      marginTop: SPACING.sm,
      marginBottom: SPACING.sm,
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginTop: SPACING.sm,
      flexWrap: 'wrap',
    },
    noMatchBox: {
      alignItems: 'center',
      paddingVertical: SPACING.md,
    },
    noMatchTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
      marginTop: SPACING.sm,
    },
    noMatchText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.textMuted,
      textAlign: 'center',
      marginTop: SPACING.sm,
      paddingHorizontal: SPACING.md,
    },
    courseCard: {
      gap: SPACING.lg,
    },
    courseTop: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    iconBox: {
      width: 56,
      height: 56,
      borderRadius: 18,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconBoxSmall: {
      width: 44,
      height: 44,
      borderRadius: 14,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    courseTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 19,
      color: C.navy,
    },
    upcomingTitle: {
      color: C.textMuted,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: {
      fontFamily: FONT.bold,
      fontSize: 11,
      color: C.navy,
    },
    courseDesc: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
      opacity: 0.8,
      marginTop: 6,
    },
    upcomingDesc: {
      color: C.textFaint,
      opacity: 1,
    },
    metaRow: {
      flexDirection: 'row',
      gap: SPACING.sm,
      marginTop: SPACING.md,
      flexWrap: 'wrap',
    },
    progressBox: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 8,
    },
    progressRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    progressText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.navy,
    },
    progressValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      color: C.primary,
    },
    progressSub: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      textAlign: 'right',
    },
    upcomingList: {
      gap: SPACING.md,
    },
    upcomingCard: {
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      gap: SPACING.md,
      opacity: 0.9,
    },
    upcomingTop: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    lockedBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      paddingVertical: SPACING.sm,
    },
    lockedText: {
      fontFamily: FONT.bold,
      fontSize: 12,
      color: C.textMuted,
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
