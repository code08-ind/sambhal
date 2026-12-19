// Enter the code (Designs/verify_email). Six boxes drawn over one hidden number field, so the phone's
// own keyboard, iOS code autofill and screen readers all work.
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AuthErrorKey, requestCode, verifyCode } from '@/auth/emailCode';
import { recordSignUpNotice } from '@/features/settings/account';
import { goBack, resetTo } from '@/lib/nav';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';
import { Button, IconButton, Text, useUi } from '@/ui';
import { ChevronLeft } from '@/ui/icons';
import type { EmailMode } from './EmailEntryScreen';

export const RESEND_AFTER_S = 60;
const LENGTH = 6;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function VerifyScreen({ email, mode }: { email: string; mode: EmailMode }) {
  const { t, language } = useUi();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_AFTER_S);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function verify(value = code) {
    if (value.length !== LENGTH || busy) return;
    setBusy(true);
    setError(null);
    const result = await verifyCode(supabase, email, value);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setCode('');
      return;
    }
    const prefs = usePrefs.getState();
    if (mode === 'signUp') {
      // Proof of the notice they agreed to; never in the way of getting in
      void recordSignUpNotice();
      // New account: set it up (Choose mode, What do you own, Allow notifications)
      prefs.setSetupDone(false);
      resetTo('/onboarding/mode');
    } else {
      // Returning: take mode and theme from the account once its profile has synced
      prefs.setSetupDone(true);
      prefs.setProfileSync('pull');
      resetTo('/home');
    }
  }

  async function resend() {
    setNotice(null);
    setError(null);
    const result = await requestCode(supabase, email, { createUser: mode === 'signUp', language });
    if (!result.ok) return setError(result.error);
    setWait(RESEND_AFTER_S);
    setNotice(t('auth.resent'));
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-5 pb-10" keyboardShouldPersistTaps="handled">
        <View className="pt-4">
          <IconButton icon={ChevronLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text accessibilityRole="header" variant="display" className="mt-8">
          {t('auth.verifyTitle')}
        </Text>
        <View className="mt-3 flex-row flex-wrap items-center gap-x-1">
          <Text variant="body" tone="ink-600">
            {t('auth.sentTo', { email })}
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => goBack()}
            className="min-h-12 justify-center"
          >
            <Text variant="body" weight="600" tone="brand-600">
              {t('auth.change')}
            </Text>
          </Pressable>
        </View>

        {/* Visual only: screen readers use the labelled code field below */}
        <Pressable
          accessibilityRole="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          onPress={() => input.current?.focus()}
          className="mt-8 flex-row justify-between gap-2"
        >
          {Array.from({ length: LENGTH }, (_, i) => (
            <View
              key={i}
              className={`h-14 flex-1 items-center justify-center rounded-md bg-surface-2 ${i === code.length ? 'border-2 border-brand-600' : ''} ${error ? 'border-2 border-expired-dot' : ''}`}
            >
              <Text variant="title" tabular>
                {code[i] ?? ''}
              </Text>
            </View>
          ))}
        </Pressable>
        <TextInput
          ref={input}
          testID="code-input"
          accessibilityLabel={t('auth.codeLabel')}
          value={code}
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '').slice(0, LENGTH);
            setCode(digits);
            if (error) setError(null);
            if (digits.length === LENGTH) void verify(digits);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          autoFocus
          maxLength={LENGTH}
          className="absolute h-px w-px opacity-0"
        />

        {error ? (
          <Text
            variant="caption"
            tone="expired-700"
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="mt-3"
          >
            {t(`auth.${error}`)}
          </Text>
        ) : null}
        {notice ? (
          <Text variant="caption" tone="ink-600" accessibilityLiveRegion="polite" className="mt-3">
            {notice}
          </Text>
        ) : null}

        <View className="mt-6 items-center">
          {wait > 0 ? (
            <Text variant="body" tone="ink-600" tabular>
              {t('auth.resendIn', { time: clock(wait) })}
            </Text>
          ) : (
            <Button label={t('auth.resend')} variant="ghost" onPress={() => void resend()} />
          )}
        </View>

        <View className="flex-1" />
        <Button
          label={t('auth.verify')}
          onPress={() => void verify()}
          loading={busy}
          disabled={code.length !== LENGTH}
          block
        />
      </ScrollView>
    </SafeAreaView>
  );
}
