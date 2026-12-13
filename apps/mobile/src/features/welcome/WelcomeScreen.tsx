import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Language } from '@sambhal/shared/i18n';
import { setLanguage } from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';

// Phase 0 placeholder for the Welcome screen (Designs/welcome). It proves that tokens, NativeWind,
// both languages and both themes work on a phone; the real screen is built in MVP step 1.

const benefits = [
  'welcome.benefitScan',
  'welcome.benefitReminders',
  'welcome.benefitFamily',
] as const;

export function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const language = (i18n.language === 'hi' ? 'hi' : 'en') satisfies Language;
  const hindi = language === 'hi';
  // Section 3.3: no negative tracking on Devanagari, and 4 more points of line height (below).
  // Inter and Noto Sans Devanagari are bundled with the UI kit in Phase 1; until then the system font is used.
  const font = hindi ? 'tracking-normal' : '';

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-5 pb-10 pt-8">
        <View className="flex-row justify-end">
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('welcome.language')}
            className="flex-row rounded-pill bg-surface p-1"
          >
            {(['en', 'hi'] as const).map((lang) => {
              const selected = language === lang;
              return (
                <Pressable
                  key={lang}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={lang === 'en' ? 'English' : 'हिन्दी'}
                  onPress={() => setLanguage(lang)}
                  className={`min-h-11 min-w-14 items-center justify-center rounded-pill px-4 ${selected ? 'bg-primary' : ''}`}
                >
                  <Text className={`text-label ${selected ? 'text-on-primary' : 'text-ink-600'}`}>
                    {lang === 'en' ? 'EN' : 'हिं'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View className="mt-8 rounded-lg bg-brand-end p-5">
          <Text className={`text-metric-l text-on-brand ${font}`}>
            {t('status.daysLeft', { count: 723 })}
          </Text>
        </View>

        <Text
          accessibilityRole="header"
          className={`mt-8 text-display text-ink-900 ${font} ${hindi ? 'leading-[44px]' : ''}`}
        >
          {t('welcome.title')}
        </Text>
        <Text className={`mt-3 text-body text-ink-600 ${font} ${hindi ? 'leading-[28px]' : ''}`}>
          {t('welcome.body')}
        </Text>

        <View className="mt-6 gap-3">
          {benefits.map((key) => (
            <View key={key} className="flex-row items-center gap-3 rounded-md bg-surface p-4">
              <View className="h-2 w-2 rounded-pill bg-covered-dot" />
              <Text className={`text-body-l text-ink-900 ${font}`}>{t(key)}</Text>
            </View>
          ))}
        </View>

        <View className="flex-1" />

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            usePrefs.getState().setOnboarded();
            router.replace('/home');
          }}
          className="mt-8 min-h-14 items-center justify-center rounded-pill bg-primary px-6 active:opacity-90"
        >
          <Text className={`text-body-l font-semibold text-on-primary ${font}`}>
            {t('welcome.getStarted')}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
