import { Redirect, useLocalSearchParams } from 'expo-router';
import { VerifyScreen } from '@/features/auth/VerifyScreen';

export default function Verify() {
  const { email, mode } = useLocalSearchParams<{ email?: string; mode?: string }>();
  if (!email) return <Redirect href="/welcome" />;
  return <VerifyScreen email={email} mode={mode === 'logIn' ? 'logIn' : 'signUp'} />;
}
