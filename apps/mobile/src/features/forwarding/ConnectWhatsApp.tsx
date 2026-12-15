// Connect WhatsApp (prompt 3 in Designs/README.md): what happens, then WhatsApp opens with a code
// typed in. Connecting turns on the bill forwarding consent (FR-SET-1). Shown inside a bottom sheet.
import { useState } from 'react';
import { View } from 'react-native';
import { saveConsent } from '@/features/settings/account';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Text, useUi } from '@/ui';
import { Lock } from '@/ui/icons';
import { connectWhatsApp } from './model';

export function ConnectWhatsApp({ onDone }: { onDone: () => void }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function connect() {
    setBusy(true);
    setFailed(false);
    const ok = (await saveConsent('email_ingest', true)) && (await connectWhatsApp());
    setBusy(false);
    if (ok) onDone();
    else setFailed(true);
  }

  return (
    <View className="gap-5 pt-2">
      <View className="gap-4">
        {(['step1', 'step2', 'step3'] as const).map((key, i) => (
          <View key={key} className="flex-row items-center gap-4">
            <View className="h-9 w-9 items-center justify-center rounded-pill bg-brand-50">
              <Text variant="label" weight="600" tone="brand-700">
                {String(i + 1)}
              </Text>
            </View>
            <Text variant="bodyL" className="flex-1">
              {t(`forwarding.${key}`)}
            </Text>
          </View>
        ))}
      </View>
      <View className="flex-row items-start gap-3 rounded-lg bg-surface-2 p-4">
        <Lock size={20} color={palette.ink600} />
        <Text variant="body" tone="ink-600" className="flex-1">
          {t('forwarding.privacy')}
        </Text>
      </View>
      {failed ? (
        <Text variant="body" tone="expired-700" accessibilityRole="alert">
          {t('forwarding.connectFailed')}
        </Text>
      ) : null}
      <View className="gap-2">
        <Button
          label={t('forwarding.connectTitle')}
          block
          loading={busy}
          onPress={() => void connect()}
        />
        <Button label={t('forwarding.notNow')} variant="ghost" block onPress={onDone} />
      </View>
    </View>
  );
}
