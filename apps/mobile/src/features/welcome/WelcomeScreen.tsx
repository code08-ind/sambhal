// Welcome (Designs/Welcome): language choice (FR-AUTH-2), illustration card, three benefits.
// Leads to Create account or Log in.
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setLanguage } from '@/lib/i18n';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, CoverageBars, SegmentedControl, Text, useUi } from '@/ui';
import { Bell, type LucideIcon, ScanLine, Users } from '@/ui/icons';

const benefits: readonly { key: string; icon: LucideIcon }[] = [
  { key: 'welcome.benefitScan', icon: ScanLine },
  { key: 'welcome.benefitReminders', icon: Bell },
  { key: 'welcome.benefitFamily', icon: Users },
];

/** The example from the designs: the LG washing machine, 723 of 730 days left */
const EXAMPLE_DAYS = 723;

function IllustrationCard() {
  const { t } = useUi();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('welcome.illustration')}
      className="overflow-hidden rounded-xl bg-brand-end"
    >
      <Image
        accessibilityIgnoresInvertColors
        source={require('../../../assets/onboarding/welcome.jpg')}
        resizeMode="cover"
        // Not classes: in the web preview the picture's own size would win over them
        style={{ width: '100%', height: 208 }}
      />
      <View className="absolute bottom-3 left-3 right-3 flex-row items-center gap-3 rounded-pill bg-surface py-2.5 pl-4 pr-3">
        <View className="h-2.5 w-2.5 rounded-pill bg-covered-dot" />
        <Text variant="label" weight="600" tabular className="flex-1">
          {t('status.daysLeft', { count: EXAMPLE_DAYS })}
        </Text>
        <CoverageBars
          share={EXAMPLE_DAYS / 730}
          status="covered"
          size="mini"
          accessibilityLabel=""
        />
      </View>
    </View>
  );
}

export function WelcomeScreen() {
  const { t, language } = useUi();
  const { name, palette } = useTheme();

  const go = (path: '/sign-up' | '/log-in') => {
    usePrefs.getState().setOnboarded();
    router.push(path);
  };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-5 pb-6 pt-4">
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

        <View className="mt-8">
          <IllustrationCard />
        </View>

        <Text accessibilityRole="header" variant="display" className="mt-6">
          {t('welcome.title')}
        </Text>
        <Text variant="body" tone="ink-600" className="mt-3">
          {t('welcome.body')}
        </Text>

        <View className="mt-5 gap-3">
          {benefits.map(({ key, icon: Icon }) => (
            <View key={key} className="flex-row items-center gap-4">
              <View className="h-9 w-9 items-center justify-center rounded-pill bg-brand-50">
                <Icon
                  size={18}
                  color={name === 'dark' ? palette.brand600 : palette.brand700}
                  strokeWidth={1.75}
                />
              </View>
              <Text variant="bodyL" className="flex-1">
                {t(key)}
              </Text>
            </View>
          ))}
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
