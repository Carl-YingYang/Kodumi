import { useMemo } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AnimatedSprite } from '@/components/characters/AnimatedSprite';
import { Chip } from '@/components/ui/primitives';
import { NeoButton } from '@/components/ui/NeoButton';
import { useToast } from '@/components/ui/Toast';
import { FONT, RADIUS, SPACING, accentBg, type Palette } from "@/constants/theme";
import { useThemeColors } from '@/state/ThemeProvider';
import { useAppState } from '@/state/AppStateProvider';
import { CompanionInfo } from '@/types';

export interface CompanionDetailsModalProps {
  companion: CompanionInfo | null;
  visible: boolean;
  unlocked: boolean;
  selected: boolean;
  /** Called after a successful "Choose" action; the screen closes the modal. */
  onEquipped?: () => void;
  onClose: () => void;
}

/**
 * Bottom-sheet style companion profile: big animated sprite, role, full
 * personality text and the current state. Locked companions stay viewable but
 * their equip button is disabled and the exact unlock hint is shown. Closes
 * via backdrop tap, the close button or the Android back gesture/button.
 */
export function CompanionDetailsModal({
  companion,
  visible,
  unlocked,
  selected,
  onEquipped,
  onClose,
}: CompanionDetailsModalProps) {
  const C = useThemeColors();
  const insets = useSafeAreaInsets();
  const { show } = useToast();
  const { actions } = useAppState();
  const styles = useMemo(() => makeStyles(C), [C]);
  const accents = useMemo(() => accentBg(C), [C]);

  if (!companion) return null;
  const accent = accents[companion.accent] ?? C.secondaryBlue;

  const choose = async () => {
    if (!unlocked || selected) return;
    await actions.selectCompanion(companion.id);
    show(`${companion.name} will join your lessons!`, 'happy');
    onEquipped?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityLabel={`${companion.name} companion details`}
    >
      <View style={styles.sheetRoot}>
        {/* Backdrop - tap to dismiss */}
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close companion details"
          accessibilityRole="button"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: C.background,
              borderColor: C.outline,
              paddingBottom: insets.bottom + SPACING.md,
              maxHeight: Dimensions.get('window').height * 0.86,
            },
          ]}
        >
          {/* Grab handle + close button */}
          <View style={styles.handleRow}>
            <View style={[styles.handle, { backgroundColor: C.textFaint }]} />
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={12}
              style={({ pressed }) => [
                styles.closeButton,
                { borderColor: C.outline, backgroundColor: C.surface },
                pressed && styles.closePressed,
              ]}
            >
              <Ionicons name="close" size={20} color={C.navy} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.sheetContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={[styles.spriteStage, { backgroundColor: accent, borderColor: C.outline }]}>
              <AnimatedSprite companion={companion.id} size="hero" float={unlocked} />
            </View>

            <View style={styles.titleRow}>
              <Text style={[styles.name, { color: C.navy }]}>{companion.name}</Text>
              {selected ? (
                <Chip label="Equipped" icon="star" bg={C.primary} />
              ) : unlocked ? (
                <Chip label="Unlocked" icon="checkmark" bg={C.mint} />
              ) : (
                <Chip label="Locked" icon="lock-closed" bg={C.lockedBg} />
              )}
            </View>

            <Text style={[styles.role, { color: C.primary }]}>{companion.role}</Text>
            <Text style={[styles.personality, { color: C.navy }]}>{companion.personality}</Text>

            {unlocked ? (
              selected ? (
                <View style={[styles.stateBox, { backgroundColor: C.secondaryBlue, borderColor: C.outline }]}>
                  <Ionicons name="star" size={16} color={C.navy} />
                  <Text style={[styles.stateText, { color: C.navy }]}>
                    Currently equipped - {companion.name} joins your lessons.
                  </Text>
                </View>
              ) : (
                <NeoButton
                  label={`Choose ${companion.name}`}
                  icon="happy"
                  size="lg"
                  fullWidth
                  onPress={choose}
                />
              )
            ) : (
              <View style={styles.lockedActions}>
                <NeoButton
                  label="Locked"
                  icon="lock-closed"
                  size="lg"
                  fullWidth
                  disabled
                  onPress={() => {}}
                />
                <Text style={[styles.lockedHint, { color: C.textMuted }]}>
                  {companion.unlockHint}
                </Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    sheetRoot: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(8, 12, 24, 0.55)',
    },
    sheet: {
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      borderWidth: 2.5,
      borderBottomWidth: 0,
    },
    handleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingTop: SPACING.md,
      paddingHorizontal: SPACING.lg,
    },
    handle: {
      width: 44,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
    },
    closeButton: {
      position: 'absolute',
      right: SPACING.lg,
      top: SPACING.sm,
      width: 36,
      height: 36,
      borderRadius: 12,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closePressed: {
      transform: [{ translateY: 1 }],
    },
    sheetContent: {
      paddingHorizontal: SPACING.lg,
      paddingTop: SPACING.md,
      gap: SPACING.md,
    },
    spriteStage: {
      alignSelf: 'center',
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      paddingVertical: SPACING.md,
      paddingHorizontal: SPACING.xl,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      flexWrap: 'wrap',
    },
    name: {
      fontFamily: FONT.extrabold,
      fontSize: 24,
    },
    role: {
      fontFamily: FONT.bold,
      fontSize: 14,
    },
    personality: {
      fontFamily: FONT.regular,
      fontSize: 14.5,
      lineHeight: 21,
    },
    stateBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      borderWidth: 2,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      marginTop: SPACING.xs,
    },
    stateText: {
      fontFamily: FONT.bold,
      fontSize: 13.5,
      lineHeight: 18,
      flex: 1,
    },
    lockedActions: {
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
    lockedHint: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 17,
      textAlign: 'center',
    },
  });
