import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NeoButton } from '@/components/ui/NeoButton';
import { NeoFieldLabel, NeoInput } from '@/components/ui/NeoInput';
import { NeoCard } from '@/components/ui/primitives';
import { FONT, SPACING, type Palette } from '@/constants/theme';
import { signInPlayer } from '@/service/authService';
import { useAuth } from '@/state/AuthProvider';
import { useThemeColors } from '@/state/ThemeProvider';

/** Player sign-in. Guest mode stays available; this is only for cloud features. */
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + SPACING.lg, paddingBottom: 60 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <NeoButton label="Back" icon="chevron-back" variant="secondary" size="sm" onPress={() => router.back()} />

        <NeoCard>
          <View style={styles.headingRow}>
            <Ionicons name="game-controller" size={24} color={C.primary} />
            <Text style={styles.title}>Welcome back, Player</Text>
          </View>
          <Text style={styles.subtitle}>
            Sign in to connect to Games, receive quests and sync your progress.
          </Text>

          <View style={styles.form}>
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
              secureToggle
              autoComplete="password"
              placeholder="Your password"
              invalid={Boolean(error)}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <NeoButton
              label={busy ? 'Signing in...' : 'Sign in'}
              icon="log-in"
              fullWidth
              disabled={busy}
              onPress={submit}
              style={{ marginTop: SPACING.sm }}
            />
            <NeoButton
              label="Forgot password?"
              variant="secondary"
              fullWidth
              onPress={() => router.push('/(auth)/forgot-password')}
              style={{ marginTop: SPACING.md }}
            />
          </View>
        </NeoCard>

        <NeoCard bg={C.secondaryBlue}>
          <Text style={styles.infoTitle}>New to Kodumi?</Text>
          <Text style={styles.infoText}>
            Create a Player account to join Games with a Join Code from your Game Master.
          </Text>
          <NeoButton
            label="Create Player account"
            icon="person-add"
            variant="mint"
            fullWidth
            onPress={() => router.push('/(auth)/sign-up')}
            style={{ marginTop: SPACING.md }}
          />
        </NeoCard>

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
      fontFamily: FONT.extrabold,
      fontSize: 22,
      color: C.navy,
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
      fontFamily: FONT.extrabold,
      fontSize: 16,
      color: C.navy,
    },
    infoText: {
      fontFamily: FONT.regular,
      fontSize: 13.5,
      lineHeight: 19,
      color: C.navy,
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
