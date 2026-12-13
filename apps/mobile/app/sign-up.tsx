import { useLocalSearchParams } from 'expo-router';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';

export default function SignUp() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <EmailEntryScreen mode="signUp" initialEmail={email} />;
}
