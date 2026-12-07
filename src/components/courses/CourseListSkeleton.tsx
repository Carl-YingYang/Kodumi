import { useEffect, useMemo, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseListSkeletonProps {
  /** How many skeleton group blocks to render (default 2). */
  groups?: number;
}

/** One pulsing placeholder block shaped like the real interface. */
function Bone({
  width,
  height,
  radius,
  C,
  style,
}: {
  width?: number | `${number}%`;
  height: number;
  radius: number;
  C: Palette;
  style?: object;
}) {
  const [pulse] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          width: width ?? '100%',
          height,
          borderRadius: radius,
          backgroundColor: C.lockedBg,
          borderWidth: 2,
          borderColor: C.outline,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

/**
 * Skeleton placeholders shaped like the actual library (header line, group
 * header with squircle + count, compact course rows). Shown only while the
 * first remote content load is in flight and nothing can be rendered yet.
 */
export function CourseListSkeleton({ groups = 2 }: CourseListSkeletonProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View accessibilityLabel="Loading courses" style={styles.wrap}>
      {Array.from({ length: groups }).map((_, groupIndex) => (
        <View key={groupIndex} style={styles.group}>
          <View style={[styles.groupHeader, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(3, C.shadow)]}>
            <Bone width={42} height={42} radius={13} C={C} />
            <View style={styles.groupHeaderText}>
              <Bone width={'55%' as `${number}%`} height={16} radius={8} C={C} />
              <Bone width={'35%' as `${number}%`} height={11} radius={6} C={C} />
            </View>
            <Bone width={30} height={22} radius={11} C={C} />
            <Bone width={22} height={22} radius={11} C={C} />
          </View>
          {Array.from({ length: 2 }).map((__, rowIndex) => (
            <View key={rowIndex} style={[styles.row, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(2, C.shadow)]}>
              <Bone width={46} height={46} radius={14} C={C} />
              <View style={styles.rowText}>
                <Bone width={'70%' as `${number}%`} height={15} radius={7} C={C} />
                <Bone width={'85%' as `${number}%`} height={11} radius={6} C={C} />
              </View>
              <Bone width={14} height={14} radius={7} C={C} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Compact skeleton used while a custom course is resolving on the path screen. */
export function LearningPathSkeleton() {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <View accessibilityLabel="Loading your course" style={styles.wrap}>
      <Bone width={'60%' as `${number}%`} height={26} radius={9} C={C} />
      <Bone width={'90%' as `${number}%`} height={13} radius={7} C={C} />
      <View style={[styles.pathBanner, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(4, C.shadow)]}>
        <Bone width={'45%' as `${number}%`} height={18} radius={8} C={C} />
        <Bone width={'100%' as `${number}%`} height={12} radius={6} C={C} />
        <Bone width={'100%' as `${number}%`} height={14} radius={7} C={C} />
      </View>
      {Array.from({ length: 3 }).map((_, i) => (
        <View key={i} style={styles.nodeRow}>
          <Bone width={46} height={46} radius={14} C={C} />
          <View style={styles.nodeText}>
            <Bone width={'65%' as `${number}%`} height={14} radius={7} C={C} />
            <Bone width={'80%' as `${number}%`} height={11} radius={6} C={C} />
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    wrap: {
      gap: SPACING.lg,
    },
    group: {
      gap: SPACING.sm,
    },
    groupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    groupHeaderText: {
      flex: 1,
      gap: 6,
      minWidth: 0,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 68,
    },
    rowText: {
      flex: 1,
      gap: 6,
      minWidth: 0,
    },
    pathBanner: {
      gap: SPACING.md,
      borderWidth: 2.5,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
    },
    nodeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingLeft: SPACING.sm,
    },
    nodeText: {
      flex: 1,
      gap: 6,
      minWidth: 0,
    },
  });
