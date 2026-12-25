import '../global.css';
import { CaptchaHost } from '@/auth/captcha';
import '@/lib/i18n';

import { AnekDevanagari_600SemiBold } from '@expo-google-fonts/anek-devanagari/600SemiBold';
import { AnekLatin_600SemiBold } from '@expo-google-fonts/anek-latin/600SemiBold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { NotoSansDevanagari_400Regular } from '@expo-google-fonts/noto-sans-devanagari/400Regular';
import { NotoSansDevanagari_500Medium } from '@expo-google-fonts/noto-sans-devanagari/500Medium';
import { NotoSansDevanagari_600SemiBold } from '@expo-google-fonts/noto-sans-devanagari/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationTheme } from 'expo-router';
import { useMemo } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ApproveHost } from '@/features/private/ApproveHost';
import { OffHost } from '@/features/private/OffHost';
import { claimPhone } from '@/auth/account';
import { startSessionListener } from '@/auth/session';
import { db } from '@/db/client';
import { DatabaseGate } from '@/db/DatabaseGate';
import { CaptureHost } from '@/features/capture/CaptureHost';
import { ForwardingHost } from '@/features/forwarding/ForwardingHost';
import { deleteMadeFiles } from '@/features/capture/native';
import { startMonitoring } from '@/lib/monitoring';
import { retryForget } from '@/notifications/push';
import { notificationsSupported } from '@/notifications/native';
import { ReminderHost } from '@/reminders/ReminderHost';
import { AppLockGate } from '@/features/settings/AppLockGate';
import { UpdateHost } from '@/features/update/UpdateHost';
import { greetAtStart, GreetingHost } from '@/features/welcome/Greeting';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { LoadingScreen } from '@/ui/Loader';

startMonitoring();
greetAtStart();
deleteMadeFiles(24 * 60 * 60_000);
startSessionListener((userId) => claimPhone(db, userId));
void retryForget().catch(() => undefined);

/** Expo Router shows this instead of the app when a screen crashes */
export { CrashScreen as ErrorBoundary } from '@/features/shell/CrashScreen';

function ThemedStack() {
  const { name, palette } = useTheme();
  const still = useReducedMotion();
  // Navigation paints screen backgrounds from its own theme (light grey by default), which showed
  // through in dark mode: give it the app's colours
  const navTheme = useMemo(() => {
    const base = name === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: palette.canvas,
        card: palette.surface,
        text: palette.ink900,
        border: palette.line,
        primary: palette.brand600,
      },
    };
  }, [name, palette]);
  return (
    <NavigationTheme value={navTheme}>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <NavigationBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: still ? 'none' : 'ios_from_right',
        }}
      >
        {/* Nobody walks here: it is where the app starts, and where signing out ends */}
        <Stack.Screen name="welcome" options={{ animation: 'none' }} />
      </Stack>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  // Bundled with the app, so this is a local load (06_DESIGN_DOC.md section 3.1)
  const [fontsLoaded] = useFonts({
    AnekDevanagari_600SemiBold,
    AnekLatin_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    NotoSansDevanagari_400Regular,
    NotoSansDevanagari_500Medium,
    NotoSansDevanagari_600SemiBold,
  });
  if (!fontsLoaded) return <LoadingScreen />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <DatabaseGate>
            <ThemedStack />
            <CaptureHost />
            <ForwardingHost />
            {/* Phone notifications only: the web preview has none */}
            {notificationsSupported ? <ReminderHost /> : null}
            <UpdateHost />
            {/* A new phone of the same person asking for the key to extra-private things */}
            <ApproveHost />
            {/* A thing the server says is no longer private: did the person do that? */}
            <OffHost />
            <AppLockGate />
            {/* Logo and tagline on the way in, and at start before the lock asks */}
            <GreetingHost />
            {/* "Are you a person?", over the log-in screens only when it has something to ask */}
            <CaptchaHost />
          </DatabaseGate>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
