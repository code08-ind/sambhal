import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { TermsScreen } from '@/features/ask/TermsScreen';

export default function Terms() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <TermsScreen itemId={id} />
      </EditGate>
    </LockGate>
  );
}
