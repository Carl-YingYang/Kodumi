import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { FONT, MOTION, RADIUS, SPACING } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Bottom sheet for filters and secondary actions. Slides up from the bottom,
 * scrim tap or Done closes it. Content is a plain render prop so callers keep
 * full control of scroll behavior.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
  footer,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: MOTION.base,
      easing: Easing.out(Easing.quad),
    });
  }, [visible, progress]);

  const sheet = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * 300 }],
    opacity: progress.value,
  }));

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: C.surface, paddingBottom: insets.bottom + SPACING.lg },
            sheet,
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: C.border }]} />
          </View>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: C.text }]} accessibilityRole="header">
              {title}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
            >
              <Ionicons name="close" size={22} color={C.textMuted} />
            </Pressable>
          </View>
          <View style={styles.body}>{children}</View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(10, 12, 16, 0.45)',
  },
  sheet: {
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '82%',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: SPACING.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  title: {
    fontFamily: FONT.bold,
    fontSize: 16,
    lineHeight: 22,
  },
  body: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
});
