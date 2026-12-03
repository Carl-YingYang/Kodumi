import { useFonts } from 'expo-font';
import { Stack, DefaultTheme, ThemeProvider } from 'expo-router';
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

import { COLORS } from '@/constants/theme';
import { AppStateProvider, useAppState } from '@/state/AppStateProvider';
import { AudioProvider } from '@/features/audio/AudioProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { NeoButton } from '@/components/ui/NeoButton';
import { NeoCard } from '@/components/ui/primitives';

SplashScreen.preventAutoHideAsync();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: COLORS.primary,
    background: COLORS.background,
    card: COLORS.surface,
    text: COLORS.navy,
    border: COLORS.shadow,
    notification: COLORS.coral,
  },
};

function InitErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', padding: 24 }}>
      <NeoCard>
        <Text style={{ fontFamily: 'Nunito_800ExtraBold', fontSize: 20, color: COLORS.navy }}>
          Something went wrong
        </Text>
        <Text style={{ fontFamily: 'Nunito_400Regular', fontSize: 14, color: COLORS.textMuted, marginTop: 8 }}>
          Local progress data could not be opened. Resetting it will erase progress but restore the app.
        </Text>
        <Text style={{ fontFamily: 'JetBrainsMono_400Regular', fontSize: 11, color: COLORS.textFaint, marginTop: 8 }}>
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

  useEffect(() => {
    if (fontsLoaded && ready) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, ready]);

  if (error) {
    return <InitErrorView message={error} onRetry={() => actions.retryInit()} />;
  }

  if (!fontsLoaded || !ready) {
    // The native splash screen stays visible until fonts and database are ready.
    return null;
  }

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="course/[courseId]" />
        <Stack.Screen name="lesson/[courseId]/[lessonId]" />
        <Stack.Screen name="exam/[examId]" />
        <Stack.Screen name="settings" />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AudioProvider>
      <AppStateProvider>
        <ToastProvider>
          <RootNavigator />
        </ToastProvider>
      </AppStateProvider>
    </AudioProvider>
  );
}
