import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/** Widths at or above this show a centered dialog instead of a bottom sheet. */
export const WIDE_BREAKPOINT = 768;
/** Desktop dialog width (Phones keep the ~90% bottom sheet). */
const DEFAULT_DIALOG_WIDTH = 480;

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /**
   * Esc / Android hardware back behavior. Steps back one modal-internal level
   * (e.g. preview -> list); defaults to onClose when the modal has one view.
   */
  onStepBack?: () => void;
  /** Screen-reader name of the dialog (also used for the backdrop button). */
  accessibilityLabel: string;
  /** DOM id of the sheet container used by the web focus trap. */
  nativeId: string;
  /** Centered-dialog width on wide screens (default 480). */
  dialogWidth?: number;
  children: React.ReactNode;
}

/**
 * Shared modal shell for the Games/Courses tab flows: on phones a ~90% bottom
 * sheet with a grab handle rising above the bottom nav; on wide screens a
 * centered dialog. Owns the backdrop, slide animation (respecting
 * prefers-reduced-motion), Esc / Android-back / backdrop closing, web focus
 * trap, background scroll lock and focus restore. Content (header, body,
 * sticky action bars) stays with the caller.
 */
export function BottomSheet({
  visible,
  onClose,
  onStepBack,
  accessibilityLabel,
  nativeId,
  dialogWidth = DEFAULT_DIALOG_WIDTH,
  children,
}: BottomSheetProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  // Bottom safe-area keeps the sheet's lowest content off the home indicator
  // on devices with one (0 on web / devices without insets).
  const insets = useSafeAreaInsets();

  const stepBack = onStepBack ?? onClose;

  // Android hardware back steps back one level instead of leaving the screen.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      stepBack();
      return true;
    });
    return () => sub.remove();
  }, [visible, stepBack]);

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
      const container = document.getElementById(nativeId);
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
  }, [visible, stepBack, nativeId]);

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

  if (!render) return null;

  return (
    <Modal
      visible={render}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={stepBack}
      accessibilityViewIsModal
    >
      {/* KeyboardAvoidingView lifts the whole sheet above the keyboard on iOS.
          Android RN Modals already resize (SOFT_INPUT_ADJUST_RESIZE) and web
          has no keyboard offset, so behavior stays undefined there. */}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable
            style={styles.fill}
            accessibilityLabel={accessibilityLabel}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          nativeID={nativeId}
          accessibilityViewIsModal
          accessibilityLabel={accessibilityLabel}
          style={[
            styles.sheet,
            wide ? makeStylesDialog(C, dialogWidth).sheetDialog : [styles.sheetBottom, { paddingBottom: insets.bottom }],
            sheetStyle,
          ]}
        >
          {!wide ? <View style={[styles.grabber, { backgroundColor: C.outline }]} /> : null}
          {/* Mount-on-demand: the heavy child subtree only renders while the
              sheet is open; the shell animates the exit on its own. */}
          {visible ? children : null}
        </Animated.View>
      </KeyboardAvoidingView>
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
      backgroundColor: C.background,
      borderColor: C.outline,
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
    grabber: {
      alignSelf: 'center',
      width: 44,
      height: 5,
      borderRadius: 3,
      opacity: 0.5,
      marginBottom: SPACING.sm,
    },
  });

/** Dialog variant is parameterized by width, so it builds its own styles. */
function makeStylesDialog(C: Palette, dialogWidth: number) {
  return StyleSheet.create({
    sheetDialog: {
      margin: 'auto',
      width: dialogWidth,
      maxWidth: '92%',
      maxHeight: '85%',
      borderRadius: RADIUS.xl,
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.lg,
      paddingBottom: SPACING.lg,
      backgroundColor: C.background,
    },
  });
}
