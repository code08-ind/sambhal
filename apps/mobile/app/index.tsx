import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';

/** Start: Home when signed in, otherwise Welcome */
export default function Start() {
  const { session, ready } = useSession();
  if (!ready) return null; // reading the saved session takes a moment
  return <Redirect href={session ? '/home' : '/welcome'} />;
}
