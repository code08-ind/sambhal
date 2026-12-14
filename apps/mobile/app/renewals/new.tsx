import { useLocalSearchParams } from 'expo-router';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';

export default function NewRenewal() {
  const { kind, itemId } = useLocalSearchParams<{ kind?: string; itemId?: string }>();
  return <RenewalFormScreen kind={kind} itemId={itemId} />;
}
