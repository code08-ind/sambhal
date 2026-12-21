import { useLocalSearchParams } from 'expo-router';
import { EmailEntryScreen } from '@/features/auth/EmailEntryScreen';

export default function AddSignIn() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <EmailEntryScreen mode="add" initialMethod={kind === 'phone' ? 'phone' : 'email'} />;
}
