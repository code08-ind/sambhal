import { router } from 'expo-router';
import { Bell, ChevronLeft, ChevronRight } from '@/ui/icons';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { setLanguage } from '@/lib/i18n';
import { requestProfilePush } from '@/prefs/profile';
import { type ThemeChoice, type UiMode, usePrefs } from '@/prefs/store';
import { useSession } from '@/auth/session';
import { useTheme } from '@/theme/ThemeProvider';
import { IconButton, ScreenHeader, SegmentedControl, Text, useUi } from '@/ui';
import { SignOutSection } from './SignOutSection';

/**
 * Language, mode and theme (Designs/settings, first three rows). Each change applies at once,
 * in any combination (06_DESIGN_DOC.md section 3.5). The rest of Settings comes in MVP step 6.
 */
export function DisplaySettings() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const { theme, uiMode, setTheme, setUiMode } = usePrefs();
  const signedIn = useSession((s) => s.session !== null);
  // Signed in: also save to the profile, so the choice follows the account to other phones
  const andSave =
    <T,>(change: (value: T) => void) =>
    (value: T) => {
      change(value);
      if (signedIn) requestProfilePush();
    };

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="px-5 pb-10">
        <View className="pt-4">
          <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => router.back()} />
        </View>
        <ScreenHeader title={t('settings.title')} />

        <View className="gap-8">
          <View className="gap-3">
            <Text variant="title">{t('settings.language')}</Text>
            <SegmentedControl
              label={t('settings.language')}
              value={language}
              onChange={andSave(setLanguage)}
              options={[
                { value: 'en', label: 'English' },
                { value: 'hi', label: 'हिंदी' },
              ]}
            />
          </View>

          <View className="gap-3">
            <Text variant="title">{t('settings.mode')}</Text>
            <SegmentedControl<UiMode>
              label={t('settings.mode')}
              value={uiMode}
              onChange={andSave(setUiMode)}
              options={[
                { value: 'standard', label: t('settings.modeStandard') },
                { value: 'simple', label: t('settings.modeSimple') },
              ]}
            />
          </View>

          <View className="gap-3">
            <Text variant="title">{t('settings.theme')}</Text>
            <SegmentedControl<ThemeChoice>
              label={t('settings.theme')}
              value={theme}
              onChange={andSave(setTheme)}
              options={[
                { value: 'system', label: t('settings.themeSystem') },
                { value: 'light', label: t('settings.themeLight') },
                { value: 'dark', label: t('settings.themeDark') },
                { value: 'highContrast', label: t('settings.themeHighContrast') },
              ]}
            />
            <Text variant="caption" tone="ink-600">
              {t('settings.highContrastHint')}
            </Text>
          </View>

          {signedIn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('settings.reminders')}. ${t('settings.remindersHint')}`}
              onPress={() => router.push('/settings/reminders')}
              className="min-h-16 flex-row items-center gap-4 rounded-lg bg-surface px-5 py-4"
            >
              <Bell size={24} color={palette.ink900} strokeWidth={1.75} />
              <View className="flex-1">
                <Text variant="bodyL">{t('settings.reminders')}</Text>
                <Text variant="body" tone="ink-600">
                  {t('settings.remindersHint')}
                </Text>
              </View>
              <ChevronRight size={20} color={palette.ink600} />
            </Pressable>
          ) : null}

          {signedIn ? <SignOutSection /> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
