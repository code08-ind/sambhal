import { useLocalSearchParams } from 'expo-router';
import { MemberScreen } from '@/features/family/MemberScreen';

export default function FamilyMember() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MemberScreen id={id} />;
}
