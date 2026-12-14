import { useLocalSearchParams } from 'expo-router';
import { RenewalDetailScreen } from '@/features/renewals/RenewalDetailScreen';

export default function Renewal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RenewalDetailScreen id={id} />;
}
