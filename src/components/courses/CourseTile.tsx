import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

// ---------------------------------------------------------------------------
// Status badge - icon + label, never color alone
// ---------------------------------------------------------------------------
export type CourseStatusTone = 'available' | 'progress' | 'completed' | 'planned' | 'joined';

export interface CourseStatus {
  tone: CourseStatusTone;
  label: string;
}

function statusMeta(C: Palette, status: CourseStatus): { bg: string; icon: keyof typeof Ionicons.glyphMap; color: string } {
  switch (status.tone) {
    case 'available':
      return { bg: C.mint, icon: 'checkmark-circle', color: C.success };
    case 'progress':
      return { bg: C.secondaryBlue, icon: 'play', color: C.primary };
    case 'completed':
      return { bg: C.mint, icon: 'medal', color: C.success };
    case 'planned':
      return { bg: C.lockedBg, icon: 'time', color: C.textMuted };
    case 'joined':
      return { bg: C.lavender, icon: 'game-controller', color: C.primary };
  }
}

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = statusMeta(C, status);
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: C.outline }]}>
      <Ionicons name={meta.icon} size={11} color={meta.color} />
      <Text style={[styles.badgeText, { color: C.navy }]}>{status.label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// CourseTile - compact, efficient course row used inside groups and search
// ---------------------------------------------------------------------------
export interface CourseTileProps {
  icon: string;
  title: string;
  description?: string;
  /** Accent background for the icon squircle (themed pastel). */
  accentBg?: string;
  /** Dimmed presentation for not-available courses (still readable). */
  disabled?: boolean;
  status?: CourseStatus;
  /** Short real metadata string, e.g. "Beginner · python · 15 lessons". */
  meta?: string;
  /** Real progress percent 0-100 when the Player started this course. */
  progressPercent?: number;
  onPress?: () => void;
  /** Group caption shown above the title (used in flat search results). */
  groupLabel?: string;
}

export function CourseTile({
  icon,
  title,
  description,
  accentBg,
  disabled = false,
  status,
  meta,
  progressPercent,
  onPress,
  groupLabel,
}: CourseTileProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const iconName = icon as keyof typeof Ionicons.glyphMap;

  const body = (
    <>
      <View style={[styles.tileIcon, { backgroundColor: accentBg ?? C.secondaryBlue, borderColor: C.outline }]}>
        <Ionicons name={iconName} size={22} color={disabled ? C.textFaint : C.navy} />
      </View>
      <View style={styles.tileBody}>
        {groupLabel ? <Text style={styles.groupLabel}>{groupLabel}</Text> : null}
        <View style={styles.titleRow}>
          <Text style={[styles.tileTitle, disabled && styles.tileTitleMuted]} numberOfLines={2}>
            {title}
          </Text>
          {status ? <CourseStatusBadge status={status} /> : null}
        </View>
        {description ? (
          <Text style={[styles.tileDesc, disabled && styles.tileDescMuted]} numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        {meta ? <Text style={styles.tileMeta} numberOfLines={1}>{meta}</Text> : null}
        {typeof progressPercent === 'number' ? (
          <View style={styles.progressTrackWrap}>
            <View style={[styles.progressTrack, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
              <View style={[styles.progressFill, { backgroundColor: C.primary, width: `${Math.min(100, Math.max(0, progressPercent))}%` }]} />
            </View>
            <Text style={styles.progressLabel}>{progressPercent}%</Text>
          </View>
        ) : null}
      </View>
      {onPress ? (
        <Ionicons
          name={disabled ? 'lock-closed' : 'chevron-forward'}
          size={18}
          color={disabled ? C.textFaint : C.textMuted}
        />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={[styles.tile, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(2, C.shadow), disabled && styles.tileDisabled]}
        accessibilityLabel={`${title}${status ? ` - ${status.label}` : ''}`}
      >
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open course ${title}${status ? ` - ${status.label}` : ''}`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: C.surface, borderColor: C.outline },
        neoShadow(2, C.shadow),
        pressed && styles.tilePressed,
      ]}
    >
      {body}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// CourseMiniRow - tiny "also in progress" row under the Continue card
// ---------------------------------------------------------------------------
export interface CourseMiniRowProps {
  icon: string;
  title: string;
  percent: number;
  onPress: () => void;
}

export function CourseMiniRow({ icon, title, percent, onPress }: CourseMiniRowProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open course ${title}, ${percent} percent complete`}
      style={({ pressed }) => [styles.miniRow, pressed && styles.miniPressed]}
    >
      <View style={[styles.miniIcon, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
        <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={15} color={C.navy} />
      </View>
      <Text style={styles.miniTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={styles.miniPercent}>{percent}%</Text>
      <Ionicons name="chevron-forward" size={14} color={C.textMuted} />
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    tile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 68,
    },
    tilePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.92,
    },
    tileDisabled: {
      opacity: 0.85,
    },
    tileIcon: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileBody: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    groupLabel: {
      fontFamily: FONT.bold,
      fontSize: 10.5,
      color: C.textFaint,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    tileTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
      lineHeight: 20,
      color: C.navy,
      flexShrink: 1,
      minWidth: 0,
    },
    tileTitleMuted: {
      color: C.textMuted,
    },
    tileDesc: {
      fontFamily: FONT.regular,
      fontSize: 12.5,
      lineHeight: 17,
      color: C.textMuted,
    },
    tileDescMuted: {
      color: C.textFaint,
    },
    tileMeta: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      color: C.textFaint,
    },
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
    progressTrackWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginTop: 3,
    },
    progressTrack: {
      flex: 1,
      height: 10,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: RADIUS.pill,
    },
    progressLabel: {
      fontFamily: FONT.bold,
      fontSize: 11.5,
      color: C.navy,
    },
    miniRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minHeight: 44,
      paddingHorizontal: SPACING.xs,
    },
    miniPressed: {
      opacity: 0.75,
    },
    miniIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniTitle: {
      flex: 1,
      fontFamily: FONT.bold,
      fontSize: 13.5,
      color: C.navy,
      minWidth: 0,
    },
    miniPercent: {
      fontFamily: FONT.bold,
      fontSize: 12.5,
      color: C.textMuted,
    },
  });
