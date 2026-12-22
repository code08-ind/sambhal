import { useLocalSearchParams } from 'expo-router';
import { LockGate } from '@/features/private/LockGate';
import { EditGate } from '@/features/family/EditGate';
import { ShareLinkScreen } from '@/features/shareLink/ShareLinkScreen';

export default function Share() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <LockGate kind="item" id={id}>
      <EditGate kind="item" id={id}>
        <ShareLinkScreen itemId={id} />
      </EditGate>
    </LockGate>
  );
}
