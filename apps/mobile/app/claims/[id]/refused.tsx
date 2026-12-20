import { useLocalSearchParams } from 'expo-router';
import { RefusedScreen } from '@/features/complaint/RefusedScreen';

export default function Screen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RefusedScreen claimId={id} />;
}
