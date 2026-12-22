import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';

export default function EditItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <ItemFormScreen itemId={id} />
      </EditGate>
    </LockGate>
  );
}
