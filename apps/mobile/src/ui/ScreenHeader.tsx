import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from './Text';

/** Large left-aligned title with up to two round icon buttons on the right (section 5.1) */
export function ScreenHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between gap-3 pb-4 pt-4">
      <Text accessibilityRole="header" variant="display" className="flex-1">
        {title}
      </Text>
      {actions ? <View className="flex-row gap-2">{actions}</View> : null}
    </View>
  );
}
