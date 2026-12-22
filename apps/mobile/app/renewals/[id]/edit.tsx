import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';

export default function EditRenewal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="renewal" id={id}>
      <EditGate kind="renewal" id={id}>
        <RenewalFormScreen id={id} />
      </EditGate>
    </LockGate>
  );
}
