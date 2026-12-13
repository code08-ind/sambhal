// Welcome (Designs/welcome). Still a simplified version: the full design (preview card, illustration)
// is built in MVP step 1. Leads to Create account or Log in.
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setLanguage } from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { Button, SegmentedControl, Text, useUi } from '@/ui';

const benefits = [
  'welcome.benefitScan',
  'welcome.benefitReminders',
  'welcome.benefitFamily',
] as const;

export function WelcomeScreen() {
  const { t, language } = useUi();

  const go = (path: '/sign-up' | '/log-in') => {
    usePrefs.getState().setOnboarded();
    router.push(path);
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-5 pb-10 pt-8">
        <View className="flex-row justify-end">
          <SegmentedControl
            label={t('welcome.language')}
            value={language}
            onChange={setLanguage}
            options={[
              { value: 'en', label: 'EN' },
              { value: 'hi', label: 'हिं' },
            ]}
          />
        </View>

        <View className="mt-8 rounded-lg bg-brand-end p-5">
          <Text variant="metricL" tone="on-brand" tabular>
            {t('status.daysLeft', { count: 723 })}
          </Text>
        </View>

        <Text accessibilityRole="header" variant="display" className="mt-8">
          {t('welcome.title')}
        </Text>
        <Text variant="body" tone="ink-600" className="mt-3">
          {t('welcome.body')}
        </Text>

        <View className="mt-6 gap-3">
          {benefits.map((key) => (
            <View key={key} className="flex-row items-center gap-3 rounded-md bg-surface p-4">
              <View className="h-2 w-2 rounded-pill bg-covered-dot" />
              <Text variant="bodyL" className="flex-1">
                {t(key)}
              </Text>
            </View>
          ))}
        </View>

        <View className="flex-1" />
        <View className="mt-8">
          <Button label={t('welcome.getStarted')} onPress={() => go('/sign-up')} block />
        </View>
        <View className="mt-2 flex-row flex-wrap items-center justify-center gap-1">
          <Text variant="body" tone="ink-600">
            {t('welcome.haveAccount')} ·
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => go('/log-in')}
            className="min-h-12 justify-center px-1"
          >
            <Text variant="body" weight="600" tone="brand-600">
              {t('welcome.logIn')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
