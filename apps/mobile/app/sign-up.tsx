import { useLocalSearchParams } from 'expo-router';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';

export default function SignUp() {
  const { email, phone, method } = useLocalSearchParams<{
    email?: string;
    phone?: string;
    method?: string;
  }>();
  return (
    // A new key when "Use email instead" comes back with method=email, so the choice starts again
    <EmailEntryScreen
      key={method ?? 'email'}
      mode="signUp"
      initialEmail={email}
      initialPhone={phone}
      initialMethod={method === 'phone' ? 'phone' : 'email'}
    />
  );
}
