// Welcome, the first screen: language choice (FR-AUTH-2), the website's headline and its demo of the
// four steps. Leads to Create account or Log in.
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setLanguage } from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { BillMark, Button, Rise, SegmentedControl, Text, useUi } from '@/ui';
import { Demo } from './Demo';

export function WelcomeScreen() {
  const { t, language } = useUi();

  const go = (path: '/sign-up' | '/log-in') => {
    usePrefs.getState().setOnboarded();
    router.push(path);
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-4 pb-6 pt-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2.5">
            <View className="h-10 w-10 items-center justify-center rounded-md bg-brand-end">
              <BillMark size={20} />
            </View>
            <Text variant="title">{t('app.name')}</Text>
          </View>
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

        <View className="mt-4 gap-5">
          <Rise>
            <Text accessibilityRole="header" variant="display">
              {`${t('welcome.headline')}\n`}
              <Text variant="display" tone="covered-600">
                {t('welcome.accent')}
              </Text>
            </Text>
          </Rise>
          <Rise order={2}>
            <Demo />
          </Rise>
        </View>

        <View className="min-h-8 flex-1" />
        <Button label={t('welcome.getStarted')} onPress={() => go('/sign-up')} block />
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
