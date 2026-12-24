// Your name, step 1 of 4. Until this is asked, a new account is named after its email address, which
// nobody wants to be greeted by. The profile may not be on the phone yet, so the name waits in prefs
// (see prefs/profile.ts).
import { isRealName } from '@sambhal/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '@/auth/session';
import { usePrefs } from '@/prefs/store';
import { Button, Text, TextField, useUi } from '@/ui';
import { OnboardingHeader } from './OnboardingHeader';

export function YourNameScreen() {
  const { t } = useUi();
  const [name, setName] = useState(() => {
    // Google says what they are called; an email code doesn't
    const known: unknown = useSession.getState().session?.user.user_metadata?.['name'];
    return (
      usePrefs.getState().givenName ?? (typeof known === 'string' && isRealName(known) ? known : '')
    );
  });
  const [error, setError] = useState<string | null>(null);
  const next = () => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!isRealName(clean)) return setError(t('settings.nameError'));
    usePrefs.getState().setGivenName(clean);
    router.push('/onboarding/mode');
  };
  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-4 pb-6" keyboardShouldPersistTaps="handled">
        <OnboardingHeader step={1} />
        <Text accessibilityRole="header" variant="display" className="mt-6">
          {t('onboarding.nameTitle')}
        </Text>
        <Text variant="body" tone="ink-600" className="mb-6 mt-2">
          {t('onboarding.nameBody')}
        </Text>
        <TextField
          label={t('settings.yourName')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError(null);
          }}
          maxLength={80}
          autoComplete="name"
          autoCapitalize="words"
          autoFocus
          returnKeyType="next"
          error={error}
          onSubmitEditing={next}
        />
        <View className="min-h-8 flex-1" />
        <Button label={t('onboarding.continue')} onPress={next} block />
      </ScrollView>
    </SafeAreaView>
  );
}
