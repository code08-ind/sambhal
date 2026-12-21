// Email on Settings - Bill forwarding (prompt 5 in Designs/README.md; FR-CAP-6): turn it on, then the
// address with Copy, which email to send from, and a way to replace the address.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSession } from '@/auth/session';
import { ConfirmDialog } from '@/features/family/ConfirmDialog';
import { saveConsent } from '@/features/settings/account';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Card, Text, toast, useUi } from '@/ui';
import { Copy, Mail, RotateCw } from '@/ui/icons';
import { getEmailAddress } from './model';

export function EmailCard({ address }: { address: string | null }) {
  const { t } = useUi();
  const { palette } = useTheme();
  const sender = useSession((s) => s.session?.user.email ?? '');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run(work: () => Promise<boolean>, done?: () => void) {
    setBusy(true);
    setFailed(false);
    const ok = await work().catch(() => false);
    setBusy(false);
    if (ok) done?.();
    else setFailed(true);
  }
  const turnOn = () =>
    run(async () => (await saveConsent('email_ingest', true)) && (await getEmailAddress()));

  return (
    <Card className="gap-4">
      <View className="flex-row items-center gap-4">
        <View className="h-11 w-11 items-center justify-center rounded-pill bg-surface-2">
          <Mail size={22} color={palette.ink900} strokeWidth={1.75} />
        </View>
        <View className="flex-1">
          <Text variant="title">{t('forwarding.email')}</Text>
          <Text variant="body" tone="ink-600" selectable={address !== null}>
            {address ?? t('forwarding.emailOff')}
          </Text>
        </View>
      </View>
      <Text variant="body" tone="ink-600">
        {!address
          ? t('forwarding.emailPrivacy')
          : sender
            ? t('forwarding.emailFrom', { email: sender })
            : t('forwarding.needEmail')}
      </Text>
      {address && !sender ? (
        // Made with a phone number: no email of theirs to take bills from yet
        <Button
          label={t('signIn.addEmailTitle')}
          variant="secondary"
          size="M"
          onPress={() =>
            router.push({ pathname: '/settings/add-sign-in', params: { kind: 'email' } })
          }
        />
      ) : null}
      {failed && !asking ? (
        <Text variant="body" tone="expired-700" accessibilityRole="alert">
          {t('privacy.offline')}
        </Text>
      ) : null}
      {address ? (
        <View className="flex-row flex-wrap gap-2">
          <Button
            label={t('forwarding.copy')}
            size="M"
            icon={<Copy size={18} color={palette.onPrimary} />}
            onPress={() => {
              void Clipboard.setStringAsync(address);
              toast({ message: t('forwarding.copied') });
            }}
          />
          <Button
            label={t('forwarding.newAddress')}
            variant="ghost"
            size="M"
            onPress={() => setAsking(true)}
          />
        </View>
      ) : (
        <Button
          label={t('forwarding.turnOn')}
          size="M"
          loading={busy}
          onPress={() => void turnOn()}
        />
      )}
      {asking ? (
        <ConfirmDialog
          calm
          icon={RotateCw}
          title={t('forwarding.newAddress')}
          body={t('forwarding.newAddressBody')}
          action={t('forwarding.replace')}
          busy={busy}
          error={failed ? t('privacy.offline') : null}
          onClose={() => {
            setAsking(false);
            setFailed(false);
          }}
          onConfirm={() =>
            void run(
              () => getEmailAddress(true),
              () => setAsking(false),
            )
          }
        />
      ) : null}
    </Card>
  );
}
