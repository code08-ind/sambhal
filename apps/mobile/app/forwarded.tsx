import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';
import { ForwardedScreen } from '@/features/forwarding/ForwardedScreen';

/** Forwarded bills. Signed-in only. */
export default function Forwarded() {
  const { session, ready } = useSession();
  if (ready && !session) return <Redirect href="/welcome" />;
  return <ForwardedScreen />;
}
