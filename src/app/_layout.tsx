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
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';

import { AppStateProvider, useAppState } from '@/state/AppStateProvider';
import { AuthProvider } from '@/state/AuthProvider';
import { MarketProvider } from '@/features/market/marketStore';
import { CareProvider } from '@/features/care/careStore';
import { AudioProvider } from '@/features/audio/AudioProvider';
import { ThemeProvider, useTheme } from '@/state/ThemeProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/primitives';
import { startSyncService } from '@/service/syncService';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

SplashScreen.preventAutoHideAsync();

/**
 * Recoverable init error screen. A failed open/migration NEVER deletes the
 * database automatically - the Player chooses between a safe retry and an
 * explicit, confirmed reset as a last resort.
 */
function InitErrorView({ message, onRetry, onReset }: { message: string; onRetry: () => void; onReset: () => void }) {
  const { colors: C } = useTheme();
  const [resetVisible, setResetVisible] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.background, justifyContent: 'center', padding: 24 }}>
      <NeoCard>
        <Text style={{ fontFamily: 'Nunito_800ExtraBold', fontSize: 20, color: C.navy }}>
          Something went wrong
        </Text>
        <Text style={{ fontFamily: 'Nunito_400Regular', fontSize: 14, color: C.textMuted, marginTop: 8 }}>
          Your local progress data could not be opened right now. Your progress is safe -
          try again first. Resetting is only a last resort and erases local progress.
        </Text>
        <Text style={{ fontFamily: 'JetBrainsMono_400Regular', fontSize: 11, color: C.textFaint, marginTop: 8 }}>
          {message}
        </Text>
        <NeoButton label="Try again" icon="refresh" onPress={onRetry} style={{ marginTop: 16 }} />
        <NeoButton
          label="Reset local data"
          icon="trash"
          variant="coral"
          onPress={() => setResetVisible(true)}
          style={{ marginTop: 12 }}
        />
      </NeoCard>
      <ConfirmDialog
        visible={resetVisible}
        title="Reset local data?"
        message="This erases all progress on this device (XP, lessons, exams, achievements). Only continue if retrying did not help."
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
    Nunito_800ExtraBold,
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

  // Offline-first sync engine: foreground triggers + post-attempt hook.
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
      background: C.background,
      card: C.surface,
      text: C.navy,
      border: C.shadow,
      notification: C.coral,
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
          contentStyle: { backgroundColor: C.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="tutorial" />
        <Stack.Screen name="course/[courseId]" />
        <Stack.Screen name="lesson/[courseId]/[lessonId]" />
        <Stack.Screen name="exam/[examId]" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="game/[gameId]" />
        <Stack.Screen name="discover/[gameId]" />
        <Stack.Screen name="skybound/index" />
        <Stack.Screen name="skybound/play" />
        <Stack.Screen name="skybound/results" />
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
            <MarketProvider>
              <CareProvider>
                <ToastProvider>
                  <RootNavigator />
                </ToastProvider>
              </CareProvider>
            </MarketProvider>
          </AuthProvider>
        </AppStateProvider>
      </AudioProvider>
    </ThemeProvider>
  );
}
