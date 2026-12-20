import { useLocalSearchParams } from 'expo-router';
import { ClaimStatusScreen } from '@/features/claims/ClaimStatusScreen';

export default function ClaimStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClaimStatusScreen id={id} />;
}
