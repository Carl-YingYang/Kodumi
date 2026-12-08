import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { NeoButton } from '@/components/ui/NeoButton';
import { FONT, RADIUS, SPACING, neoShadow, type Palette } from '@/constants/theme';
import { useThemeColors } from '@/state/ThemeProvider';

/** The exact charset of the server-generated join code (no I/O/0/1). */
const CODE_ALLOWED = /^[A-HJ-NP-Z2-9]*$/;
/** Existing join-code format: 8 characters. */
export const JOIN_CODE_LENGTH = 8;

export interface JoinCodeCardProps {
  /** Raw input value (already uppercase). */
  code: string;
  /** Applies the format filter (uppercase, charset, max length) before set. */
  onChangeCode: (next: string) => void;
  /** Inline error text; null hides it (announced politely). */
  error: string | null;
  /** True while the join RPC is in flight. */
  joining: boolean;
  /** Submit attempt (button or Enter key). */
  onConnect: () => void;
}

/**
 * The Games hub's primary action: one compact card with a join-code input and
 * a full-width Connect button. Auto-uppercase, trims spaces, only accepts
 * characters of the existing join-code format, and submits on Enter. The
 * join RPC + error mapping live in the screen (unchanged behavior).
 */
export function JoinCodeCard({ code, onChangeCode, error, joining, onConnect }: JoinCodeCardProps) {
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const canSubmit = code.length === JOIN_CODE_LENGTH && !joining;

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.outline }, neoShadow(4, C.shadow)]}>
      <View style={styles.labelRow}>
        <View style={[styles.labelIcon, { backgroundColor: C.yellow, borderColor: C.outline }]}>
          <Ionicons name="key" size={16} color={C.navy} />
        </View>
        <Text style={[styles.label, { color: C.navy }]} accessibilityRole="header">
          Join with code
        </Text>
      </View>

      <TextInput
        style={[
          styles.input,
          {
            backgroundColor: C.background,
            borderColor: error ? C.danger : C.outline,
            color: C.navy,
          },
        ]}
        value={code}
        onChangeText={(raw) => {
          const cleaned = raw.replace(/\s+/g, '').toUpperCase();
          if (!CODE_ALLOWED.test(cleaned)) return;
          onChangeCode(cleaned.slice(0, JOIN_CODE_LENGTH));
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        keyboardType="ascii-capable"
        placeholder="ABCD2345"
        placeholderTextColor={C.textFaint}
        maxLength={JOIN_CODE_LENGTH}
        returnKeyType="go"
        onSubmitEditing={() => canSubmit && onConnect()}
        accessibilityLabel="Join code"
        accessibilityHint={`8 characters, for example ABCD2345`}
        aria-live={error ? 'polite' : undefined}
      />

      {error ? <Text style={[styles.error, { color: C.danger }]}>{error}</Text> : null}

      <NeoButton
        label={joining ? 'Connecting...' : 'Connect'}
        icon="link"
        fullWidth
        disabled={!canSubmit}
        onPress={onConnect}
        style={{ marginTop: SPACING.md }}
      />
    </View>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    card: {
      borderWidth: 2,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      marginBottom: SPACING.md,
    },
    labelIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      fontFamily: FONT.extrabold,
      fontSize: 15,
    },
    input: {
      borderWidth: 2.5,
      borderRadius: RADIUS.md,
      paddingHorizontal: SPACING.md,
      paddingVertical: 13,
      minHeight: 48,
      fontFamily: FONT.monoBold,
      fontSize: 16,
      letterSpacing: 3,
      textAlign: 'center',
      ...neoShadow(3, C.shadow),
    },
    error: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      marginTop: SPACING.sm,
    },
  });
