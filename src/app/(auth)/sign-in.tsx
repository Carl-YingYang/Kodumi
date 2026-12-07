import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card } from '@/components/ui/core';
import { TextField } from '@/components/ui/inputs';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { signInPlayer } from '@/service/authService';
import { useAuth } from '@/state/AuthProvider';
import { useThemeColors } from '@/state/ThemeProvider';

/** Learner sign-in. Guest mode stays available; this is only for classes and backup. */
export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const { refresh } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    const result = await signInPlayer(email, password);
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    await refresh();
    setBusy(false);
    router.back();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 60 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Button label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

        <Card>
          <View style={styles.headingRow}>
            <Ionicons name="game-controller" size={24} color={C.primary} />
            <Text style={styles.title}>Welcome back</Text>
          </View>
          <Text style={styles.subtitle}>
            Sign in to join classes and back up your progress.
          </Text>

          <View style={styles.form}>
            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              secureToggle
              autoComplete="password"
              placeholder="Your password"
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <Button
              label={busy ? 'Signing in...' : 'Sign in'}
              icon="log-in"
              fullWidth
              disabled={busy}
              onPress={submit}
              style={{ marginTop: SPACING.sm }}
            />
            <Button
              label="Forgot password?"
              variant="secondary"
              fullWidth
              onPress={() => router.push('/(auth)/forgot-password')}
              style={{ marginTop: SPACING.md }}
            />
          </View>
        </Card>

        <Card bg={C.primarySoft}>
          <Text style={styles.infoTitle}>New to Kodumi?</Text>
          <Text style={styles.infoText}>
            Create an account to join classes with an invite code.
          </Text>
          <Button
            label="Create account"
            icon="person-add"
            variant="secondary"
            fullWidth
            onPress={() => router.push('/(auth)/sign-up')}
            style={{ marginTop: SPACING.md }}
          />
        </Card>

        <Text style={styles.footnote}>
          No account needed to keep learning - lessons, exams, XP and companions all
          work offline without signing in.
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
    headingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
    },
    title: {
      fontFamily: FONT.bold,
      fontSize: 22,
      color: C.text,
      flex: 1,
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
      fontFamily: FONT.bold,
      fontSize: 16,
      color: C.text,
    },
    infoText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.text,
      opacity: 0.85,
      marginTop: 4,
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
