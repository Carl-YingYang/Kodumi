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
    backgroundColor: 'rgba(10, 15, 30, 0.55)',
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
  },
  message: {
    fontFamily: FONT.regular,
    fontSize: 14.5,
    lineHeight: 21,
    opacity: 0.85,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
});
