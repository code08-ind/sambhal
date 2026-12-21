import { Redirect, useLocalSearchParams } from 'expo-router';
import { VerifyScreen } from '@/features/auth/VerifyScreen';

export default function VerifySignIn() {
  const { email, phone, from, confirmFor } = useLocalSearchParams<{
    email?: string;
    phone?: string;
    from?: string;
    confirmFor?: string;
  }>();
  const target = phone
    ? ({ kind: 'phone', value: phone } as const)
    : email
      ? ({ kind: 'email', value: email } as const)
      : null;
  if (!target) return <Redirect href="/settings/sign-in" />;
  return (
    <VerifyScreen
      // The second code of an email change replaces the first screen: start it fresh
      key={confirmFor ?? 'first'}
      target={target}
      mode="add"
      changeFrom={from || undefined}
      confirmFor={confirmFor || undefined}
    />
  );
}
