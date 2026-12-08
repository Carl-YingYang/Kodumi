import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface GamesActionTileProps {
  /** Tile name, e.g. "Public Games". */
  label: string;
  /** One-line supporting text. */
  description: string;
  /** Ionicons name for the leading icon tile. */
  icon: string;
  /** Pastel tint behind the icon tile. */
  tint: string;
  /** Small trailing badge text ("Coming soon", "Game Master only"). */
  badge?: string | null;
  /** Badge tint: lavender for informational badges, mint for live counts. */
  badgeTone?: 'mint' | 'lavender';
  /** Real-data count pill text (e.g. "3 open"); null hides it. */
  countPill?: string | null;
  /** True renders a skeleton pill so nothing jumps when the count arrives. */
  countLoading?: boolean;
  /** True renders the locked style (muted icon tile). Still tappable. */
  locked?: boolean;
  onPress?: PressableProps['onPress'];
}

/**
 * One action tile on the Games hub: icon, name, one-line description and a
 * chevron. Same visual language as the Courses category tiles (min height
 * 88px, thick outline, hard shadow) with optional badge/count pills.
 */
export function GamesActionTile({
  label,
  description,
  icon,
  tint,
  badge,
  badgeTone = 'lavender',
  countPill,
  countLoading = false,
  locked = false,
  onPress,
}: GamesActionTileProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const accessibilityLabel = `${label}${badge ? `, ${badge}` : ''}, ${description}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: C.surface, borderColor: C.outline },
        neoShadow(3, C.shadow),
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[styles.iconTile, { backgroundColor: locked ? C.lockedBg : tint, borderColor: C.outline }]}
      >
        <Ionicons
          name={icon as keyof typeof Ionicons.glyphMap}
          size={24}
          color={locked ? C.textMuted : C.navy}
        />
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.label, { color: C.navy }]} numberOfLines={1}>
            {label}
          </Text>
          {badge ? (
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: badgeTone === 'mint' ? C.mint : C.lavender,
                  borderColor: C.outline,
                },
              ]}
              accessibilityLabel={badge}
            >
              <Ionicons
                name={badgeTone === 'mint' ? 'checkmark' : 'lock-closed'}
                size={9}
                color={C.navy}
              />
              <Text style={[styles.badgeText, { color: C.navy }]} numberOfLines={1}>
                {badge}
              </Text>
            </View>
          ) : null}
          {countLoading ? (
            <View
              style={[styles.badge, styles.skeletonBadge, { backgroundColor: C.lockedBg, borderColor: C.outline }]}
              accessibilityLabel="Loading games count"
            >
              <View style={[styles.skeletonDot, { backgroundColor: C.disabledBg }]} />
            </View>
          ) : countPill ? (
            <View style={[styles.badge, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Ionicons name="pulse" size={9} color={C.navy} />
              <Text style={[styles.badgeText, { color: C.navy }]} numberOfLines={1}>
                {countPill}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.description, { color: C.textMuted }]} numberOfLines={1}>
          {description}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={20} color={C.textMuted} />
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
      borderRadius: RADIUS.xl,
      padding: SPACING.md,
      minHeight: 88,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    iconTile: {
      width: 52,
      height: 52,
      borderRadius: 16,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      gap: 3,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      minWidth: 0,
    },
    label: {
      fontFamily: FONT.extrabold,
      fontSize: 15.5,
      lineHeight: 20,
      flexShrink: 1,
    },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      flexShrink: 0,
    },
    badgeText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    skeletonBadge: {
      minWidth: 56,
      justifyContent: 'center',
    },
    skeletonDot: {
      width: 32,
      height: 7,
      borderRadius: 4,
    },
    description: {
      fontFamily: FONT.semibold,
      fontSize: 12,
      lineHeight: 16,
    },
  });
