import { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';
import { SPRITES } from '@/assets/sprites';

export interface AvatarButtonProps {
  displayName: string;
  /** Selected companion id (avatar sprite source); undefined = initials. */
  companionId?: string | null;
  onPress?: () => void;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Avatar-only profile button for the Market header (44px tap target).
 * Same avatar rules as the Games header's ProfileButton: companion sprite
 * when available, otherwise initials, otherwise a person icon.
 */
export function AvatarButton({ displayName, companionId, onPress }: AvatarButtonProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const sprite =
    companionId && companionId in SPRITES
      ? SPRITES[companionId as keyof typeof SPRITES].idle[0]
      : undefined;
  const initials = initialsOf(displayName);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Profile, ${displayName}`}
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
          <Ionicons name="person" size={18} color={C.navy} />
        )}
      </View>
    </Pressable>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    button: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.93,
    },
    avatar: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImage: {
      width: 36,
      height: 36,
    },
    initials: {
      fontFamily: FONT.extrabold,
      fontSize: 12,
    },
  });
