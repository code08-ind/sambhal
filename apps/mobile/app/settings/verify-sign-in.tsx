import { Redirect, useLocalSearchParams } from 'expo-router';
import { VerifyScreen } from '@/features/auth/VerifyScreen';

export default function VerifySignIn() {
  const { email, phone } = useLocalSearchParams<{ email?: string; phone?: string }>();
  const target = phone
    ? ({ kind: 'phone', value: phone } as const)
    : email
      ? ({ kind: 'email', value: email } as const)
      : null;
  if (!target) return <Redirect href="/settings/sign-in" />;
  return <VerifyScreen target={target} mode="add" />;
}
