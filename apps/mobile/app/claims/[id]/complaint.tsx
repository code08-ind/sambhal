import { useLocalSearchParams } from 'expo-router';
import { ComplaintScreen } from '@/features/complaint/ComplaintScreen';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ComplaintScreen claimId={id} />;
}
