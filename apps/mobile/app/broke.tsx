import { Redirect } from 'expo-router';
import { useSession } from '@/auth/session';
import { WhatBrokeScreen } from '@/features/simple/SimpleThingsScreen';

/** Something broke: pick the thing, then claim. Signed-in only. */
export default function Broke() {
  const { session, ready } = useSession();
  if (ready && !session) return <Redirect href="/welcome" />;
  return <WhatBrokeScreen />;
}
