import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';

export default function EditRenewal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="renewal" id={id}>
      <RenewalFormScreen id={id} />
    </EditGate>
  );
}
