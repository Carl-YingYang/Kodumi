/**
 * StatusBarScrim: an absolutely-positioned strip at the top of a full-screen
 * stack screen, exactly as tall as the translucent Android status bar (and
 * the iOS notch inset), painted with the screen background.
 *
 * Screens whose content scrolls under the status bar otherwise show text
 * gliding beneath the clock / battery icons. Place the scrim as a SIBLING
 * ABOVE the scrolling content inside the screen root (it must come after the
 * ScrollView in JSX so it stacks on top), keep the content's existing top
 * padding. Works in light and dark because the color always comes from the
 * active theme palette.
 *
 * Zero-interaction by design: not pressable, pointer-events none, no
 * accessibility role (purely decorative chrome).
 */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemeColors } from '@/state/ThemeProvider';

export function StatusBarScrim({ style, insetTop }: { style?: StyleProp<ViewStyle>; insetTop?: number }) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  // `insetTop` lets screens that already hold the insets value avoid the
  // extra hook call; the hook stays the default path.
  const height = insetTop ?? insets.top;
  if (height <= 0) return null;
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessible={false}
      style={[styles.scrim, { height, backgroundColor: C.background }, style]}
    />
  );
}

const styles = StyleSheet.create({
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
