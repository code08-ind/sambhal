import { useLocalSearchParams } from 'expo-router';
import { EditGate } from '@/features/family/EditGate';
import { CoverageFormScreen } from '@/features/items/CoverageFormScreen';

export default function Coverage() {
  const { id, coverageId, kind } = useLocalSearchParams<{
    id: string;
    coverageId?: string;
    kind?: string;
  }>();
  return (
    <EditGate kind="item" id={id}>
      <CoverageFormScreen itemId={id} coverageId={coverageId} kind={kind} />
    </EditGate>
  );
}
