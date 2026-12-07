import { Text, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Minimal structural type matching the tabBar props expo-router provides.
 * (expo-router v58 ships its own vendored navigation types, so we accept the
 * runtime shape instead of importing an internal module path.)
 */
interface TabBarProps {
  state: { index: number; routes: { key: string; name: string }[] };
  navigateToTab: (routeKey: string) => void;
  insets: { top: number; left: number; right: number; bottom: number };
}

const TAB_META: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  home: { label: 'Home', icon: 'home' },
  courses: { label: 'Courses', icon: 'map' },
  progress: { label: 'Progress', icon: 'stats-chart' },
  companions: { label: 'Companions', icon: 'heart' },
};

/** Clean bottom navigation for the four main tabs. */
export function NeoTabBar({ state, navigateToTab, insets }: TabBarProps) {
  const C = useThemeColors();
  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: C.surface, borderTopColor: C.border, paddingBottom: Math.max(insets.bottom, 10) },
      ]}
    >
      {state.routes.map((route, index) => {
        if (!(route.name in TAB_META)) return null;
        const meta = TAB_META[route.name];
        const focused = state.index === index;
        return (
          <Pressable
            key={route.key}
            onPress={() => navigateToTab(route.key)}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityState={{ selected: focused }}
            style={({ pressed }) => [
              styles.item,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons
              name={meta.icon}
              size={21}
              color={focused ? C.primary : C.textFaint}
            />
            <Text
              style={[styles.label, { color: focused ? C.primary : C.textFaint }]}
              numberOfLines={1}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 8,
    minHeight: 52,
  },
  label: {
    fontFamily: FONT.semibold,
    fontSize: 11,
  },
});
