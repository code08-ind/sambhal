import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { ClaimScreen } from '@/features/claims/ClaimScreen';

export default function Claim() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="item" id={id}>
      <ClaimScreen itemId={id} />
    </EditGate>
  );
}
