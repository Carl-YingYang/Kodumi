import { Ionicons } from '@expo/vector-icons';
import { forwardRef, useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { SPRITES } from '@/assets/sprites';
import { useThemeColors } from '@/state/ThemeProvider';

export interface ProfileButtonProps {
  displayName: string;
  /** Selected companion id (avatar sprite source); undefined = initials. */
  companionId?: string | null;
  onPress?: () => void;
}

/** Two stable initials from the display name; falls back to a person icon. */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * The Games title row's profile button: circular companion avatar (or
 * initials when no companion is selected) plus the truncated display name.
 * Minimum 44px tap target.
 */
export const ProfileButton = forwardRef<React.ElementRef<typeof Pressable>, ProfileButtonProps>(
  function ProfileButton({ displayName, companionId, onPress }, ref) {
    const C = useThemeColors();
    const styles = useMemo(() => makeStyles(C), [C]);

    const sprite =
      companionId && companionId in SPRITES
        ? SPRITES[companionId as keyof typeof SPRITES].idle[0]
        : undefined;
    const initials = initialsOf(displayName);

    const label = `Profile, ${displayName}`;

    return (
      <Pressable
        ref={ref}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens your profile"
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: C.surface, borderColor: C.outline },
          neoShadow(2, C.shadow),
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.avatar, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
          {sprite ? (
            <Image source={sprite} style={styles.avatarImage} accessibilityIgnoresInvertColors />
          ) : initials ? (
            <Text style={[styles.initials, { color: C.navy }]}>{initials}</Text>
          ) : (
            <Ionicons name="person" size={16} color={C.navy} />
          )}
        </View>
        <Text style={[styles.name, { color: C.navy }]} numberOfLines={1}>
          {displayName}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={C.textMuted} />
      </Pressable>
    );
  },
);

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.pill,
      paddingLeft: 4,
      paddingRight: SPACING.sm,
      minHeight: 44,
      maxWidth: 190,
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    avatar: {
      width: 36,
      height: 36,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImage: {
      width: 34,
      height: 34,
    },
    initials: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
    name: {
      fontFamily: FONT.bold,
      fontSize: 13,
      flexShrink: 1,
      minWidth: 0,
    },
  });
