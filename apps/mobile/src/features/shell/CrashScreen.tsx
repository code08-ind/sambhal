// Shown instead of the app when a screen crashes. It stands outside everything else (theme, database,
// app lock), so it brings its own theme and shows nothing of the user's.
import { type ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { report } from '@/lib/monitoring';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';

export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useUi();
  useEffect(() => report(error, 'screen'), [error]);
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SafeAreaView className="flex-1">
          <View className="flex-1 justify-center gap-4 px-5">
            <Text accessibilityRole="header" variant="title">
              {t('crash.title')}
            </Text>
            <Text variant="bodyL" tone="ink-600">
              {t('crash.body')}
            </Text>
            <Button label={t('crash.again')} onPress={() => void retry()} block />
          </View>
        </SafeAreaView>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
