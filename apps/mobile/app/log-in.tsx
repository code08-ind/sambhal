import { useLocalSearchParams } from 'expo-router';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';

export default function LogIn() {
  const { method } = useLocalSearchParams<{ method?: string }>();
  // A new key when "Use email instead" comes back with method=email, so the choice starts again
  return (
    <EmailEntryScreen
      key={method ?? 'email'}
      mode="logIn"
      initialMethod={method === 'phone' ? 'phone' : 'email'}
    />
  );
}
