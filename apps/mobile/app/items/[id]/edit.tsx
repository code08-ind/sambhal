import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';

export default function EditItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="item" id={id}>
      <ItemFormScreen itemId={id} />
    </EditGate>
  );
}
