import { useFonts } from 'expo-font';
import { Stack, DefaultTheme, ThemeProvider as ExpoThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from '@expo-google-fonts/nunito';
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';

import { AppStateProvider, useAppState } from '@/state/AppStateProvider';
import { AuthProvider } from '@/state/AuthProvider';
import { AudioProvider } from '@/features/audio/AudioProvider';
import { ThemeProvider, useTheme } from '@/state/ThemeProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { Button, Card, makeText } from '@/components/ui/core';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { startSyncService } from '@/service/syncService';

SplashScreen.preventAutoHideAsync();

/**
 * Recoverable init error screen. A failed open/migration NEVER deletes the
 * database automatically - the learner chooses between a safe retry and an
 * explicit, confirmed reset as a last resort.
 */
function InitErrorView({ message, onRetry, onReset }: { message: string; onRetry: () => void; onReset: () => void }) {
  const { colors: C } = useTheme();
  const text = makeText(C);
  const [resetVisible, setResetVisible] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 24, gap: 12 }}>
      <Card>
        <Text style={text.heading}>Something went wrong</Text>
        <Text style={text.caption}>
          Your progress could not be opened right now. It is safe - try again
          first. Resetting erases progress on this device and is a last resort.
        </Text>
        <Button label="Try again" icon="refresh" onPress={onRetry} />
        <Button
          label="Reset progress"
          icon="trash"
          variant="danger"
          onPress={() => setResetVisible(true)}
        />
      </Card>
      <ConfirmDialog
        visible={resetVisible}
        title="Reset progress?"
        message="This erases all progress on this device (XP, lessons, tests, achievements). Only continue if retrying did not help."
        confirmLabel="Erase everything"
        cancelLabel="Keep my progress"
        destructive
        onConfirm={() => {
          setResetVisible(false);
          onReset();
        }}
        onCancel={() => setResetVisible(false)}
      />
    </View>
  );
}

function RootNavigator() {
  const [fontsLoaded] = useFonts({
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    JetBrainsMono_400Regular,
    JetBrainsMono_700Bold,
  });
  const { ready, error, actions } = useAppState();
  const { colors: C, isDark } = useTheme();

  useEffect(() => {
    if (fontsLoaded && ready) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, ready]);

  // Sync engine: foreground triggers + post-attempt hook.
  useEffect(() => {
    if (ready) {
      startSyncService();
    }
  }, [ready]);

  const navTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: C.primary,
      background: C.bg,
      card: C.surface,
      text: C.text,
      border: C.border,
      notification: C.danger,
    },
  };

  if (error) {
    return (
      <InitErrorView
        message={error}
        onRetry={() => actions.retryOpen()}
        onReset={() => actions.resetProgress()}
      />
    );
  }

  if (!fontsLoaded || !ready) {
    // The native splash screen stays visible until fonts and database are ready.
    return null;
  }

  return (
    <ExpoThemeProvider value={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="tutorial" />
        <Stack.Screen name="course/[courseId]" />
        <Stack.Screen name="lesson/[courseId]/[lessonId]" />
        <Stack.Screen name="exam/[examId]" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="classes" />
        <Stack.Screen name="game/[gameId]" />
        <Stack.Screen name="discover/[gameId]" />
        <Stack.Screen name="(auth)/sign-in" />
        <Stack.Screen name="(auth)/sign-up" />
        <Stack.Screen name="(auth)/forgot-password" />
      </Stack>
    </ExpoThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AudioProvider>
        <AppStateProvider>
          <AuthProvider>
            <ToastProvider>
              <RootNavigator />
            </ToastProvider>
          </AuthProvider>
        </AppStateProvider>
      </AudioProvider>
    </ThemeProvider>
  );
}
