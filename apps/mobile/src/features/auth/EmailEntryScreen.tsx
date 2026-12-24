// Create account and Log in (Designs/sign_up, Designs/log_in): email or, when the server has SMS, a
// mobile number (Stitch "Sign up - Phone"), then a 6-digit code. Also adding a second way to sign in
// from Settings > Ways to sign in (mode 'add'), with the same field and button.
// "Continue with Google" shows when the server has it on. No Apple sign-in (decided 23 Dec 2026).
import { goBack } from '@/lib/nav';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AuthErrorKey, normaliseEmail, requestCode, signUpWith } from '@/auth/emailCode';
import { addSignIn, mobileDigits, requestPhoneCode, type SignInKind } from '@/auth/phoneCode';
import { signInWithGoogle } from '@/auth/google';
import { checkPhoneSignIn, useGoogleSignIn, usePhoneSignIn } from '@/auth/phoneSignIn';
import { supabase } from '@/lib/supabase';
import { Button, GoogleLogo, IconButton, SegmentedControl, Text, TextField, useUi } from '@/ui';
import { ArrowLeft } from '@/ui/icons';
import { enter } from './enter';
import { LegalLinks } from './LegalLinks';

export type EmailMode = 'signUp' | 'logIn';
export type EntryMode = EmailMode | 'add';

export function EmailEntryScreen({
  mode,
  initialEmail = '',
  initialPhone = '',
  initialMethod = 'email',
  changeFrom,
}: {
  mode: EntryMode;
  initialEmail?: string;
  initialPhone?: string;
  /** For 'add', the one being added; otherwise the switch's first choice */
  initialMethod?: SignInKind;
  /** For 'add': the email or number it replaces, when changing one */
  changeFrom?: string;
}) {
  const { t, language } = useUi();
  const phoneOn = usePhoneSignIn((s) => s.on) === true;
  const [method, setMethod] = useState<SignInKind>(initialMethod);
  const [email, setEmail] = useState(initialEmail);
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [sending, setSending] = useState(false);
  const signUp = mode === 'signUp';
  const adding = mode === 'add';
  const googleOn = useGoogleSignIn((s) => s.on) === true && !adding;
  const [atGoogle, setAtGoogle] = useState(false);
  const [googleError, setGoogleError] = useState<AuthErrorKey | null>(null);
  // Until the server says SMS is on, email only (adding a phone is offered only when it is)
  const usePhone = method === 'phone' && (phoneOn || adding);
  const value = usePhone ? phone : email;

  useEffect(() => {
    if (!adding) void checkPhoneSignIn();
  }, [adding]);

  async function google() {
    if (atGoogle || sending) return;
    setAtGoogle(true);
    setGoogleError(null);
    const result = await signInWithGoogle(supabase).catch(
      () => ({ ok: false, error: 'errorGoogle' }) as const,
    );
    // Log in can make an account here too: Google's page doesn't say which addresses have one
    if (result.ok) await enter(result.isNew);
    else setGoogleError(result.error);
    setAtGoogle(false);
  }

  async function send() {
    if (sending || atGoogle) return;
    setSending(true);
    setError(null);
    const kind: SignInKind = usePhone ? 'phone' : 'email';
    const ask = (createUser: boolean) =>
      usePhone
        ? requestPhoneCode(supabase, phone, { createUser, language })
        : requestCode(supabase, email, { createUser, language });
    const result = adding
      ? await addSignIn(supabase, kind, value)
      : signUp
        ? await signUpWith(usePhone ? (mobileDigits(phone) ?? '') : normaliseEmail(email), ask)
        : await ask(false);
    setSending(false);
    if (!result.ok) return setError(result.error);
    const target = kind === 'phone' ? { phone: phone.trim() } : { email: email.trim() };
    if (adding)
      router.push({
        pathname: '/settings/verify-sign-in',
        params: changeFrom ? { ...target, from: changeFrom } : target,
      });
    else router.push({ pathname: '/verify', params: { ...target, mode } });
  }

  // Already signed in when adding one: don't suggest the other way (`_add` forms of the messages)
  const shownError = error ? t(`auth.${error}`, adding ? { context: 'add' } : {}) : null;
  const title = adding
    ? changeFrom
      ? t(usePhone ? 'signIn.changePhoneTitle' : 'signIn.changeEmailTitle')
      : t(usePhone ? 'signIn.addPhoneTitle' : 'signIn.addEmailTitle')
    : t(signUp ? 'auth.signUpTitle' : 'auth.logInTitle');
  const body = adding
    ? changeFrom
      ? t(usePhone ? 'signIn.changePhoneBody' : 'signIn.changeEmailBody')
      : t(usePhone ? 'signIn.addPhoneBody' : 'signIn.addEmailBody')
    : t(signUp ? 'auth.signUpBody' : 'auth.logInBody');

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="grow px-4 pb-10" keyboardShouldPersistTaps="handled">
          <View className="pt-4">
            <IconButton
              icon={ArrowLeft}
              label={adding ? t('common.back') : t('auth.backToWelcome')}
              onPress={() => goBack()}
            />
          </View>
          <Text accessibilityRole="header" variant="display" className="mt-8">
            {title}
          </Text>
          <Text variant="body" tone="ink-600" className="mt-3">
            {body}
          </Text>

          {googleOn ? (
            <View className="mt-6 gap-3">
              <Button
                label={t('auth.google')}
                variant="secondary"
                block
                loading={atGoogle}
                icon={<GoogleLogo />}
                onPress={() => void google()}
              />
              {googleError ? (
                <Text variant="body" tone="expired-700" accessibilityRole="alert">
                  {t(`auth.${googleError}`)}
                </Text>
              ) : null}
              <View className="flex-row items-center gap-4 pt-2">
                <View className="h-px flex-1 bg-line" />
                <Text variant="body" tone="ink-600">
                  {t('auth.or')}
                </Text>
                <View className="h-px flex-1 bg-line" />
              </View>
            </View>
          ) : null}
          {phoneOn && !adding ? (
            <View className={googleOn ? 'mt-3' : 'mt-6'}>
              <SegmentedControl
                label={t('auth.methodLabel')}
                layout="fill"
                value={method}
                onChange={(m) => {
                  setMethod(m);
                  setError(null);
                }}
                options={[
                  { value: 'email', label: t('auth.methodEmail') },
                  { value: 'phone', label: t('auth.methodPhone') },
                ]}
              />
            </View>
          ) : null}

          <View className={`${googleOn && !phoneOn ? 'mt-3' : 'mt-6'} gap-4`}>
            {usePhone ? (
              <TextField
                key="phone"
                label={t('auth.mobile')}
                prefix="+91"
                placeholder={t('auth.mobilePlaceholder')}
                value={phone}
                onChangeText={(v) => {
                  setPhone(v);
                  if (error) setError(null);
                }}
                error={shownError}
                keyboardType="phone-pad"
                autoComplete="tel-national"
                textContentType="telephoneNumber"
                maxLength={16}
                returnKeyType="send"
                onSubmitEditing={() => void send()}
              />
            ) : (
              <TextField
                key="email"
                label={t('auth.email')}
                placeholder={t('auth.emailPlaceholder')}
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  if (error) setError(null);
                }}
                error={shownError}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="send"
                onSubmitEditing={() => void send()}
              />
            )}
            {usePhone ? (
              <Text variant="caption" tone="ink-600">
                {t('auth.smsNote')}
              </Text>
            ) : null}
            <Button
              label={t('auth.sendCode')}
              onPress={() => void send()}
              loading={sending}
              disabled={value.trim() === ''}
              block
            />
            {error === 'errorHasAccount' || error === 'errorHasAccountPhone' ? (
              <Button
                label={t('auth.logIn')}
                variant="tonal"
                block
                // The code for it was sent already (signUpWith)
                onPress={() => {
                  setError(null);
                  router.replace('/log-in');
                  router.push({
                    pathname: '/verify',
                    params: {
                      ...(usePhone ? { phone: phone.trim() } : { email: email.trim() }),
                      mode: 'logIn',
                    },
                  });
                }}
              />
            ) : null}
            {error === 'errorNoAccount' || error === 'errorNoAccountPhone' ? (
              <Button
                label={t('auth.createAccount')}
                variant="tonal"
                block
                onPress={() =>
                  router.replace(
                    usePhone
                      ? { pathname: '/sign-up', params: { method: 'phone', phone } }
                      : { pathname: '/sign-up', params: { email } },
                  )
                }
              />
            ) : null}
          </View>

          <View className="flex-1" />
          {signUp || googleOn ? (
            <Text variant="caption" tone="ink-600" className="mt-8 text-center">
              {t('auth.agree')}
            </Text>
          ) : null}
          {signUp || googleOn ? <LegalLinks /> : null}
          {adding ? null : (
            <View className="mt-4 flex-row flex-wrap items-center justify-center gap-1">
              <Text variant="body" tone="ink-600">
                {t(signUp ? 'auth.haveAccount' : 'auth.newHere')}
              </Text>
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  router.replace({
                    pathname: signUp ? '/log-in' : '/sign-up',
                    params: usePhone ? { method: 'phone' } : {},
                  })
                }
                className="min-h-12 justify-center px-1"
              >
                <Text variant="body" weight="600" tone="brand-600">
                  {t(signUp ? 'auth.logIn' : 'auth.createAccount')}
                </Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
