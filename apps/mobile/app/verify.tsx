import { Redirect, useLocalSearchParams } from 'expo-router';
import { VerifyScreen } from '@/features/auth/VerifyScreen';

export default function Verify() {
  const { email, phone, mode } = useLocalSearchParams<{
    email?: string;
    phone?: string;
    mode?: string;
  }>();
  const target = phone
    ? ({ kind: 'phone', value: phone } as const)
    : email
      ? ({ kind: 'email', value: email } as const)
      : null;
  if (!target) return <Redirect href="/welcome" />;
  return <VerifyScreen target={target} mode={mode === 'logIn' ? 'logIn' : 'signUp'} />;
}
