import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { HandoverScreen } from '@/features/handover/HandoverScreen';

export default function Handover() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <HandoverScreen itemId={id} />
      </EditGate>
    </LockGate>
  );
}
