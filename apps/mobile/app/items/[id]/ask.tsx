import { useLocalSearchParams } from 'expo-router';
import { AskScreen } from '@/features/ask/AskScreen';

export default function Ask() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AskScreen itemId={id} />;
}
