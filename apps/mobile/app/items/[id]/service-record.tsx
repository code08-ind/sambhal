import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { ServiceFormScreen } from '@/features/service/ServiceFormScreen';

export default function ServiceRecord() {
  const { id, recordId } = useLocalSearchParams<{ id: string; recordId?: string }>();
  return (
    <EditGate kind="item" id={id}>
      <ServiceFormScreen itemId={id} recordId={recordId} />
    </EditGate>
  );
}
