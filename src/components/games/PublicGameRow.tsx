import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface PublicGameRowProps {
  name: string;
  /** Only rendered when the data has one. */
  description?: string | null;
  /** Host / Game Master name; only rendered when the data has one. */
  hostName?: string | null;
  /** "4 players" or "2/20 players"; only rendered when the data has one. */
  playersLabel?: string | null;
  /** "2 courses"; only rendered when the data has one. */
  coursesLabel?: string | null;
  /** True = already a member (green Joined chip instead of a Join button). */
  joined?: boolean;
  /** True = the signed-in player owns the game. */
  isOwner?: boolean;
  /** Per-row join state; null hides the Join button entirely. */
  join?: {
    joining: boolean;
    /** Row-scoped error text (aria-live polite). */
    error: string | null;
    onJoin: () => void;
  } | null;
  onPress?: () => void;
}

/**
 * Uniform game row inside the Public Games sheet: icon, name, host, player
 * count and one action. Only fields that exist in the data are rendered, so
 * every row keeps the same layout and height.
 */
export function PublicGameRow({
  name,
  description,
  hostName,
  playersLabel,
  coursesLabel,
  joined = false,
  isOwner = false,
  join,
  onPress,
}: PublicGameRowProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const meta: string[] = [];
  if (playersLabel) meta.push(playersLabel);
  if (coursesLabel) meta.push(coursesLabel);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}${hostName ? `, ${hostName}` : ''}${joined ? ', joined' : ''}`}
      accessibilityHint="Opens the game"
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: C.surface, borderColor: C.outline },
        neoShadow(2, C.shadow),
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.iconTile, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
        <Ionicons name="game-controller" size={22} color={C.navy} />
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: C.navy }]} numberOfLines={1}>
            {name}
          </Text>
          {joined ? (
            <View style={[styles.chip, { backgroundColor: C.mint, borderColor: C.outline }]}>
              <Ionicons name="checkmark" size={9} color={C.navy} />
              <Text style={[styles.chipText, { color: C.navy }]}>Joined</Text>
            </View>
          ) : null}
          {isOwner ? (
            <View style={[styles.chip, { backgroundColor: C.yellow, borderColor: C.outline }]}>
              <Ionicons name="star" size={9} color={C.gold} />
              <Text style={[styles.chipText, { color: C.navy }]}>Your game</Text>
            </View>
          ) : null}
        </View>

        {hostName ? (
          <Text style={[styles.host, { color: C.textMuted }]} numberOfLines={1}>
            Host: {hostName}
          </Text>
        ) : null}
        {description ? (
          <Text style={[styles.desc, { color: C.textMuted }]} numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        {meta.length > 0 ? (
          <View style={styles.metaRow}>
            <Ionicons name="people" size={12} color={C.textMuted} />
            <Text style={[styles.metaText, { color: C.textMuted }]} numberOfLines={1}>
              {meta.join(' · ')}
            </Text>
          </View>
        ) : null}
        {join?.error ? (
          <Text style={[styles.error, { color: C.danger }]} aria-live="polite">
            {join.error}
          </Text>
        ) : null}
      </View>

      {join ? (
        <NeoButton
          label={join.joining ? 'Joining...' : 'Join'}
          size="sm"
          onPress={join.onJoin}
          disabled={join.joining}
        />
      ) : null}
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 84,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    iconTile: {
      width: 46,
      height: 46,
      borderRadius: 14,
      borderWidth: 2,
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
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 14.5,
      lineHeight: 19,
      flexShrink: 1,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      flexShrink: 0,
    },
    chipText: {
      fontFamily: FONT.bold,
      fontSize: 10,
    },
    host: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
    },
    desc: {
      fontFamily: FONT.regular,
      fontSize: 12,
      lineHeight: 16,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    metaText: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      flexShrink: 1,
    },
    error: {
      fontFamily: FONT.semibold,
      fontSize: 11.5,
      lineHeight: 16,
    },
  });
