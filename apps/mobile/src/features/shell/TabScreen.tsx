import { router } from 'expo-router';
import { Settings } from '@/ui/icons';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, ScreenHeader, useUi } from '@/ui';

/** Layout shared by the four tabs: 20 dp sides, room for the floating tab bar (section 4.1) */
export function TabScreen({
  title,
  actions,
  children,
}: {
  title: string;
  /** Header buttons; Settings when not given */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useUi();
  return (
    <SafeAreaView edges={['top']} className="flex-1">
      <ScrollView contentContainerClassName="px-5" contentContainerStyle={{ paddingBottom: 104 }}>
        <ScreenHeader
          title={title}
          actions={
            actions ?? (
              <IconButton
                icon={Settings}
                label={t('settings.open')}
                onPress={() => router.push('/settings')}
              />
            )
          }
        />
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
