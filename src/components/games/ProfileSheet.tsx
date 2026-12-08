import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/BottomSheet';
import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { SPRITES } from '@/assets/sprites';
import { useThemeColors } from '@/state/ThemeProvider';
import { useAuth } from '@/state/AuthProvider';
import { useAppState } from '@/state/AppStateProvider';
import { catalogEntry } from '@/features/learning/courseRegistry';
import { useActiveCourse } from '@/hooks/useActiveCourse';

const SHEET_NATIVE_ID = 'profile-sheet';

/**
 * Read-only profile sheet using ONLY existing account/progress data:
 * avatar (selected companion), display name, role, XP, streak, active
 * course and a link to Settings (where sign-out lives). No editing, no
 * fake stats, and all fields degrade gracefully when missing.
 */
export function ProfileSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { user, profile } = useAuth();
  const { state } = useAppState();
  const { activeCourseId } = useActiveCourse();

  const companionId = state?.selectedCompanion;
  const sprite =
    companionId && companionId in SPRITES
      ? SPRITES[companionId as keyof typeof SPRITES].idle[0]
      : undefined;
  const displayName = profile?.display_name ?? '';
  const initials = displayName.trim().slice(0, 2).toUpperCase();
  const roleLabel = profile?.role === 'teacher' ? 'Game Master' : 'Player';
  const activeCourseTitle = activeCourseId
    ? catalogEntry(activeCourseId)?.title ?? null
    : null;

  const statRows: { icon: string; label: string; value: string | null }[] = [
    { icon: 'flash', label: 'Total XP', value: state ? String(state.totalXp) : null },
    { icon: 'flame', label: 'Streak', value: state ? `${state.streak} day${state.streak === 1 ? '' : 's'}` : null },
    {
      icon: 'map',
      label: 'Active course',
      value: activeCourseTitle ?? (user ? 'None yet' : null),
    },
  ];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      accessibilityLabel="Profile"
      nativeId={SHEET_NATIVE_ID}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerIcon, { backgroundColor: C.lavender, borderColor: C.outline }]}>
          <Ionicons name="person" size={20} color={C.navy} />
        </View>
        <View style={styles.headerBody}>
          <Text style={[styles.headerTitle, { color: C.navy }]} numberOfLines={1}>
            Profile
          </Text>
          <Text style={[styles.headerCount, { color: C.textMuted }]}>{roleLabel}</Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={10}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <Ionicons name="close" size={20} color={C.navy} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.listFill}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity card */}
        <View style={[styles.identity, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(3, C.shadow)]}>
          <View style={[styles.avatar, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
            {sprite ? (
              <Image source={sprite} style={styles.avatarImage} accessibilityIgnoresInvertColors />
            ) : initials ? (
              <Text style={[styles.initials, { color: C.navy }]}>{initials}</Text>
            ) : (
              <Ionicons name="person" size={28} color={C.navy} />
            )}
          </View>
          <View style={styles.identityBody}>
            <Text style={[styles.displayName, { color: C.navy }]} numberOfLines={2}>
              {displayName || 'Player'}
            </Text>
            <View style={[styles.roleChip, { backgroundColor: profile?.role === 'teacher' ? C.yellow : C.secondaryBlue, borderColor: C.outline }]}>
              <Ionicons name={profile?.role === 'teacher' ? 'star' : 'game-controller'} size={11} color={C.navy} />
              <Text style={[styles.roleText, { color: C.navy }]}>{roleLabel}</Text>
            </View>
          </View>
        </View>

        {/* Real progress stats */}
        <View style={styles.stats}>
          {statRows.map((row) => (
            <View
              key={row.label}
              style={[styles.statRow, { backgroundColor: C.surface, borderColor: C.outline }]}
            >
              <View style={[styles.statIcon, { backgroundColor: C.lockedBg, borderColor: C.outline }]}>
                <Ionicons name={row.icon as keyof typeof Ionicons.glyphMap} size={15} color={C.navy} />
              </View>
              <Text style={[styles.statLabel, { color: C.textMuted }]}>{row.label}</Text>
              <Text
                style={[styles.statValue, { color: C.navy }]}
                numberOfLines={1}
                accessibilityLabel={`${row.label}: ${row.value ?? 'not available'}`}
              >
                {row.value ?? '-'}
              </Text>
            </View>
          ))}
        </View>

        {/* Settings lives elsewhere; only link it (sign-out stays there). */}
        <NeoButton
          label="Open Settings"
          icon="settings"
          variant="secondary"
          fullWidth
          onPress={() => {
            onClose();
            router.push('/settings');
          }}
        />
      </ScrollView>
    </BottomSheet>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      paddingBottom: SPACING.md,
    },
    headerIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerBody: {
      flex: 1,
      gap: 1,
      minWidth: 0,
    },
    headerTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 17,
      lineHeight: 22,
    },
    headerCount: {
      fontFamily: FONT.semibold,
      fontSize: 12,
    },
    close: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.pill,
      borderWidth: 2,
      borderColor: C.outline,
      backgroundColor: C.surface,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: C.shadow,
      shadowOffset: { width: 2, height: 2 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 2,
    },
    closePressed: {
      transform: [{ translateY: 1 }],
      opacity: 0.9,
    },
    listFill: {
      flex: 1,
      minHeight: 0,
    },
    listContent: {
      gap: SPACING.lg,
      paddingBottom: SPACING.xl,
    },
    identity: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    avatar: {
      width: 72,
      height: 72,
      borderRadius: RADIUS.pill,
      borderWidth: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    avatarImage: {
      width: 68,
      height: 68,
    },
    initials: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
    },
    identityBody: {
      flex: 1,
      gap: SPACING.sm,
      minWidth: 0,
    },
    displayName: {
      fontFamily: FONT.extrabold,
      fontSize: 18,
      lineHeight: 24,
    },
    roleChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 4,
      borderWidth: 1.5,
      borderRadius: RADIUS.pill,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    roleText: {
      fontFamily: FONT.bold,
      fontSize: 11,
    },
    stats: {
      gap: SPACING.md,
    },
    statRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      minHeight: 56,
    },
    statIcon: {
      width: 34,
      height: 34,
      borderRadius: 11,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statLabel: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      flex: 1,
    },
    statValue: {
      fontFamily: FONT.extrabold,
      fontSize: 14,
      flexShrink: 1,
      maxWidth: '55%',
      textAlign: 'right',
    },
  });
