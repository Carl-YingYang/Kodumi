import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chip, NeoCard, ProgressBar } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { CourseStatusBadge } from '@/components/courses/CourseTile';

export interface CourseCardProps {
  icon: string;
  title: string;
  description?: string;
  /** Pastel accent for the card background (existing accentBg lookup). */
  accentBg: string;
  status: { label: string; tone: 'available' | 'progress' | 'completed' | 'joined' | 'planned' };
  metaChips: { label: string; icon: keyof typeof Ionicons.glyphMap }[];
  /** Real progress; omit when the Player never started the course. */
  progress?: { percent: number; doneLessons: number; totalLessons: number };
  cta: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void };
  /** Opens the course learning path when tapping anywhere on the card. */
  onPressCard?: () => void;
}

/** Rich course card used in My Learning - identity, real progress, one CTA. */
export function CourseCard({
  icon,
  title,
  description,
  accentBg,
  status,
  metaChips,
  progress,
  cta,
  onPressCard,
}: CourseCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const card = (
    <>
      <View style={styles.top}>
        <View style={[styles.iconBox, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={26} color={C.navy} />
        </View>
        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <CourseStatusBadge status={{ tone: status.tone, label: status.label }} />
          </View>
          {description ? (
            <Text style={styles.desc} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
          <View style={styles.metaRow}>
            {metaChips.map((chip) => (
              <Chip key={chip.label} label={chip.label} icon={chip.icon} bg={C.surface} />
            ))}
          </View>
        </View>
      </View>

      {progress ? (
        <View style={[styles.progressBox, { backgroundColor: C.surface, borderColor: C.outline }]}>
          <View style={styles.progressRow}>
            <Text style={styles.progressText}>Your progress</Text>
            <Text style={styles.progressValue}>{progress.percent}%</Text>
          </View>
          <ProgressBar value={progress.percent} max={100} height={12} />
          <Text style={styles.progressSub}>
            {progress.doneLessons} of {progress.totalLessons} lessons
          </Text>
        </View>
      ) : null}

      <NeoButton label={cta.label} icon={cta.icon} fullWidth size="lg" onPress={cta.onPress} />
    </>
  );

  if (!onPressCard) {
    return (
      <NeoCard bg={accentBg} style={styles.card}>
        {card}
      </NeoCard>
    );
  }

  return (
    <Pressable
      onPress={onPressCard}
      accessibilityRole="button"
      accessibilityLabel={`Open course ${title}`}
      style={({ pressed }) => [pressed && styles.cardPressed]}
    >
      <NeoCard bg={accentBg} style={styles.card}>
        {card}
      </NeoCard>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      gap: SPACING.lg,
    },
    cardPressed: {
      opacity: 0.9,
    },
    top: {
      flexDirection: 'row',
      gap: SPACING.md,
    },
    iconBox: {
      width: 54,
      height: 54,
      borderRadius: 17,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      lineHeight: 24,
      color: C.navy,
      flexShrink: 1,
      minWidth: 0,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 13,
      lineHeight: 18,
      color: C.navy,
      opacity: 0.8,
      marginTop: 4,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: SPACING.md,
    },
    progressBox: {
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      gap: 8,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    progressText: {
      fontFamily: FONT.bold,
      fontSize: 13,
      color: C.navy,
    },
    progressValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      color: C.primary,
    },
    progressSub: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      color: C.textMuted,
      textAlign: 'right',
    },
  });
