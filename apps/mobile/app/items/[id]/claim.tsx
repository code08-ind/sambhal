import { useLocalSearchParams } from 'expo-router';
import { ClaimScreen } from '@/features/claims/ClaimScreen';

export default function Claim() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClaimScreen itemId={id} />;
}
