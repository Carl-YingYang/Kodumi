import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface CourseOfflineNoticeProps {
  /** Re-runs the Game course fetch. */
  onRetry: () => void;
}

/**
 * Subtle, non-blocking notice shown when the remote Game course read fails.
 * Previously loaded (and local catalog) courses stay visible above it.
 */
export function CourseOfflineNotice({ onRetry }: CourseOfflineNoticeProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  return (
    <View style={[styles.banner, { backgroundColor: C.dangerSoft, borderColor: C.border }]}>
      <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.border }]}>
        <Ionicons name="cloud-offline" size={17} color={C.danger} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>Game courses couldn&apos;t refresh</Text>
        <Text style={styles.body}>Showing saved content - retry when you&apos;re back online.</Text>
      </View>
      <NeoButton label="Retry" icon="refresh" variant="secondary" size="sm" onPress={onRetry} />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 1,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
    },
    iconBox: {
      width: 38,
      height: 38,
      borderRadius: 12,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textWrap: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.text,
    },
    body: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 15,
      color: C.text,
      opacity: 0.75,
    },
  });
