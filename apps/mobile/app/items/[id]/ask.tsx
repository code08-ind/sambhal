import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { AskScreen } from '@/features/ask/AskScreen';

export default function Ask() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <AskScreen itemId={id} />
    </LockGate>
  );
}
