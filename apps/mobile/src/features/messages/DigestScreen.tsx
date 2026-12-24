// Settings - Monthly summary (Designs/Settings - Monthly summary; FR-REM-6)
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { PaidOnly } from '@/features/plans/PaidOnly';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Chip, ChipRow, SwitchRow, Text, toast, useUi } from '@/ui';
import { Check } from '@/ui/icons';
import { sendSample } from './model';
import { MessagePage } from './parts';

export function DigestScreen() {
  const { t, language } = useUi();
  const { palette } = useTheme();
  const [busy, setBusy] = useState(false);

  async function sample() {
    setBusy(true);
    const how = await sendSample().catch(() => 'failed' as const);
    setBusy(false);
    toast({
      message: t(
        {
          sent: 'messages.sampleSent',
          wait: 'messages.sampleWait',
          failed: 'messages.offline',
        }[how],
      ),
    });
  }

  return (
    <MessagePage title={t('messages.digestTitle')}>
      {(s, save) =>
        s.email.paid_only ? (
          <PaidOnly title={t('messages.paid')} body={t('messages.paidDigest')} />
        ) : // An account made with a phone number has no email to send to until one is added
        !s.email.address ? (
          <Card className="gap-4">
            <Text variant="body">{t('messages.needEmail')}</Text>
            <Button
              label={t('signIn.addEmailTitle')}
              size="M"
              onPress={() =>
                router.push({ pathname: '/settings/add-sign-in', params: { kind: 'email' } })
              }
            />
          </Card>
        ) : (
          <>
            <Card className="py-1">
              <SwitchRow
                label={t('messages.digestOn')}
                hint={t('messages.digestOnHint')}
                value={s.digest_on}
                // The email starts in the app's language; it can be changed below
                onChange={(digest_on) =>
                  save(digest_on ? { digest_on, digest_language: language } : { digest_on })
                }
              />
            </Card>
            <Card className="gap-1">
              <Text variant="label" tone="ink-600">
                {t('messages.sendTo')}
              </Text>
              <Text variant="bodyL">{s.email.address}</Text>
              <Text variant="caption" tone="ink-600">
                {t('messages.sendToHint')}
              </Text>
            </Card>
            <Card className="gap-3">
              <Text accessibilityRole="header" variant="headline">
                {t('messages.inside')}
              </Text>
              {(['in1', 'in2', 'in3'] as const).map((key) => (
                <View key={key} className="flex-row items-center gap-3">
                  <Check size={18} color={palette.covered600} />
                  <Text variant="body" className="flex-1">
                    {t(`messages.${key}`)}
                  </Text>
                </View>
              ))}
            </Card>
            <Card className="gap-3">
              <Text accessibilityRole="header" variant="headline">
                {t('messages.language')}
              </Text>
              <ChipRow>
                {(['en', 'hi'] as const).map((l) => (
                  <Chip
                    key={l}
                    role="radio"
                    label={l === 'en' ? 'English' : 'हिंदी'}
                    selected={s.digest_language === l}
                    onPress={() => save({ digest_language: l })}
                  />
                ))}
              </ChipRow>
            </Card>
            <Button
              label={t('messages.sample')}
              variant="ghost"
              loading={busy}
              onPress={() => void sample()}
            />
            <Text variant="caption" tone="ink-600" className="text-center">
              {t('messages.stopNote')}
            </Text>
          </>
        )
      }
    </MessagePage>
  );
}
