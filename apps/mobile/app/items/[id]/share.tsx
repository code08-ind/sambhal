import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { ShareLinkScreen } from '@/features/shareLink/ShareLinkScreen';

export default function Share() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <EditGate kind="item" id={id}>
      <ShareLinkScreen itemId={id} />
    </EditGate>
  );
}
