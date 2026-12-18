import { useLocalSearchParams } from 'expo-router';
import { MemberItemsScreen } from '@/features/family/MemberScreen';

export default function FamilyMemberItems() {
  const { by } = useLocalSearchParams<{ by: string }>();
  return <MemberItemsScreen by={by} />;
}
