import { Text, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, SPACING, neoShadow } from "@/constants/theme";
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
  gamemaster: { label: 'Game Master', icon: 'game-controller' },
  progress: { label: 'Progress', icon: 'stats-chart' },
  companions: { label: 'Companions', icon: 'heart' },
};

/** Chunky neo-brutalist bottom navigation for the five main tabs. */
export function NeoTabBar({ state, navigateToTab, insets }: TabBarProps) {
  const C = useThemeColors();
  return (
    <View
      style={[
        styles.wrap,
        { backgroundColor: C.surface, borderTopColor: C.outline, paddingBottom: Math.max(insets.bottom, 10) },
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
              focused && [
                styles.itemActive,
                { backgroundColor: C.primary, borderColor: C.outline, ...neoShadow(3, C.shadow) },
              ],
              pressed && { transform: [{ translateY: 1 }] },
            ]}
          >
            <Ionicons
              name={meta.icon}
              size={21}
              color={focused ? C.onFill : C.textMuted}
            />
            <Text style={[styles.label, { color: focused ? C.onFill : C.textMuted }]} numberOfLines={1}>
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
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 2.5,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 2,
    borderColor: 'transparent',
    minHeight: 52,
  },
  itemActive: {},
  label: {
    fontFamily: FONT.bold,
    fontSize: 11,
  },
});
