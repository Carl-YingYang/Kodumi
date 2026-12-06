import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NeoButton } from '@/components/ui/NeoButton';
import { NeoFieldLabel, NeoInput } from '@/components/ui/NeoInput';
import { NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { sendPasswordReset } from '@/service/authService';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Player password recovery. The reset email links to the configured
 * Supabase Site URL (the Game Master web dashboard hosts the reset form).
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await sendPasswordReset(email);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSent(true);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 60 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <NeoButton label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

        {sent ? (
          <NeoCard bg={C.mint}>
            <Text style={styles.sentTitle}>Check your inbox</Text>
            <Text style={styles.sentText}>
              If an account exists for {email.trim()}, a password reset link is on its way.
              The link opens in the Kodumi web dashboard.
            </Text>
            <NeoButton
              label="Back to sign in"
              fullWidth
              onPress={() => router.replace('/(auth)/sign-in')}
              style={{ marginTop: SPACING.lg }}
            />
          </NeoCard>
        ) : (
          <NeoCard>
            <Text style={styles.title}>Forgot password</Text>
            <Text style={styles.subtitle}>
              Enter your Player account email and we will send you a reset link.
            </Text>
            <NeoFieldLabel text="Email" />
            <NeoInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="player@example.com"
              invalid={Boolean(error)}
              style={{ marginTop: SPACING.md }}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <NeoButton
              label={busy ? 'Sending...' : 'Send reset link'}
              icon="paper-plane"
              fullWidth
              disabled={busy}
              onPress={submit}
              style={{ marginTop: SPACING.md }}
            />
          </NeoCard>
        )}

        <Text style={styles.footnote}>
          Guests do not need this - everything on this device keeps working offline.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: {
      paddingHorizontal: SPACING.lg,
      gap: SPACING.lg,
    },
    title: {
      fontFamily: FONT.extrabold,
      fontSize: 22,
      color: C.navy,
    },
    subtitle: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
      color: C.textMuted,
      marginTop: SPACING.sm,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
      marginTop: SPACING.md,
    },
    sentTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 20,
      color: C.navy,
    },
    sentText: {
      fontFamily: FONT.regular,
      fontSize: 14,
      lineHeight: 20,
      color: C.navy,
      opacity: 0.85,
      marginTop: SPACING.sm,
    },
    footnote: {
      fontFamily: FONT.semibold,
      fontSize: 12.5,
      lineHeight: 18,
      color: C.textMuted,
      textAlign: 'center',
      paddingHorizontal: SPACING.xl,
    },
  });
