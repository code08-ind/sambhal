// The terms and the privacy policy on the website, in the app's language. Nothing until the website has
// an address (EXPO_PUBLIC_SITE_URL).
import { Linking, Pressable, View } from 'react-native';
import { config } from '@/lib/config';
import { Text, useUi } from '@/ui';

export function LegalLinks() {
  const { t, language } = useUi();
  if (!config.siteUrl) return null;
  const link = (page: 'terms' | 'privacy', label: string) => (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        void Linking.openURL(`${config.siteUrl}${language === 'hi' ? '/hi' : ''}/${page}`).catch(
          () => undefined,
        )
      }
      className="min-h-12 justify-center px-2"
    >
      <Text variant="label" weight="600" tone="brand-700">
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View className="flex-row flex-wrap justify-center gap-x-4">
      {link('terms', t('auth.terms'))}
      {link('privacy', t('auth.privacyPolicy'))}
    </View>
  );
}
