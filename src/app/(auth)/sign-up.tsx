import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoFieldLabel, NeoInput } from '@/components/ui/NeoInput';
import { NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { signUpPlayer } from '@/service/authService';
import { useAuth } from '@/state/AuthProvider';
import { useThemeColors } from '@/state/ThemeProvider';

/**
 * Player registration. Only safe display metadata is sent; the server always
 * assigns the Player role (never a client-provided role). Signing up never
 * touches local progress - the offline profile stays intact and syncs once
 * the Player connects.
 */
export default function SignUpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { refresh } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingVisible, setPendingVisible] = useState(false);
  const [doneVisible, setDoneVisible] = useState(false);

  async function submit() {
    const name = displayName.trim();
    if (name.length < 2) {
      setError('Your display name needs at least 2 characters.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await signUpPlayer({ email, password, displayName: name });
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    setBusy(false);
    if (result.confirmationPending) {
      setPendingVisible(true);
      return;
    }
    await refresh();
    setDoneVisible(true);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 60 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <NeoButton label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

        <NeoCard>
          <Text style={styles.title}>Create Player account</Text>
          <Text style={styles.subtitle}>
            A Player account connects you to Games. Your existing offline progress stays
            on this device and is never erased.
          </Text>

          <View style={styles.form}>
            <NeoFieldLabel text="Display name" />
            <NeoInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="How Game Masters will see you"
              maxLength={40}
              autoCapitalize="words"
            />
            <NeoFieldLabel text="Email" />
            <NeoInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="player@example.com"
              invalid={Boolean(error)}
            />
            <NeoFieldLabel text="Password" />
            <NeoInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              placeholder="At least 6 characters"
              invalid={Boolean(error)}
            />
            <NeoFieldLabel text="Confirm password" />
            <NeoInput
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoComplete="new-password"
              placeholder="Repeat your password"
              invalid={Boolean(error)}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <NeoButton
              label={busy ? 'Creating account...' : 'Create account'}
              icon="person-add"
              fullWidth
              disabled={busy}
              onPress={submit}
              style={{ marginTop: SPACING.sm }}
            />
          </View>
        </NeoCard>

        <NeoCard bg={C.secondaryBlue}>
          <Text style={styles.infoTitle}>Already have an account?</Text>
          <NeoButton
            label="Sign in instead"
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/(auth)/sign-in')}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>

        <Text style={styles.footnote}>
          Kodumi only stores your display name, email and learning progress. No
          tracking, no ads, no third parties.
        </Text>
      </ScrollView>

      <ConfirmDialog
        visible={pendingVisible}
        title="Check your inbox"
        message="We sent a confirmation link to your email. Confirm your address, then sign in to connect to Games."
        confirmLabel="Back to sign in"
        cancelLabel="Stay here"
        onConfirm={() => {
          setPendingVisible(false);
          router.replace('/(auth)/sign-in');
        }}
        onCancel={() => setPendingVisible(false)}
      />

      <ConfirmDialog
        visible={doneVisible}
        title="Account created"
        message="Welcome to Kodumi. You can now join Games with a Join Code from your Game Master - open the Game Master tab to connect."
        confirmLabel="Start connecting"
        cancelLabel="Close"
        onConfirm={() => {
          setDoneVisible(false);
          router.dismissTo('/(tabs)/gamemaster');
        }}
        onCancel={() => setDoneVisible(false)}
      />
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
    form: {
      marginTop: SPACING.lg,
      gap: SPACING.md,
    },
    errorText: {
      fontFamily: FONT.semibold,
      fontSize: 13,
      lineHeight: 18,
      color: C.danger,
    },
    infoTitle: {
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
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
