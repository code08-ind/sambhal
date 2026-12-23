// Privacy and consents (Designs/Privacy and consents; FR-SET-1): each consent on its own switch,
// saved to the server as a new row (history kept); export; delete account.
import { goBack } from '@/lib/nav';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LegalLinks } from '@/features/auth/LegalLinks';
import { usePrivateKey } from '@/features/private/key';
import { usePrefs } from '@/prefs/store';
import { useTheme } from '@/theme/ThemeProvider';
import { Card, IconButton, SwitchRow, Text, toast, useUi } from '@/ui';
import { ArrowLeft, ChevronRight } from '@/ui/icons';
import { consentPurposes, loadConsents, saveConsent } from './account';
import { DeleteAccountDialog } from './DeleteAccountDialog';

export function PrivacyScreen() {
  const { t } = useUi();
  const { palette } = useTheme();
  const consents = usePrefs((s) => s.consents);
  const hasKey = usePrivateKey((s) => s.key !== null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    void loadConsents();
  }, []);

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="title" className="flex-1">
            {t('privacy.title')}
          </Text>
        </View>
        <Text variant="body" tone="ink-600">
          {t('privacy.intro')}
        </Text>
        {consentPurposes.map((p) => (
          <Card key={p}>
            <SwitchRow
              label={t(`privacy.${p}`)}
              hint={t(`privacy.${p}Hint`)}
              value={consents[p] === true}
              onChange={async (v) => {
                if (!(await saveConsent(p, v)))
                  toast({ message: t('privacy.offline'), problem: true });
              }}
            />
          </Card>
        ))}
        <LegalLinks />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings/export')}
          className="min-h-16 flex-row items-center rounded-lg bg-surface px-5"
        >
          <Text variant="bodyL" weight="600" className="flex-1">
            {t('privacy.export')}
          </Text>
          <ChevronRight size={20} color={palette.ink600} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/private')}
          className="min-h-16 flex-row items-center rounded-lg bg-surface px-5 py-4"
        >
          <View className="flex-1 gap-1">
            <Text variant="bodyL" weight="600">
              {t('private.listTitle')}
            </Text>
            <Text variant="body" tone="ink-600">
              {t('private.listRowHint')}
            </Text>
          </View>
          <ChevronRight size={20} color={palette.ink600} />
        </Pressable>
        {hasKey ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/private/new-code')}
            className="min-h-16 flex-row items-center rounded-lg bg-surface px-5 py-4"
          >
            <View className="flex-1 gap-1">
              <Text variant="bodyL" weight="600">
                {t('private.newCode')}
              </Text>
              <Text variant="body" tone="ink-600">
                {t('private.newCodeHint')}
              </Text>
            </View>
            <ChevronRight size={20} color={palette.ink600} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('privacy.delete')}. ${t('privacy.deleteHint')}`}
          onPress={() => setDeleting(true)}
          className="min-h-16 justify-center gap-1 rounded-lg bg-expired-50 px-5 py-4"
        >
          <Text variant="bodyL" weight="600" tone="expired-700">
            {t('privacy.delete')}
          </Text>
          <Text variant="body" tone="expired-700">
            {t('privacy.deleteHint')}
          </Text>
        </Pressable>
      </ScrollView>
      {deleting ? <DeleteAccountDialog onClose={() => setDeleting(false)} /> : null}
    </SafeAreaView>
  );
}
