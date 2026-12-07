import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/core';
import { FONT, RADIUS, SPACING, cardShadow } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  /** One or two short lines of plain-language consequences. */
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation dialog, only for destructive or irreversible actions. */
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
          <View
            style={[
              styles.card,
              { backgroundColor: C.surface },
              cardShadow(C, 2),
            ]}
          >
            <Text style={[styles.title, { color: C.text }]}>{title}</Text>
            <Text style={[styles.message, { color: C.textMuted }]}>{message}</Text>
            <View style={styles.buttonRow}>
              <Button
                label={cancelLabel}
                variant="secondary"
                onPress={onCancel}
                style={{ flex: 1 }}
              />
              <Button
                label={confirmLabel}
                variant={destructive ? 'danger' : 'primary'}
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
    backgroundColor: 'rgba(10, 12, 16, 0.55)',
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
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT.bold,
    fontSize: 18,
    lineHeight: 24,
  },
  message: {
    fontFamily: FONT.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
});
