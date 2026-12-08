import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

// Status badge - icon + label, never color alone
export type CourseStatusTone =
  | 'current'
  | 'in-progress'
  | 'not-started'
  | 'completed'
  | 'planned';

export interface CourseStatus {
  tone: CourseStatusTone;
  label: string;
}

function statusMeta(
  C: Palette,
  tone: CourseStatusTone,
): { bg: string; icon: keyof typeof Ionicons.glyphMap; color: string } {
  switch (tone) {
    case 'current':
      return { bg: C.yellow, icon: 'star', color: C.gold };
    case 'in-progress':
      return { bg: C.secondaryBlue, icon: 'play', color: C.primary };
    case 'completed':
      return { bg: C.mint, icon: 'checkmark-circle', color: C.success };
    case 'not-started':
      return { bg: C.lockedBg, icon: 'ellipse-outline', color: C.textMuted };
    case 'planned':
      return { bg: C.lockedBg, icon: 'time', color: C.textMuted };
  }
}

/** Small pill describing a course's real state (Current / In Progress / ...). */
export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = statusMeta(C, status.tone);
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: C.outline }]}>
      <Ionicons name={meta.icon} size={11} color={meta.color} />
      <Text style={[styles.badgeText, { color: C.navy }]}>{status.label}</Text>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      alignSelf: 'flex-start',
    },
    badgeText: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
    },
  });
