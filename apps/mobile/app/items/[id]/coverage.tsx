import { useLocalSearchParams } from 'expo-router';
import { CoverageFormScreen } from '@/features/items/CoverageFormScreen';

export default function Coverage() {
  const { id, coverageId } = useLocalSearchParams<{ id: string; coverageId?: string }>();
  return <CoverageFormScreen itemId={id} coverageId={coverageId} />;
}
