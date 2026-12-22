import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { IntroScreen } from '@/features/private/IntroScreen';

export default function MakePrivate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <IntroScreen itemId={id} />
    </LockGate>
  );
}
