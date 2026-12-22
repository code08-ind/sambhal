import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { RenewalDetailScreen } from '@/features/renewals/RenewalDetailScreen';

export default function Renewal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="renewal" id={id}>
      <RenewalDetailScreen id={id} />
    </LockGate>
  );
}
