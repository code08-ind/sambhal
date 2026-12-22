import { useLocalSearchParams } from 'expo-router';
import { ServiceCentresScreen } from '@/features/serviceCentres/ServiceCentresScreen';

export default function Screen() {
  const { brand } = useLocalSearchParams<{ brand?: string }>();
  return <ServiceCentresScreen brand={brand || undefined} />;
}
