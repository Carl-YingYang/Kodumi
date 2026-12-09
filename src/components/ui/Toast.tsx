import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Platform, StyleSheet, Text, Modal } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, RADIUS, SPACING, neoShadow } from "@/constants/theme";
import { Z } from '@/constants/z';
import { useTheme } from '@/state/ThemeProvider';

interface ToastData {
  key: number;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
  bg?: string;
}

interface ToastContextValue {
  show: (message: string, icon?: keyof typeof Ionicons.glyphMap, bg?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastData | null>(null);
  const progress = useSharedValue(0);
  const insets = useSafeAreaInsets();
  const { colors: C, isDark } = useTheme();

  const show = useCallback((message: string, icon?: keyof typeof Ionicons.glyphMap, bg?: string) => {
    setToast({ key: Date.now(), message, icon, bg });
  }, []);

  useEffect(() => {
    if (!toast) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.quad) });
    const timer = setTimeout(() => setToast(null), 2300);
    return () => clearTimeout(timer);
  }, [toast, progress]);

  // Web quirk: react-native-web wraps every Modal in a full-screen fixed
  // animation layer that ignores the Modal's pointerEvents="none" and would
  // swallow every tap for the toast's 2.3s lifetime. While the toast portal
  // is mounted it is the last element of <body>; make its animation layer
  // click-transparent so touches pass through to the page underneath.
  useEffect(() => {
    if (!toast || Platform.OS !== 'web') return;
    const wrapper = document.body.lastElementChild;
    const layer = wrapper?.firstElementChild as HTMLElement | null;
    layer?.style.setProperty('pointer-events', 'none');
  }, [toast]);

  const value = useMemo<ToastContextValue>(() => ({ show }), [show]);

  const animated = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: t,
      transform: [{ translateY: (1 - t) * -14 }],
    };
  });

  // Default background must keep the white text readable in BOTH palettes.
  const defaultBg = isDark ? C.surface : C.navy;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* The toast renders inside its own RN Modal so it sits ABOVE any open
          RN-Modal sheet on every platform: on native, a root-level toast view
          renders UNDER an open Modal (invisible); on web, RNW sheets portal
          to document.body and paint over an in-tree toast. The Modal is only
          mounted while a toast exists so its portal lands after (above) any
          sheet portal. Transparent + pointerEvents "none" keeps it visually
          and interactively inert; the reanimated fade keeps the exact same
          look and 2300ms duration as before. */}
      {toast ? (
        <Modal
          visible
          transparent
          animationType="none"
          statusBarTranslucent
          pointerEvents="none"
          onRequestClose={() => {}}
          accessibilityLiveRegion="polite"
        >
          <Animated.View
            key={toast.key}
            pointerEvents="none"
            style={[
              styles.toast,
              {
                top: insets.top + 10,
                backgroundColor: toast.bg ?? defaultBg,
                borderColor: C.navy,
              },
              animated,
              neoShadow(4, C.shadow),
            ]}
          >
            {toast.icon ? <Ionicons name={toast.icon} size={16} color={C.white} /> : null}
            <Text style={[styles.text, { color: C.white }]} numberOfLines={3}>
              {toast.message}
            </Text>
          </Animated.View>
        </Modal>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 2.5,
    maxWidth: '88%',
    zIndex: Z.TOAST,
  },
  text: {
    fontFamily: FONT.bold,
    fontSize: 13,
    flexShrink: 1,
  },
});
