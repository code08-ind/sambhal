// Create account and Log in (Designs/sign_up, Designs/log_in): email, then a 6-digit code.
// Google and Apple buttons are added when their sign-in is set up (needs the accounts).
import { goBack } from '@/lib/nav';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type AuthErrorKey, requestCode } from '@/auth/emailCode';
import { supabase } from '@/lib/supabase';
import { Button, IconButton, Text, TextField, useUi } from '@/ui';
import { ChevronLeft } from '@/ui/icons';
import { LegalLinks } from './LegalLinks';

export type EmailMode = 'signUp' | 'logIn';

export function EmailEntryScreen({
  mode,
  initialEmail = '',
}: {
  mode: EmailMode;
  initialEmail?: string;
}) {
  const { t, language } = useUi();
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [sending, setSending] = useState(false);
  const signUp = mode === 'signUp';

  async function send() {
    setSending(true);
    setError(null);
    const result = await requestCode(supabase, email, { createUser: signUp, language });
    setSending(false);
    if (!result.ok) return setError(result.error);
    router.push({ pathname: '/verify', params: { email: email.trim(), mode } });
  }

  return (
    <SafeAreaView className="flex-1">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="grow px-5 pb-10" keyboardShouldPersistTaps="handled">
          <View className="pt-4">
            <IconButton
              icon={ChevronLeft}
              label={t('auth.backToWelcome')}
              onPress={() => goBack()}
            />
          </View>
          <Text accessibilityRole="header" variant="display" className="mt-8">
            {t(signUp ? 'auth.signUpTitle' : 'auth.logInTitle')}
          </Text>
          <Text variant="body" tone="ink-600" className="mt-3">
            {t(signUp ? 'auth.signUpBody' : 'auth.logInBody')}
          </Text>

          <View className="mt-8 gap-4">
            <TextField
              label={t('auth.email')}
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (error) setError(null);
              }}
              error={error ? t(`auth.${error}`) : null}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="send"
              onSubmitEditing={() => void send()}
            />
            <Button
              label={t('auth.sendCode')}
              onPress={() => void send()}
              loading={sending}
              disabled={email.trim() === ''}
              block
            />
            {error === 'errorNoAccount' ? (
              <Button
                label={t('auth.createAccount')}
                variant="tonal"
                block
                onPress={() => router.replace({ pathname: '/sign-up', params: { email } })}
              />
            ) : null}
          </View>

          <View className="flex-1" />
          {signUp ? (
            <Text variant="caption" tone="ink-600" className="mt-8 text-center">
              {t('auth.agree')}
            </Text>
          ) : null}
          {signUp ? <LegalLinks /> : null}
          <View className="mt-4 flex-row flex-wrap items-center justify-center gap-1">
            <Text variant="body" tone="ink-600">
              {t(signUp ? 'auth.haveAccount' : 'auth.newHere')}
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace(signUp ? '/log-in' : '/sign-up')}
              className="min-h-12 justify-center px-1"
            >
              <Text variant="body" weight="600" tone="brand-600">
                {t(signUp ? 'auth.logIn' : 'auth.createAccount')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
