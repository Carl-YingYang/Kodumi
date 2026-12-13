import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Destructive actions tint the confirm button in coral. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Neo-brutalist confirmation dialog for irreversible actions (reset, submit exam). */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const C = useThemeColors();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        style={styles.backdrop}
        onPress={onCancel}
        accessibilityLabel={title}
      >
        <Pressable style={styles.centerWrap} onPress={() => {}} accessibilityRole="none">
          <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(6, C.shadow)]}>
            <Text style={[styles.title, { color: C.navy }]}>{title}</Text>
            <Text style={[styles.message, { color: C.navy }]}>{message}</Text>
            {/* Stacked full-width actions: two squeezed side-by-side buttons
                truncated their labels on narrow screens ("Leave le…"), and
                the crowded row read as overlapping text. Cancel first, then
                the action - thumb-friendly and never truncated. */}
            <View style={styles.buttonRow}>
              <NeoButton
                label={cancelLabel}
                variant="secondary"
                fullWidth
                onPress={onCancel}
              />
              <NeoButton
                label={confirmLabel}
                variant={destructive ? 'coral' : 'primary'}
                fullWidth
                onPress={onConfirm}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    // Deep scrim: at 0.55 the lesson content under the dialog stayed bright
    // enough to read as overlapping text. 0.78 separates the dialog cleanly
    // from whatever is behind it.
    backgroundColor: 'rgba(10, 15, 30, 0.78)',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 2.5,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    lineHeight: 26,
  },
  message: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 22,
    opacity: 0.85,
  },
  buttonRow: {
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
});
