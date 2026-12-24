import { useLocalSearchParams } from 'expo-router';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';

export default function LogIn() {
  // The address comes along from Create account when it has an account already
  const { email, phone, method } = useLocalSearchParams<{
    email?: string;
    phone?: string;
    method?: string;
  }>();
  // A new key when "Use email instead" comes back with method=email, so the choice starts again
  return (
    <EmailEntryScreen
      key={method ?? 'email'}
      mode="logIn"
      initialEmail={email}
      initialPhone={phone}
      initialMethod={method === 'phone' ? 'phone' : 'email'}
    />
  );
}
