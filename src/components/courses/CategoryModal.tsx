import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { CourseListRow } from '@/components/courses/CourseListRow';
import { CoursePreview } from '@/components/courses/CoursePreview';
import { CourseSearchBar } from '@/components/courses/CourseSearchBar';
import { FONT, RADIUS, SPACING, accentBg, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { getCourse, isBundledCourseId, loadCourse } from '@/features/learning/courseRegistry';
import type { CategoryGroup } from '@/features/learning/coursesCatalog';
import type { Course } from '@/types';

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export interface CategoryModalProps {
  visible: boolean;
  /** The opened category (null = closed). */
  group: CategoryGroup | null;
  onClose: () => void;
  /** Enroll + activate + navigate to Home; rejecting keeps the modal open. */
  onLoadCourse: (courseId: string) => Promise<void>;
}

/** DOM node id used for the web focus trap. */
const SHEET_NATIVE_ID = 'category-modal-sheet';

/**
 * Category modal with two in-modal views: a uniform course list (search +
 * status rows) and a read-only course preview. Back/Esc/Android-back step one
 * level at a time (preview -> list -> closed). Opening a preview never
 * enrolls or writes anything - only the preview's action bar does. The shell
 * (backdrop, bottom-sheet/dialog layout, animation, focus trap) is the
 * shared BottomSheet.
 */
export function CategoryModal({ visible, group, onClose, onLoadCourse }: CategoryModalProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  // In-modal navigation: null = course list, otherwise the previewed course id.
  const [viewId, setViewId] = useState<string | null>(null);
  // Ephemeral search, reset whenever the modal closes.
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset the ephemeral state when the modal closes (or the category changes).
  // One-shot external-event reset - established codebase pattern.
  useEffect(() => {
    if (!visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearch('');
      setDebouncedSearch('');
      setViewId(null);
    }
  }, [visible]);

  const stepBack = useCallback(() => {
    if (viewId) {
      setViewId(null);
      return;
    }
    onClose();
  }, [viewId, onClose]);

  // Keep the last group around for the exit-animation beat: the parent clears
  // its state immediately on close, but the sheet must still render while it
  // slides down. Render-phase adjustment (same pattern as CourseSwitcher).
  const [lastGroup, setLastGroup] = useState<CategoryGroup | null>(null);
  if (group && group !== lastGroup) {
    setLastGroup(group);
  }
  const shown = group ?? lastGroup;

  const searched = useMemo(() => {
    if (!shown) return [];
    const query = debouncedSearch.toLowerCase();
    if (!query) return shown.courses;
    return shown.courses.filter(
      (view) =>
        view.entry.title.toLowerCase().includes(query) ||
        view.entry.description.toLowerCase().includes(query),
    );
  }, [shown, debouncedSearch]);

  const selectedView = useMemo(
    () => (shown && viewId ? shown.courses.find((v) => v.entry.id === viewId) ?? null : null),
    [shown, viewId],
  );

  // Bundled course content is loaded on demand for the preview (cached after
  // the first open). Load state keeps the preview honest instead of showing
  // a fake "coming soon" for an available course.
  const [previewCourse, setPreviewCourse] = useState<Course | undefined>(undefined);
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewId = selectedView?.entry.id ?? null;
  const previewAvailable = selectedView?.entry.available ?? false;
  useEffect(() => {
    if (!previewId || !previewAvailable || !isBundledCourseId(previewId)) {
      // One-shot reset when the preview closes or switches course.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreviewCourse(undefined);
      setPreviewLoading(false);
      return;
    }
    const cached = getCourse(previewId);
    if (cached) {
      setPreviewCourse(cached);
      setPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setPreviewCourse(undefined);
    setPreviewLoading(true);
    loadCourse(previewId)
      .then((course) => {
        if (!cancelled) setPreviewCourse(course);
      })
      .catch(() => {
        if (!cancelled) setPreviewCourse(undefined);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previewId, previewAvailable]);
  const tint = shown ? accents[shown.meta.accent] ?? C.secondaryBlue : C.secondaryBlue;

  const handleLoadCourse = useCallback(
    async (courseId: string) => {
      await onLoadCourse(courseId);
    },
    [onLoadCourse],
  );

  if (!shown) return null;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onStepBack={stepBack}
      accessibilityLabel={`${shown.meta.label}, ${shown.courses.length} courses`}
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header: category identity + close (always visible) */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: tint, borderColor: C.outline }]}>
          <Ionicons
            name={shown.meta.icon as keyof typeof Ionicons.glyphMap}
            size={20}
            color={C.navy}
          />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            {shown.meta.label}
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>
            {shown.courses.length} course{shown.courses.length === 1 ? '' : 's'}
          </Text>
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

      {selectedView ? (
        // Preview view (same modal, one level deeper)
        <CoursePreview
          view={selectedView}
          course={previewCourse}
          loading={previewLoading}
          tint={accents[selectedView.entry.accent] ?? C.secondaryBlue}
          difficultyLabel={capitalize(selectedView.entry.difficulty)}
          active={selectedView.status.tone === 'current'}
          onBack={() => setViewId(null)}
          onAction={() => handleLoadCourse(selectedView.entry.id)}
        />
      ) : (
        // List view: search + uniform course rows
        <View style={styles.listFill}>
          <CourseSearchBar value={search} onChangeText={setSearch} />
          {searched.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="search" size={26} color={C.textFaint} />
              <Text style={[styles.emptyTitle, { color: C.navy }]}>No courses found</Text>
              <Text style={[styles.emptyBody, { color: C.textMuted }]}>
                Nothing in {shown.meta.label} matches {'\u201C'}{debouncedSearch}{'\u201D'}.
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
          ) : (
            <View style={styles.rows}>
              {searched.map((view) => (
                <CourseListRow
                  key={view.entry.id}
                  icon={view.entry.icon}
                  title={view.entry.title}
                  description={view.entry.description}
                  tint={accents[view.entry.accent] ?? C.secondaryBlue}
                  difficultyLabel={capitalize(view.entry.difficulty)}
                  lessonsLabel={
                    view.entry.available
                      ? `${view.doneLessons ?? 0}/${view.totalLessons ?? 0} lessons`
                      : 'Coming soon'
                  }
                  status={view.status}
                  active={view.status.tone === 'current'}
                  onPress={() => setViewId(view.entry.id)}
                />
              ))}
            </View>
          )}
        </View>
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
      gap: SPACING.md,
    },
    rows: {
      flex: 1,
      gap: SPACING.md,
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
      padding: SPACING.xl,
    },
    emptyTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
    },
    emptyBody: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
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
