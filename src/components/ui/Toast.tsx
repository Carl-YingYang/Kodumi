import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FONT, RADIUS, SPACING, neoShadow } from "@/constants/theme";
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
      {toast ? (
        <Animated.View
          key={toast.key}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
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
  },
  text: {
    fontFamily: FONT.bold,
    fontSize: 13,
    flexShrink: 1,
  },
});
