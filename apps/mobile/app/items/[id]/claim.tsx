import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { ClaimScreen } from '@/features/claims/ClaimScreen';

export default function Claim() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <ClaimScreen itemId={id} />
      </EditGate>
    </LockGate>
  );
}
