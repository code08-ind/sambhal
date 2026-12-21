import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/auth/session';

/** Extra-private set-up and opening (features/private). Signed-in only. */
export default function PrivateLayout() {
  const { session, ready } = useSession();
  if (ready && !session) return <Redirect href="/welcome" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
