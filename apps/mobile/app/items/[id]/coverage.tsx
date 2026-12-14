import { useLocalSearchParams } from 'expo-router';
import { CoverageFormScreen } from '@/features/items/CoverageFormScreen';

export default function Coverage() {
  const { id, coverageId, kind } = useLocalSearchParams<{
    id: string;
    coverageId?: string;
    kind?: string;
  }>();
  return <CoverageFormScreen itemId={id} coverageId={coverageId} kind={kind} />;
}
