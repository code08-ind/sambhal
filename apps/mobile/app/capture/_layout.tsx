import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';

/** Check details and Save to Sambhal. Signed-in only. */
export default function CaptureLayout() {
  const { session, ready } = useSession();
  if (ready && !session) return <Redirect href="/welcome" />;
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    />
  );
}
