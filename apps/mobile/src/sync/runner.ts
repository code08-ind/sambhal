// When sync runs (03_API_DESIGN.md section 4.2): on sign-in, when the app comes to the foreground,
// when the connection comes back,
// and every 60 seconds while it is open. Failures are kept quiet and retried on the next run; the
// outbox keeps every change until the server has it.
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSession } from '@/auth/session';
import { dataChanged } from '@/data/changes';
import { db } from '@/db/client';
import i18n from '@/lib/i18n';
import { config, functionsUrl } from '@/lib/config';
import { report } from '@/lib/monitoring';
import { supabase } from '@/lib/supabase';
import { runBackup } from '@/features/backup/engine';
import { syncForwarded } from '@/features/forwarding/model';
import { refreshServiceCentres } from '@/features/serviceCentres/store';
import { refreshWarrantyDefaults } from '@/features/items/warrantyDefaults';
import { flushFeedback } from '@/features/feedback/model';
import { registerPhone } from '@/notifications/push';
import { applyProfileSync } from '@/prefs/profile';
import { createHttpSyncApi, SyncHttpError } from './api';
import { prepareBills, sealLateRows, syncCodec } from '@/features/private/model';
import { itemLimit, loadPlan } from '@/features/plans/model';
import { AccountChangedError, createSyncEngine, type SyncEngine } from './engine';
import { deviceId } from './device';
import { useBackOnline } from './offline';
import { useSyncStatus } from './status';

import { toast } from '@/ui';

export { useSyncStatus } from './status';

const INTERVAL_MS = 60_000;

/** Syncs that failed in a row, and when the timer may try again */
let failures = 0;
let nextTry = 0;
/** After a failure the timer waits longer each time, up to 16 minutes: a server in trouble gets a rest */
export const waitAfter = (failed: number) => INTERVAL_MS * 2 ** Math.min(failed, 4);
/** Only for the timer. A change, opening the app, coming online and a tap always sync at once. */
const tick = () => {
  if (Date.now() >= nextTry) void syncNow();
};

let engine: SyncEngine | null = null;

function getEngine(): SyncEngine {
  engine ??= createSyncEngine({
    db,
    deviceId: deviceId(),
    account: () => useSession.getState().session?.user.id ?? null,
    codec: syncCodec(db),
    itemLimit,
    api: createHttpSyncApi({
      functionsUrl: functionsUrl(),
      apiKey: config.supabaseKey,
      appVersion: `app/${config.appVersion}`,
      language: () => (i18n.language === 'hi' ? 'hi' : 'en'),
      getAccessToken: async () =>
        (await supabase.auth.getSession()).data.session?.access_token ?? null,
    }),
  });
  return engine;
}

// Signing out: also for a sync that began before and ends together with the last one
let goingOut = false;

/**
 * Runs one sync now (also used after a local change, to back it up quickly). `leaving`: the last one before
 * signing out, so nothing is asked for that would only be thrown away.
 */
export async function syncNow({ leaving = false } = {}): Promise<void> {
  goingOut = leaving;
  const session = useSession.getState().session;
  if (!session || useSyncStatus.getState().upgradeRequired) return;
  useSyncStatus.setState({ running: true });
  try {
    // Extra-private bills added here: their encrypted files first, or they wait (features/private)
    await prepareBills(db).catch(() => 0);
    const { conflictsLost } = await getEngine().sync();
    if (conflictsLost) toast({ message: i18n.t('offline.otherKept', { count: conflictsLost }) });
    // Rows of extra-private things that arrived readable (added on a phone that hadn't heard): sealed now
    await prepareBills(db).catch(() => 0);
    if (sealLateRows(db)) await getEngine().sync();
    // The profile may have just arrived: save or adopt display choices, and back them up at once
    if (applyProfileSync(db, session.user.id) === 'pushed') await getEngine().sync();
    // Tells the server how far this phone is, so it only pushes reminders the phone can't know (FR-REM-4)
    void registerPhone(db).catch((e) => report(e, 'register phone'));
    // Feedback written offline goes out with the next successful sync (FR-SET-6)
    void flushFeedback().catch(() => undefined);
    // Usual warranty periods, to suggest when a bill doesn't say (FR-ITEM-4)
    void refreshWarrantyDefaults().catch(() => undefined);
    // Brands' checked service numbers, to call them offline too
    void refreshServiceCentres().catch(() => undefined);
    // Bills forwarded on WhatsApp, waiting for review (FR-CAP-10)
    void syncForwarded().catch((e) => report(e, 'forwarded bills'));
    // The plan, and on a new one what was over the free limit (FR-SET-5)
    if (!goingOut)
      void loadPlan()
        .then((turnedOn) => (turnedOn ? syncNow() : undefined))
        .catch(() => undefined);
    // Bill files, up and down (file backup)
    void runBackup().catch((e) => report(e, 'file backup'));
    failures = 0;
    nextTry = 0;
    dataChanged(); // pulled rows may have changed what screens show
    useSyncStatus.setState({
      running: false,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    });
  } catch (e) {
    if (e instanceof AccountChangedError) {
      useSyncStatus.setState({ running: false });
      return syncNow(); // for whoever is signed in now, if anyone
    }
    const upgrade = e instanceof SyncHttpError && e.upgradeRequired;
    // Up to a fifth less, so phones that failed together don't all come back together
    nextTry = Date.now() + waitAfter(++failures) * (1 - Math.random() / 5);
    if (!upgrade) report(e, 'sync');
    useSyncStatus.setState({
      running: false,
      upgradeRequired: upgrade,
      lastError: e instanceof Error ? e.name : 'Error',
    });
  }
}

/** Keeps sync running while someone is signed in. Use once, in the signed-in part of the app. */
export function useSyncRunner(): void {
  const signedIn = useSession((s) => s.session !== null);
  useBackOnline(syncNow);

  useEffect(() => {
    if (!signedIn) return;
    void syncNow();
    let timer: ReturnType<typeof setInterval> | null = setInterval(tick, INTERVAL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void syncNow();
        timer ??= setInterval(tick, INTERVAL_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      sub.remove();
      if (timer) clearInterval(timer);
    };
  }, [signedIn]);
}
