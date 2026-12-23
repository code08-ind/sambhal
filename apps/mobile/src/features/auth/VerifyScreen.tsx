// Enter the code (Designs/verify_email, Stitch "Verify phone"). Six boxes drawn over one hidden number
// field, so the phone's own keyboard, iOS and Android code autofill and screen readers all work.
// Also the code for a way to sign in added in Settings (mode 'add').
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AuthErrorKey, requestCode, verifyCode } from '@/auth/emailCode';
import {
  addSignIn,
  formatPhone,
  hasEmail,
  requestPhoneCode,
  type SignInKind,
  verifyAdded,
  verifyPhoneCode,
} from '@/auth/phoneCode';
import { renewDraft } from '@/features/private/server';
import { useSetUp } from '@/features/private/setUpStore';
import { recordSignUpNotice } from '@/features/settings/account';
import { goBack, resetTo } from '@/lib/nav';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { usePrefs } from '@/prefs/store';
import { Button, IconButton, Text, toast, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import type { EntryMode } from './EmailEntryScreen';

export interface CodeTarget {
  kind: SignInKind;
  value: string;
}

export const RESEND_AFTER_S = 60;
const LENGTH = 6;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function VerifyScreen({
  target,
  mode,
  changeFrom,
  confirmFor,
}: {
  target: CodeTarget;
  /** 'renew': signed in already, and signing in afresh for a new recovery code (features/private) */
  mode: EntryMode | 'renew';
  /** Changing (not adding): the email or number being replaced */
  changeFrom?: string;
  /**
   * The second step of an email change: `target` is the current address, and this the new one. The
   * auth server changes the email only when the codes from both have been typed.
   */
  confirmFor?: string;
}) {
  const { t, language } = useUi();
  const phone = target.kind === 'phone';
  const shown = phone ? formatPhone(target.value) : target.value;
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
    const result =
      mode === 'add'
        ? await verifyAdded(supabase, target.kind, target.value, value)
        : phone
          ? await verifyPhoneCode(supabase, target.value, value)
          : await verifyCode(supabase, target.value, value);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      setCode('');
      return;
    }
    if (mode === 'add') {
      if (!phone && changeFrom && !(await hasEmail(supabase, target.value))) {
        // Now the code sent to the current address
        router.replace({
          pathname: '/settings/verify-sign-in',
          params: { email: changeFrom, confirmFor: target.value },
        });
        return;
      }
      const changed = !!(changeFrom || confirmFor);
      toast({
        message: t(
          phone
            ? changed
              ? 'signIn.phoneChanged'
              : 'signIn.phoneAdded'
            : changed
              ? 'signIn.emailChanged'
              : 'signIn.emailAdded',
        ),
      });
      router.dismissTo('/settings/sign-in');
      return;
    }
    if (mode === 'renew') {
      useSetUp.setState({ draft: renewDraft(), itemId: null });
      router.replace('/private/code');
      return;
    }
    const prefs = usePrefs.getState();
    if (mode === 'signUp') {
      // Proof of the notice they agreed to; never in the way of getting in
      void recordSignUpNotice();
      // New account: set it up (Choose mode, What do you own, Allow notifications)
      prefs.setSetupDone(false);
      resetTo('/onboarding/name');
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
    const options = { createUser: mode === 'signUp', language };
    const result =
      mode === 'add'
        ? // Asking again for the new address sends both codes again
          await addSignIn(supabase, target.kind, confirmFor ?? target.value)
        : phone
          ? await requestPhoneCode(supabase, target.value, options)
          : await requestCode(supabase, target.value, options);
    if (!result.ok) return setError(result.error);
    setWait(RESEND_AFTER_S);
    setNotice(t('auth.resent'));
  }

  return (
    <SafeAreaView className="flex-1">
      <ScrollView contentContainerClassName="grow px-4 pb-10" keyboardShouldPersistTaps="handled">
        <View className="pt-4">
          <IconButton icon={ArrowLeft} label={t('common.back')} onPress={() => goBack()} />
        </View>
        <Text accessibilityRole="header" variant="display" className="mt-8">
          {t('auth.verifyTitle')}
        </Text>
        <View className="mt-3 flex-row flex-wrap items-center gap-x-1">
          <Text variant="body" tone="ink-600">
            {confirmFor
              ? t('signIn.confirmOld', { email: `\n${shown}` })
              : phone
                ? t('auth.sentToPhone', { phone: shown })
                : // On a line of its own, so the address isn't broken at a dot or a dash
                  t('auth.sentTo', { email: `\n${shown}` })}
          </Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => goBack()}
            hitSlop={6}
            className="min-h-10 justify-center"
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
              {t(phone ? 'auth.sendAgainIn' : 'auth.resendIn', { time: clock(wait) })}
            </Text>
          ) : (
            <Button
              label={t(phone ? 'auth.sendAgain' : 'auth.resend')}
              variant="ghost"
              onPress={() => void resend()}
            />
          )}
        </View>

        {phone && mode !== 'add' && mode !== 'renew' ? (
          <View className="mt-4">
            <Button
              label={t('auth.useEmail')}
              variant="secondary"
              block
              // Back to the screen before, on Email (it is the one behind this, so no second copy)
              onPress={() =>
                router.dismissTo({
                  pathname: mode === 'logIn' ? '/log-in' : '/sign-up',
                  params: { method: 'email' },
                })
              }
            />
          </View>
        ) : null}

        <View className="flex-1" />
        <Button
          label={t(phone ? 'auth.continue' : 'auth.verify')}
          onPress={() => void verify()}
          loading={busy}
          disabled={code.length !== LENGTH}
          block
        />
      </ScrollView>
    </SafeAreaView>
  );
}
