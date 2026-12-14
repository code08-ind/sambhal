import { useLocalSearchParams } from 'expo-router';
import { RenewalFormScreen } from '@/features/renewals/RenewalFormScreen';

export default function EditRenewal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RenewalFormScreen id={id} />;
}
