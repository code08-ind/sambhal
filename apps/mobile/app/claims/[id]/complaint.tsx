import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { ComplaintScreen } from '@/features/complaint/ComplaintScreen';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="claim" id={id}>
      <ComplaintScreen claimId={id} />
    </LockGate>
  );
}
