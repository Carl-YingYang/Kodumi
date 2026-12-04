import { useFonts } from 'expo-font';
import { Stack, DefaultTheme, ThemeProvider as ExpoThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import { JetBrainsMono_400Regular, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';

import { AppStateProvider, useAppState } from '@/state/AppStateProvider';
import { AudioProvider } from '@/features/audio/AudioProvider';
import { ThemeProvider, useTheme } from '@/state/ThemeProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/primitives';

SplashScreen.preventAutoHideAsync();

function InitErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { colors: C } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: C.background, justifyContent: 'center', padding: 24 }}>
      <NeoCard>
        <Text style={{ fontFamily: 'Nunito_800ExtraBold', fontSize: 20, color: C.navy }}>
          Something went wrong
        </Text>
        <Text style={{ fontFamily: 'Nunito_400Regular', fontSize: 14, color: C.textMuted, marginTop: 8 }}>
          Local progress data could not be opened. Resetting it will erase progress but restore the app.
        </Text>
        <Text style={{ fontFamily: 'JetBrainsMono_400Regular', fontSize: 11, color: C.textFaint, marginTop: 8 }}>
          {message}
        </Text>
        <NeoButton label="Reset local data" icon="refresh" onPress={onRetry} style={{ marginTop: 16 }} />
      </NeoCard>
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
    return <InitErrorView message={error} onRetry={() => actions.retryInit()} />;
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
      </Stack>
    </ExpoThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AudioProvider>
        <AppStateProvider>
          <ToastProvider>
            <RootNavigator />
          </ToastProvider>
        </AppStateProvider>
      </AudioProvider>
    </ThemeProvider>
  );
}
