import { useLocalSearchParams } from 'expo-router';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';

export default function NewRenewal() {
  const { kind, itemId, bill } = useLocalSearchParams<{
    kind?: string;
    itemId?: string;
    bill?: string;
  }>();
  return <RenewalFormScreen kind={kind} itemId={itemId} withPaper={bill === '1'} />;
}
