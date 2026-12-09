/**
 * ActionDock: the care room's bottom action bar — four large round icon
 * buttons with tiny labels: Feed, Play, Sleep, Daily (with an "n/3" badge).
 * 60px targets (>=44px minimum), theme tokens only, disabled states carry an
 * accessibility hint (e.g. actions are disabled while the companion sleeps).
 * Lives above the app's bottom nav (the tab screen never extends under it).
 */
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FONT, RADIUS, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export type DockAction = 'feed' | 'play' | 'sleep' | 'daily';

const ACTION_META: Record<DockAction, { icon: keyof typeof Ionicons.glyphMap; label: string }> = {
  feed: { icon: 'fast-food', label: 'Feed' },
  play: { icon: 'basketball', label: 'Play' },
  sleep: { icon: 'moon', label: 'Sleep' },
  daily: { icon: 'checkbox', label: 'Daily' },
};

const Button = memo(function DockButton({
  action,
  onPress,
  disabled,
  disabledHint,
  badge,
  active,
  sleepToggled,
}: {
  action: DockAction;
  onPress: () => void;
  disabled?: boolean;
  disabledHint?: string;
  /** Small badge text, e.g. "2/3" for the Daily button. */
  badge?: string;
  /** Highlighted (e.g. Daily tasks all done). */
  active?: boolean;
  /** Sleep button shows "wake" styling while the companion sleeps. */
  sleepToggled?: boolean;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const meta = ACTION_META[action];
  const label =
    action === 'sleep' && sleepToggled ? 'Wake' : meta.label;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${meta.label}, progress ${badge}` : label}
      accessibilityState={{ disabled: Boolean(disabled), checked: sleepToggled || active || false }}
      accessibilityHint={disabled ? disabledHint : undefined}
      style={({ pressed }) => [
        styles.button,
        pressed && !disabled && styles.pressed,
        active && styles.active,
        disabled && styles.disabled,
        {
          backgroundColor: active ? C.primary : sleepToggled ? C.lavender : C.surface,
          borderColor: C.outline,
        },
      ]}
    >
      <Ionicons name={meta.icon} size={24} color={active ? C.onFill : C.navy} />
      {badge ? (
        <View style={[styles.badge, { backgroundColor: C.yellow, borderColor: C.outline }]}>
          <Text style={[styles.badgeText, { color: C.navy }]}>{badge}</Text>
        </View>
      ) : null}
      <Text style={[styles.label, { color: C.navy }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});

export function ActionDock({
  onPress,
  disabledActions,
  disabledHint,
  dailyDone,
  dailyTotal,
  sleeping,
}: {
  onPress: (action: DockAction) => void;
  /** Actions currently disabled (e.g. feed/play while sleeping). */
  disabledActions: DockAction[];
  disabledHint?: string;
  dailyDone: number;
  dailyTotal: number;
  sleeping: boolean;
}) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const dailyComplete = dailyDone >= dailyTotal;
  return (
    <View style={[styles.dock, { backgroundColor: C.background }]}>
      <View style={[styles.row, { borderColor: C.outline, backgroundColor: C.surface, ...neoShadow(4, C.shadow) }]}>
        <Button
          action="feed"
          onPress={() => onPress('feed')}
          disabled={disabledActions.includes('feed')}
          disabledHint={disabledHint}
        />
        <Button
          action="play"
          onPress={() => onPress('play')}
          disabled={disabledActions.includes('play')}
          disabledHint={disabledHint}
        />
        <Button
          action="sleep"
          onPress={() => onPress('sleep')}
          sleepToggled={sleeping}
        />
        <Button
          action="daily"
          onPress={() => onPress('daily')}
          badge={`${dailyDone}/${dailyTotal}`}
          active={dailyComplete && !sleeping}
        />
      </View>
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    dock: {
      paddingHorizontal: 16,
      paddingTop: 6,
      paddingBottom: 12,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-evenly',
      borderWidth: 2.5,
      borderRadius: RADIUS.xl,
      paddingVertical: 10,
      maxWidth: 480,
      width: '100%',
      alignSelf: 'center',
    },
    button: {
      width: 62,
      height: 62,
      borderRadius: 999,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    active: {
      borderColor: C.navy,
    },
    disabled: {
      opacity: 0.45,
    },
    badge: {
      position: 'absolute',
      top: -6,
      right: -8,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    badgeText: {
      fontFamily: FONT.extrabold,
      fontSize: 9,
    },
    label: {
      fontFamily: FONT.bold,
      fontSize: 10,
      marginTop: 2,
    },
  });
