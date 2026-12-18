// Reminders from the server (FR-REM-4) need this phone's notification token. The phone makes its own
// reminders after every sync; the server pushes only what a phone hasn't heard of, so it must know
// how far each one has synced. Nothing happens until the app has an Expo project (EAS_PROJECT_ID).
import Constants from 'expo-constants';
import { getExpoPushTokenAsync } from 'expo-notifications';
import { Platform } from 'react-native';
import { eq } from 'drizzle-orm';
import { sync_state } from '@/db/schema';
import type { Db } from '@/db/types';
import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { deviceId } from '@/sync/device';
import { notificationsAllowed } from './native';

/** With nothing new synced, still say hello this often: the server pushes to phones not opened for a month */
const EVERY_MS = 6 * 60 * 60_000;

let token: string | null = null;
let last: { seq: number; at: number } | null = null;

const projectId = (): string | null =>
  (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? null;

/** Call after a sync */
export async function registerPhone(db: Db, now = Date.now()): Promise<void> {
  const project = projectId();
  if (!project || !(await notificationsAllowed())) return;
  const seq = db.select().from(sync_state).where(eq(sync_state.id, 1)).get()?.last_pull_seq ?? 0;
  if (last && last.seq === seq && now - last.at < EVERY_MS) return;
  token ??= (await getExpoPushTokenAsync({ projectId: project })).data;
  const { error } = await supabase.rpc('register_device', {
    device: deviceId(),
    os: Platform.OS,
    token,
    version: config.appVersion,
    seen_seq: seq,
  });
  if (!error) last = { seq, at: now };
}

/** On sign-out, while still signed in: no more pushes for this account here */
export async function forgetPhone(): Promise<void> {
  if (!projectId()) return;
  last = null;
  await supabase.rpc('forget_device', { device: deviceId() });
}
