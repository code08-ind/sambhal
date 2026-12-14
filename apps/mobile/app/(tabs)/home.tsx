import { router } from 'expo-router';
import { View } from 'react-native';
import { TabScreen } from '@/features/shell/TabScreen';
import { Button, EmptyState, useUi } from '@/ui';

// Phase 1 shell. The real Home (Designs/home) is built in MVP step 5; until then it links to
// Renewals (MVP step 4).
export default function Home() {
  const { t } = useUi();
  return (
    <TabScreen title={t('home.title')}>
      <EmptyState title={t('home.emptyTitle')} actionLabel={t('home.getStarted')} />
      <View className="mt-6">
        <Button
          label={t('home.renewals')}
          variant="tonal"
          block
          onPress={() => router.push('/renewals')}
        />
      </View>
    </TabScreen>
  );
}
