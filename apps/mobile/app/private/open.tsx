import { useLocalSearchParams } from 'expo-router';
import { OpenScreen } from '@/features/private/OpenScreen';

export default function OpenPrivate() {
  const { then } = useLocalSearchParams<{ then?: string }>();
  return <OpenScreen then={then || undefined} />;
}
