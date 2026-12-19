import { useLocalSearchParams } from 'expo-router';
import { ServiceHistoryScreen } from '@/features/service/ServiceHistoryScreen';

export default function Service() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ServiceHistoryScreen itemId={id} />;
}
