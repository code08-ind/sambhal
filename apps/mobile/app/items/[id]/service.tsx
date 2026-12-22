import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { ServiceHistoryScreen } from '@/features/service/ServiceHistoryScreen';

export default function Service() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <ServiceHistoryScreen itemId={id} />
    </LockGate>
  );
}
