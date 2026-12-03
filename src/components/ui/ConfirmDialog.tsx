import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { COLORS, FONT, RADIUS, SPACING, neoShadow } from '@/constants/theme';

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
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={title}>
        <Pressable style={styles.centerWrap} onPress={() => {}} accessibilityRole="none">
          <View style={[styles.card, neoShadow(6, COLORS.shadow)]}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.message}>{message}</Text>
            <View style={styles.buttonRow}>
              <NeoButton
                label={cancelLabel}
                variant="secondary"
                onPress={onCancel}
                style={{ flex: 1 }}
              />
              <NeoButton
                label={confirmLabel}
                variant={destructive ? 'coral' : 'primary'}
                onPress={onConfirm}
                style={{ flex: 1 }}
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
    backgroundColor: 'rgba(39, 52, 81, 0.45)',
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
    backgroundColor: COLORS.surface,
    borderWidth: 2.5,
    borderColor: COLORS.navy,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT.extrabold,
    fontSize: 20,
    color: COLORS.navy,
  },
  message: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.navy,
    opacity: 0.85,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
});
