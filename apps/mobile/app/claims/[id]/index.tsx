import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { ClaimStatusScreen } from '@/features/claims/ClaimStatusScreen';

export default function ClaimStatus() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="claim" id={id}>
      <ClaimStatusScreen id={id} />
    </LockGate>
  );
}
