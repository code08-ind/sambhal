import { useLocalSearchParams } from 'expo-router';
import { ItemDetailScreen } from '@/features/items/ItemDetailScreen';

export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ItemDetailScreen id={id} />;
}
