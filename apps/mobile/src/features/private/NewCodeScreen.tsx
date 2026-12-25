// Settings > Privacy > Make a new recovery code, on a phone that has the key: first a code by email or
// SMS, as the server takes a new recovery code only from somebody who has just signed in; then the same
// two screens as the first time (CodeScreens). The key itself stays the same.
import { captchaToken } from '@/auth/captcha';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AuthErrorKey, requestCode } from '@/auth/emailCode';
import { formatPhone, requestPhoneCode } from '@/auth/phoneCode';
import { useSession } from '@/auth/session';
import { type CodeTarget, VerifyScreen } from '@/features/auth/VerifyScreen';
import { goBack } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { Button, Card, IconButton, Text, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { usePrivateKey } from './key';

/** Where this account's sign-in codes go */
function useTarget(): CodeTarget | null {
  const user = useSession((s) => s.session?.user);
  if (user?.email) return { kind: 'email', value: user.email };
  return user?.phone ? { kind: 'phone', value: user.phone } : null;
}

export function NewCodeScreen() {
  const { t, language } = useUi();
  const target = useTarget();
  const hasKey = usePrivateKey((s) => s.key !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  if (!target || !hasKey) return <Redirect href="/settings/privacy" />;

  async function send() {
    if (!target) return;
    setBusy(true);
    setError(null);
    const options = { createUser: false, language, captcha: captchaToken };
    const sent =
      target.kind === 'phone'
        ? await requestPhoneCode(supabase, target.value, options)
        : await requestCode(supabase, target.value, options);
    setBusy(false);
    if (sent.ok) router.push('/private/verify');
    else setError(sent.error);
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        <View className="flex-row items-center gap-4 pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
          <Text accessibilityRole="header" variant="headline" className="flex-1">
            {t('private.newCode')}
          </Text>
        </View>
        <Text variant="body">
          {t('private.newCodeSend', {
            where: target.kind === 'phone' ? formatPhone(target.value) : target.value,
          })}
        </Text>
        <Card className="bg-surface-2">
          <Text variant="body">{t('private.newCodeNote')}</Text>
        </Card>
        {error ? (
          <Text variant="body" tone="expired-700" accessibilityRole="alert">
            {t(`auth.${error}`)}
          </Text>
        ) : null}
        <Button
          label={t('private.newCodeSendIt')}
          block
          loading={busy}
          onPress={() => void send()}
        />
        <Button label={t('private.notNow')} variant="ghost" block onPress={() => goBack()} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function NewCodeVerifyScreen() {
  const target = useTarget();
  return target ? (
    <VerifyScreen target={target} mode="renew" />
  ) : (
    <Redirect href="/settings/privacy" />
  );
}
