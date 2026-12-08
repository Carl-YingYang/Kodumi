import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { CourseListRow } from '@/components/courses/CourseListRow';
import { CoursePreview } from '@/components/courses/CoursePreview';
import { CourseSearchBar } from '@/components/courses/CourseSearchBar';
import { FONT, RADIUS, SPACING, accentBg, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { getCourse } from '@/features/learning/courseRegistry';
import type { CategoryGroup } from '@/features/learning/coursesCatalog';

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

/** Widths at or above this show a centered dialog instead of a bottom sheet. */
const WIDE_BREAKPOINT = 768;
const DIALOG_WIDTH = 480;

/**
 * Category modal with two in-modal views: a uniform course list (search +
 * status rows) and a read-only course preview. Back/Esc/Android-back step one
 * level at a time (preview -> list -> closed). Opening a preview never
 * enrolls or writes anything - only the preview's action bar does.
 */
export function CategoryModal({ visible, group, onClose, onLoadCourse }: CategoryModalProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;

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

  // Android hardware back steps back one level instead of leaving the screen.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      stepBack();
      return true;
    });
    return () => sub.remove();
  }, [visible, stepBack]);

  /** DOM node id used for the web focus trap. */
  const SHEET_NATIVE_ID = 'category-modal-sheet';
  /** Element to restore focus to when the modal closes (web only). */
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  // Escape steps back; Tab is trapped inside the sheet (web only). Background
  // scroll is locked while the modal is open.
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return undefined;
    if (restoreFocusRef.current === null && document.activeElement instanceof HTMLElement) {
      restoreFocusRef.current = document.activeElement;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        stepBack();
        return;
      }
      if (event.key !== 'Tab') return;
      const container = document.getElementById(SHEET_NATIVE_ID);
      if (!container) return;
      const focusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => !el.hasAttribute('disabled'));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !container.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !container.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('keydown', handler);
      document.body.style.overflow = previousOverflow;
      restoreFocusRef.current?.focus?.();
      restoreFocusRef.current = null;
    };
  }, [visible, stepBack, SHEET_NATIVE_ID]);

  // Keeps the Modal mounted for one exit-animation beat before unmounting.
  const [render, setRender] = useState(visible);
  if (visible && !render) setRender(true);

  const backdrop = useSharedValue(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      backdrop.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.quad), reduceMotion: ReduceMotion.System });
      progress.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
      return undefined;
    }
    backdrop.value = withTiming(0, { duration: 150, reduceMotion: ReduceMotion.System });
    progress.value = withTiming(0, { duration: 180, easing: Easing.in(Easing.quad), reduceMotion: ReduceMotion.System });
    const timer = setTimeout(() => setRender(false), 200);
    return () => clearTimeout(timer);
  }, [visible, backdrop, progress]);

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * 480 }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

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

  const selectedCourse = selectedView ? getCourse(selectedView.entry.id) : undefined;
  const tint = shown ? accents[shown.meta.accent] ?? C.secondaryBlue : C.secondaryBlue;

  const loadCourse = useCallback(
    async (courseId: string) => {
      await onLoadCourse(courseId);
    },
    [onLoadCourse],
  );

  if (!render || !shown) return null;

  return (
    <Modal
      visible={render}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={stepBack}
      accessibilityViewIsModal
    >
      <View style={styles.fill}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable
            style={styles.fill}
            accessibilityLabel={`Close ${shown.meta.label} courses`}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          nativeID={SHEET_NATIVE_ID}
          accessibilityRole="dialog"
          accessibilityViewIsModal
          accessibilityLabel={`${shown.meta.label}, ${shown.courses.length} courses`}
          style={[
            styles.sheet,
            wide ? styles.sheetDialog : styles.sheetBottom,
            { backgroundColor: C.background, borderColor: C.outline },
            sheetStyle,
          ]}
        >
          {!wide ? <View style={[styles.grabber, { backgroundColor: C.outline }]} /> : null}

          {/* Header: category identity + close */}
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
              course={selectedCourse}
              tint={accents[selectedView.entry.accent] ?? C.secondaryBlue}
              difficultyLabel={capitalize(selectedView.entry.difficulty)}
              active={selectedView.status.tone === 'current'}
              onBack={() => setViewId(null)}
              onAction={() => loadCourse(selectedView.entry.id)}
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
        </Animated.View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    fill: {
      flex: 1,
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(9, 12, 24, 0.55)',
    },
    sheet: {
      borderTopWidth: 2,
      borderLeftWidth: 2,
      borderRightWidth: 2,
      borderBottomWidth: 2,
      overflow: 'hidden',
    },
    sheetBottom: {
      marginTop: 'auto',
      alignSelf: 'stretch',
      height: '90%',
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      borderBottomWidth: 0,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.sm,
    },
    sheetDialog: {
      margin: 'auto',
      width: DIALOG_WIDTH,
      maxWidth: '92%',
      maxHeight: '85%',
      borderRadius: RADIUS.xl,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.lg,
    },
    grabber: {
      alignSelf: 'center',
      width: 44,
      height: 5,
      borderRadius: 3,
      opacity: 0.5,
      marginBottom: SPACING.sm,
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
