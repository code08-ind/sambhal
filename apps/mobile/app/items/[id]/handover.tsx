import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { HandoverScreen } from '@/features/handover/HandoverScreen';

export default function Handover() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="item" id={id}>
      <HandoverScreen itemId={id} />
    </EditGate>
  );
}
