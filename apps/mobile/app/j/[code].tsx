import { Redirect, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/auth/session';
import { JoinScreen } from '@/features/family/JoinScreen';
import { keepInvite } from '@/features/family/pendingInvite';
import { readInviteCode } from '@/features/family/server';
import { usePrefs } from '@/prefs/store';
import { useSyncRunner } from '@/sync/runner';

/** A family invite link (sambhal://j/CODE, and the website's /j/CODE). Signing in comes first. */
export default function Invite() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const { session, ready } = useSession();
  const setupDone = usePrefs((s) => s.setupDone);
  useSyncRunner();
  const code = readInviteCode(raw ?? '');
  if (!ready) return null;
  if (!code) return <Redirect href="/" />;
  if (!session || !setupDone) {
    keepInvite(code); // opened again from the tabs once there is an account
    return <Redirect href="/" />;
  }
  return <JoinScreen code={code} />;
}
