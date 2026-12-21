import { useLocalSearchParams } from 'expo-router';
import { IntroScreen } from '@/features/private/IntroScreen';

export default function MakePrivate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <IntroScreen itemId={id} />;
}
