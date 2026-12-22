import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { RefusedScreen } from '@/features/complaint/RefusedScreen';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="claim" id={id}>
      <RefusedScreen claimId={id} />
    </LockGate>
  );
}
