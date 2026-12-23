import { type ReactNode, useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { report } from '@/lib/monitoring';
import { useDeviceMigrations } from './client';

/** Waits for the device database to be ready (migrations applied) before showing the app */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const { success, error } = useDeviceMigrations();
  useEffect(() => {
    if (error) report(error, 'device database');
  }, [error]);
  if (error) {
    // Shown only if a migration fails, which would be a bug: keep it plain and readable in both languages
    return (
      <View className="flex-1 items-center justify-center bg-canvas px-4">
        <Text className="text-body text-ink-900">
          Sambhal could not open its data. Please restart the app.
        </Text>
        <Text className="mt-2 text-body text-ink-900">
          संभाल अपना डेटा नहीं खोल पाया। कृपया ऐप फिर से खोलें।
        </Text>
      </View>
    );
  }
  if (!success) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas">
        <ActivityIndicator accessibilityLabel="Loading" />
      </View>
    );
  }
  return children;
}
