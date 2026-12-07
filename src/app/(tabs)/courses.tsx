import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
    FlatList,
    Pressable,
    StyleSheet,
    Text,
    View,
    type ListRenderItemInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
    Badge,
    Button,
    EmptyState,
    IconTile,
    ProgressBar,
    Screen,
    SegmentedControl,
    Skeleton,
    makeText,
} from '@/components/ui/core';
import { TextField } from '@/components/ui/inputs';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { FONT, RADIUS, SPACING, categoryTint, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import {
    CATALOG,
    courseCompletionPercent,
    getCourse,
    isCourseStarted,
} from '@/features/learning/courseRegistry';
import {
    loadJoinedCoursesWithStatus,
    type JoinedCourse,
} from '@/features/learning/joinedCourses';
import { useAppState } from '@/state/AppStateProvider';
import type { CatalogEntry } from '@/types';

/**
 * Courses: "My learning" (started or joined) and "Explore" (grouped by
 * subject). Search appears only when there are enough courses to need it.
 * Filters appear only when there is something to filter.
 */

const DIFFICULTY_LABELS: Record<string, string> = {
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    advanced: 'Advanced',
};

const CATEGORY_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
    Technology: 'code-slash',
    Business: 'briefcase',
    Accounting: 'calculator',
    Languages: 'language',
    General: 'library',
};

type LibraryTab = 'learning' | 'explore';

/** Flat list rows for the virtualized library. */
type LibraryRow =
    | { key: string; kind: 'group-label'; label: string }
    | { key: string; kind: 'catalog-row'; entry: CatalogEntry }
    | { key: string; kind: 'joined-row'; course: JoinedCourse }
    | { key: string; kind: 'started-row'; entry: CatalogEntry }
    | { key: string; kind: 'skeleton' }
    | { key: string; kind: 'empty'; variant: 'no-learning' | 'no-results' };

export default function CoursesScreen() {
    const { state } = useAppState();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const C = useThemeColors();
    const text = useMemo(() => makeText(C), [C]);
    const styles = useMemo(() => makeStyles(C), [C]);
    const { user } = useAuth();

    const [tab, setTab] = useState<LibraryTab | null>(null);
    const [search, setSearch] = useState('');
    const [difficultyFilter, setDifficultyFilter] = useState<string | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);

    const [joinedCourses, setJoinedCourses] = useState<JoinedCourse[]>([]);
    const [joinedLoading, setJoinedLoading] = useState(true);
    const [joinedFailed, setJoinedFailed] = useState(false);

    // Joined class courses, reloaded on every focus (cheap, RLS-guarded).
    useFocusEffect(
        useCallback(() => {
            let alive = true;
            if (!user) {
                setJoinedCourses([]);
                setJoinedLoading(false);
                setJoinedFailed(false);
                return;
            }
            setJoinedLoading(true);
            setJoinedFailed(false);
            loadJoinedCoursesWithStatus().then((result) => {
                if (!alive) return;
                setJoinedLoading(false);
                if (result.failed) {
                    setJoinedFailed(true);
                    return;
                }
                setJoinedCourses(result.courses);
            });
            return () => {
                alive = false;
            };
        }, [user]),
    );

    /** Explore availability: signed-in learners with class courses start in My learning. */
    const autoTab: LibraryTab = useMemo(() => {
        if (!state) return 'explore';
        if (user && joinedLoading) return 'learning';
        const hasLearning =
            joinedCourses.length > 0 ||
            Object.values(state.courses).some((c) => isCourseStarted(c));
        return hasLearning ? 'learning' : 'explore';
    }, [state, user, joinedLoading, joinedCourses]);
    const activeTab = tab ?? autoTab;

    const availableCatalog = useMemo(() => CATALOG.filter((e) => e.available), []);

    const difficulties = useMemo(
        () => Array.from(new Set(availableCatalog.map((e) => e.difficulty))),
        [availableCatalog],
    );

    // Search + filters are only offered when the list is long enough to need
    // them (more than 8 courses) - with fewer, they would only add clutter.
    const showSearch = availableCatalog.length > 8;

    const query = search.trim().toLowerCase();
    const searching = query !== '';

    const matchedCatalog = useMemo(() => {
        return availableCatalog.filter((entry) => {
            if (difficultyFilter && entry.difficulty !== difficultyFilter) return false;
            if (!query) return true;
            return (
                entry.title.toLowerCase().includes(query) ||
                entry.description.toLowerCase().includes(query)
            );
        });
    }, [availableCatalog, difficultyFilter, query]);

    // Explore groups by category first, then language, then "Other".
    const groups = useMemo(() => {
        const byGroup = new Map<string, CatalogEntry[]>();
        for (const entry of matchedCatalog) {
            const key =
                entry.category?.trim() ||
                entry.language?.trim() ||
                'Other';
            const list = byGroup.get(key) ?? [];
            list.push(entry);
            byGroup.set(key, list);
        }
        const keys = Array.from(byGroup.keys()).sort((a, b) => a.localeCompare(b));
        return keys.map((key) => ({ id: key, label: key, courses: byGroup.get(key) ?? [] }));
    }, [matchedCatalog]);

    // My learning: joined class courses + started catalog courses.
    const startedCourses = useMemo(() => {
        if (!state) return [] as { entry: CatalogEntry; percent: number }[];
        const joinedIds = new Set(joinedCourses.map((j) => j.courseId));
        const result: { entry: CatalogEntry; percent: number }[] = [];
        for (const entry of availableCatalog) {
            const progress = state.courses[entry.id];
            if (!progress || !isCourseStarted(progress) || joinedIds.has(entry.id)) continue;
            result.push({
                entry,
                percent: courseCompletionPercent(getCourse(entry.id)!, progress),
            });
        }
        return result.sort((a, b) => {
            const aAt = state.courses[a.entry.id]?.lastActivityAt ?? '';
            const bAt = state.courses[b.entry.id]?.lastActivityAt ?? '';
            return bAt.localeCompare(aAt);
        });
    }, [state, availableCatalog, joinedCourses]);

    const joinedMatches = useMemo(() => {
        if (!searching) return joinedCourses;
        return joinedCourses.filter(
            (course) =>
                course.title.toLowerCase().includes(query) ||
                course.gameName.toLowerCase().includes(query),
        );
    }, [joinedCourses, searching, query]);

    const rows = useMemo((): LibraryRow[] => {
        const list: LibraryRow[] = [];
        if (activeTab === 'learning') {
            if (user && joinedLoading) {
                list.push({ key: 'sk-1', kind: 'skeleton' });
                return list;
            }
            if (user && joinedMatches.length > 0) {
                for (const course of joinedMatches) {
                    list.push({
                        key: `joined-${course.gameId}-${course.courseId}`,
                        kind: 'joined-row',
                        course,
                    });
                }
            }
            if (user && joinedFailed && !searching) {
                // Keep quiet: a small retry row instead of a wall of text.
                list.push({ key: 'joined-failed', kind: 'group-label', label: 'Some class courses could not load' });
            }
            for (const started of startedCourses) {
                list.push({ key: `started-${started.entry.id}`, kind: 'started-row', entry: started.entry });
            }
            if (
                list.filter((r) => r.kind !== 'group-label' && r.kind !== 'skeleton').length === 0
            ) {
                list.push({ key: 'empty-learning', kind: 'empty', variant: 'no-learning' });
            }
            return list;
        }

        // Explore
        for (const group of groups) {
            list.push({ key: `g-${group.id}`, kind: 'group-label', label: group.label });
            for (const entry of group.courses) {
                list.push({ key: `cat-${entry.id}`, kind: 'catalog-row', entry });
            }
        }
        if (list.length === 0) {
            list.push({ key: 'empty-results', kind: 'empty', variant: 'no-results' });
        }
        return list;
    }, [activeTab, groups, joinedMatches, joinedLoading, joinedFailed, user, startedCourses, searching]);

    const openCourse = useCallback(
        (courseId: string) => {
            router.push({ pathname: '/course/[courseId]', params: { courseId } });
        },
        [router],
    );

    const renderItem = useCallback(
        ({ item }: ListRenderItemInfo<LibraryRow>) => {
            switch (item.kind) {
                case 'group-label':
                    return (
                        <Text style={[text.heading, styles.groupLabel]} accessibilityRole="header">
                            {item.label}
                        </Text>
                    );
                case 'catalog-row': {
                    const progress = state?.courses[item.entry.id];
                    const course = getCourse(item.entry.id);
                    const percent =
                        progress && course ? courseCompletionPercent(course, progress) : 0;
                    const started = progress ? isCourseStarted(progress) : false;
                    return (
                        <Pressable
                            onPress={() => openCourse(item.entry.id)}
                            style={({ pressed }) => [styles.courseCard, pressed && styles.rowPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`Open course ${item.entry.title}`}
                        >
                            <IconTile
                                icon={CATEGORY_ICONS[item.entry.category ?? ''] ?? 'book'}
                                accent={item.entry.accent}
                            />
                            <View style={styles.courseText}>
                                <Text style={text.bodyBold} numberOfLines={1}>
                                    {item.entry.title}
                                </Text>
                                <Text style={text.caption} numberOfLines={2}>
                                    {item.entry.description}
                                </Text>
                                {started ? (
                                    <ProgressBar value={percent} max={100} height={6} style={styles.rowBar} />
                                ) : null}
                            </View>
                            <Badge
                                label={started ? `${percent}%` : 'Start'}
                                tone={started ? 'primary' : 'neutral'}
                            />
                        </Pressable>
                    );
                }
                case 'started-row': {
                    const course = getCourse(item.entry.id);
                    const percent = state?.courses[item.entry.id] && course
                        ? courseCompletionPercent(course, state.courses[item.entry.id])
                        : 0;
                    return (
                        <Pressable
                            onPress={() => openCourse(item.entry.id)}
                            style={({ pressed }) => [styles.courseCard, pressed && styles.rowPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`Open course ${item.entry.title}`}
                        >
                            <IconTile
                                icon={CATEGORY_ICONS[item.entry.category ?? ''] ?? 'book'}
                                accent={item.entry.accent}
                            />
                            <View style={styles.courseText}>
                                <Text style={text.bodyBold} numberOfLines={1}>
                                    {item.entry.title}
                                </Text>
                                <ProgressBar value={percent} max={100} height={6} style={styles.rowBar} />
                            </View>
                            <Text style={styles.percentLabel}>{percent}%</Text>
                        </Pressable>
                    );
                }
                case 'joined-row':
                    return (
                        <Pressable
                            onPress={() => openCourse(item.course.courseId)}
                            style={({ pressed }) => [styles.courseCard, pressed && styles.rowPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`Open course ${item.course.title}`}
                        >
                            <IconTile icon="school" accent="blue" />
                            <View style={styles.courseText}>
                                <Text style={text.bodyBold} numberOfLines={1}>
                                    {item.course.title}
                                </Text>
                                <Text style={text.caption} numberOfLines={1}>
                                    From {item.course.gameName}
                                </Text>
                            </View>
                            <Badge label="Class" tone="primary" />
                        </Pressable>
                    );
                case 'skeleton':
                    return (
                        <View style={[styles.courseCard, styles.skeletonCard]}>
                            <Skeleton height={36} width={36} round />
                            <View style={styles.courseText}>
                                <Skeleton height={14} width="60%" />
                                <Skeleton height={12} width="85%" />
                            </View>
                        </View>
                    );
                case 'empty':
                    if (item.variant === 'no-learning') {
                        return (
                            <EmptyState
                                icon="map"
                                title="Nothing started yet"
                                description="Explore the library and pick your first course."
                                actionLabel="Explore courses"
                                onAction={() => setTab('explore')}
                            />
                        );
                    }
                    return (
                        <EmptyState
                            icon="search"
                            title="No matches"
                            description="Try a different search."
                            actionLabel="Clear search"
                            onAction={() => {
                                setSearch('');
                                setDifficultyFilter(null);
                            }}
                        />
                    );
                default:
                    return null;
            }
        },
        [openCourse, state, text, styles],
    );

    return (
        <View style={[styles.root, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <Text style={text.title} accessibilityRole="header">
                    Courses
                </Text>
                <Pressable
                    onPress={() => router.push('/classes')}
                    accessibilityRole="button"
                    accessibilityLabel="Classes"
                    style={({ pressed }) => [styles.classesButton, pressed && styles.rowPressed]}
                >
                    <Ionicons name="school" size={18} color={C.primary} />
                    <Text style={[styles.classesLabel, { color: C.primary }]}>Classes</Text>
                </Pressable>
            </View>

            <SegmentedControl
                options={[
                    { value: 'learning', label: 'My learning' },
                    { value: 'explore', label: 'Explore' },
                ]}
                value={activeTab}
                onChange={(value) => setTab(value as LibraryTab)}
                style={styles.segmented}
            />

            {showSearch ? (
                <TextField
                    label=""
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search courses"
                    autoCapitalize="none"
                    returnKeyType="search"
                />
            ) : null}

            {searching && difficulties.length > 1 ? (
                <Pressable
                    onPress={() => setFiltersOpen(true)}
                    style={({ pressed }) => [styles.filterChip, pressed && styles.rowPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Filters"
                >
                    <Ionicons name="options" size={14} color={C.primary} />
                    <Text style={[styles.filterChipText, { color: C.primary }]}>
                        {difficultyFilter ? `Level: ${DIFFICULTY_LABELS[difficultyFilter] ?? difficultyFilter}` : 'Filter by level'}
                    </Text>
                </Pressable>
            ) : null}

            <FlatList
                data={rows}
                keyExtractor={(item) => item.key}
                renderItem={renderItem}
                contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 140 }]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={7}
            />

            <BottomSheet
                visible={filtersOpen}
                title="Filter by level"
                onClose={() => setFiltersOpen(false)}
            >
                {difficulties.map((d) => (
                    <Button
                        key={d}
                        label={DIFFICULTY_LABELS[d] ?? d}
                        variant={difficultyFilter === d ? 'primary' : 'secondary'}
                        onPress={() => {
                            setDifficultyFilter(difficultyFilter === d ? null : d);
                            setFiltersOpen(false);
                        }}
                    />
                ))}
            </BottomSheet>
        </View>
    );
}

const makeStyles = (C: Palette) =>
    StyleSheet.create({
        root: {
            flex: 1,
            backgroundColor: C.bg,
            paddingHorizontal: SPACING.lg,
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: SPACING.sm,
            marginBottom: SPACING.lg,
        },
        classesButton: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: C.primarySoft,
            borderRadius: RADIUS.md,
            paddingHorizontal: SPACING.md,
            minHeight: 44,
        },
        classesLabel: {
            fontFamily: FONT.semibold,
            fontSize: 14,
        },
        segmented: {
            marginBottom: SPACING.lg,
        },
        listContent: {
            gap: SPACING.md,
        },
        groupLabel: {
            marginTop: SPACING.sm,
        },
        courseCard: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: SPACING.md,
            backgroundColor: C.surface,
            borderRadius: RADIUS.lg,
            borderWidth: 0.5,
            borderColor: C.border,
            padding: SPACING.lg,
        },
        rowPressed: {
            backgroundColor: C.surfaceAlt,
        },
        courseText: {
            flex: 1,
            gap: 4,
        },
        rowBar: {
            alignSelf: 'stretch',
            marginTop: 4,
        },
        percentLabel: {
            fontFamily: FONT.semibold,
            fontSize: 13,
            color: C.textMuted,
        },
        skeletonCard: {
            gap: SPACING.md,
        },
        filterChip: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            alignSelf: 'flex-start',
            backgroundColor: C.primarySoft,
            borderRadius: RADIUS.pill,
            paddingHorizontal: SPACING.md,
            minHeight: 36,
        },
        filterChipText: {
            fontFamily: FONT.semibold,
            fontSize: 13,
        },
    });
