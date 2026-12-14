import { useLocalSearchParams } from 'expo-router';
import { ItemFormScreen } from '@/features/items/ItemFormScreen';

export default function EditItem() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ItemFormScreen itemId={id} />;
}
