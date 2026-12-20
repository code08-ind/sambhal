import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { TermsScreen } from '@/features/ask/TermsScreen';

export default function Terms() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="item" id={id}>
      <TermsScreen itemId={id} />
    </EditGate>
  );
}
