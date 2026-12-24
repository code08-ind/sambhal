// Allow notifications, step 4 of 4 (Designs/Allow notifications, FR-AUTH-5). Explains reminders first,
// then shows the system prompt only if the user taps Allow. Every way out ends onboarding.
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { askForNotifications } from '@/notifications/permission';
import { usePrefs } from '@/prefs/store';
import { Button, Text, useUi } from '@/ui';
import { finishSetup } from './finish';
import { OnboardingHeader } from './OnboardingHeader';

const examples = [
  { key: 'onboarding.notifyExampleReturn', dot: 'bg-expired-dot' },
  { key: 'onboarding.notifyExampleInsurance', dot: 'bg-expiring-dot' },
  { key: 'onboarding.notifyExampleWarranty', dot: 'bg-expiring-dot' },
] as const;

export function AllowNotificationsScreen() {
  const { t } = useUi();
  const [asking, setAsking] = useState(false);

  async function allow() {
    setAsking(true);
    await askForNotifications(t('onboarding.channelReminders'));
    usePrefs.getState().setNotificationsAsked();
    finishSetup();
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-4 pb-6">
        <OnboardingHeader step={4} onSkip={finishSetup} />
        <Image
          accessibilityIgnoresInvertColors
          source={require('../../../assets/onboarding/reminders.jpg')}
          accessibilityLabel={t('onboarding.notifyIllustration')}
          resizeMode="cover"
          // Not classes: in the web preview the picture's own size would win over them
          style={{ width: '100%', height: 176, marginTop: 16, borderRadius: 24 }}
        />
        <Text accessibilityRole="header" variant="display" className="mt-6">
          {t('onboarding.notifyTitle')}
        </Text>

        <View className="mt-5 gap-3">
          {examples.map(({ key, dot }) => (
            <View
              key={key}
              className="flex-row items-center gap-3 rounded-pill bg-surface px-4 py-4"
            >
              <View className={`h-2.5 w-2.5 rounded-pill ${dot}`} />
              <Text variant="body" weight="500" className="flex-1">
                {t(key)}
              </Text>
            </View>
          ))}
        </View>
        <Text variant="caption" tone="ink-600" className="mt-4 text-center">
          {t('onboarding.notifyQuiet').replace(/(\d) (am|pm)/g, '$1\u00a0$2')}
        </Text>

        <View className="min-h-8 flex-1" />
        <Button
          label={t('onboarding.notifyAllow')}
          onPress={() => void allow()}
          loading={asking}
          block
        />
        <Pressable
          accessibilityRole="button"
          onPress={finishSetup}
          disabled={asking}
          className="mt-2 min-h-12 items-center justify-center"
        >
          <Text variant="bodyL" weight="600" tone="ink-600">
            {t('onboarding.notifyLater')}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
