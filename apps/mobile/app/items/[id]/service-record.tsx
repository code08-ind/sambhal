import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { ServiceFormScreen } from '@/features/service/ServiceFormScreen';

export default function ServiceRecord() {
  const { id, recordId } = useLocalSearchParams<{ id: string; recordId?: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <ServiceFormScreen itemId={id} recordId={recordId} />
      </EditGate>
    </LockGate>
  );
}
