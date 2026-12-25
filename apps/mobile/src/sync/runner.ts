// When sync runs (03_API_DESIGN.md section 4.2): on sign-in, when the app comes to the foreground, when
// the connection comes back, right after every change on this phone, and as soon as the server says that
// something changed on another device (live.ts). A timer is behind all that: every 60 seconds while the
// app is open, or every 15 while the server's messages don't get through. Failures are kept quiet and retried on the next run; the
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
import { AccountChangedError, changedAnything, createSyncEngine, type SyncEngine } from './engine';
import { deviceId } from './device';
import { isLive, listen } from './live';
import { onLocalChange, pendingCount } from './local';
import { useBackOnline } from './offline';
import { useSyncStatus } from './status';

import { toast } from '@/ui';

export { useSyncStatus } from './status';

const INTERVAL_MS = 60_000;
/** The timer's own step, and how often it syncs while no messages come */
export const STEP_MS = 15_000;
/** Changes made together go together */
export const SOON_MS = 300;

/** Syncs that failed in a row, and when the timer may try again */
let failures = 0;
let nextTry = 0;
let lastRun = 0;
/** After a failure the timer waits longer each time, up to 16 minutes: a server in trouble gets a rest */
export const waitAfter = (failed: number) => INTERVAL_MS * 2 ** Math.min(failed, 4);
/** Only for the timer. A change, opening the app, coming online and a tap always sync at once. */
const tick = () => {
  const now = Date.now();
  if (now < nextTry) return;
  if (isLive() && now - lastRun < INTERVAL_MS - STEP_MS / 2) return;
  void syncNow();
};

let soon: ReturnType<typeof setTimeout> | null = null;
/** A sync in a moment, for one or more changes here or on another device */
export function syncSoon(): void {
  soon ??= setTimeout(() => {
    soon = null;
    // One that is running may have sent or read its rows already: this change needs the next one
    void (current ?? Promise.resolve()).then(() => syncNow());
  }, SOON_MS);
}
function notSoon() {
  if (soon) clearTimeout(soon);
  soon = null;
}

/** How often syncs may ask for the plan: they can follow each other within a second */
export const PLAN_MS = 10_000;
let planAsked = 0;
let planUser: string | null = null;
let planTimer: ReturnType<typeof setTimeout> | null = null;
/** The plan, and on a new one what was over the free limit (FR-SET-5). Asked too soon: once, a little later. */
function checkPlan(): void {
  if (planTimer) return;
  const ask = () => {
    planTimer = null;
    planAsked = Date.now();
    void loadPlan()
      .then((turnedOn) => (turnedOn ? syncNow() : undefined))
      .catch(() => undefined);
  };
  const wait = planAsked + PLAN_MS - Date.now();
  if (wait <= 0) ask();
  else planTimer = setTimeout(ask, Math.min(wait, PLAN_MS)); // the phone's clock may be set back
}
function stopPlanCheck() {
  if (planTimer) clearTimeout(planTimer);
  planTimer = null;
}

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
/** The sync that is running, for everybody who asks meanwhile, and whose it is */
let current: Promise<void> | null = null;
let currentUser: string | null = null;
/** Whose screens have been drawn after a sync, since the app started */
let shownFor: string | null = null;

/**
 * Runs one sync now (also used after a local change, to back it up quickly). While one is running it waits
 * for that, and runs another if something is left to send: the change may have come after the sending.
 * `leaving`: the last one before signing out, so nothing is asked for that would only be thrown away.
 */
export async function syncNow({ leaving = false } = {}): Promise<void> {
  goingOut = leaving;
  if (leaving) notSoon();
  if (current) {
    await current;
    const user = useSession.getState().session?.user.id;
    if (currentUser === user && !pendingCount(db)) return;
    // Several may have waited: the first starts it, the others share it
    return void (await (current ?? begin()));
  }
  return begin();
}

function begin(): Promise<void> {
  currentUser = useSession.getState().session?.user.id ?? null;
  current = runSync().finally(() => (current = null));
  return current;
}

async function runSync(): Promise<void> {
  const session = useSession.getState().session;
  if (!session || useSyncStatus.getState().upgradeRequired) return;
  lastRun = Date.now();
  useSyncStatus.setState({ running: true });
  try {
    // Extra-private bills added here: their encrypted files first, or they wait (features/private)
    let changed = (await prepareBills(db).catch(() => 0)) > 0;
    const result = await getEngine().sync();
    const { conflictsLost } = result;
    changed ||= changedAnything(result);
    if (conflictsLost) toast({ message: i18n.t('offline.otherKept', { count: conflictsLost }) });
    // Rows of extra-private things that arrived readable (added on a phone that hadn't heard): sealed now
    if (await prepareBills(db).catch(() => 0)) changed = true;
    if (sealLateRows(db)) {
      changed = true;
      await getEngine().sync();
    }
    // The profile may have just arrived: save or adopt display choices, and back them up at once
    if (applyProfileSync(db, session.user.id) === 'pushed') {
      changed = true;
      await getEngine().sync();
    }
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
    if (!goingOut) checkPlan();
    // Bill files, up and down (file backup)
    void runBackup().catch((e) => report(e, 'file backup'));
    failures = 0;
    nextTry = 0;
    // Every open screen reads again, which with many things can be felt: not for a sync that brought nothing,
    // as most do. The first one always, for whatever was left by the time before.
    if (changed || shownFor !== session.user.id) dataChanged();
    shownFor = session.user.id;
    useSyncStatus.setState({
      running: false,
      lastSyncedAt: new Date().toISOString(),
      lastError: null,
    });
  } catch (e) {
    if (e instanceof AccountChangedError) {
      useSyncStatus.setState({ running: false });
      currentUser = useSession.getState().session?.user.id ?? null;
      return runSync(); // for whoever is signed in now, if anyone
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

/** Everything that keeps this phone up to date, until the function it returns is called */
function start(userId: string): () => void {
  // Somebody else: at once. The same person: this starts again whenever other screens open.
  if (planUser !== userId) planAsked = 0;
  planUser = userId;
  void syncNow();
  onLocalChange(syncSoon);
  let timer: ReturnType<typeof setInterval> | null = setInterval(tick, STEP_MS);
  // Only while the app is seen: in the background phones close the connection anyway
  let stop: (() => void) | null = listen(userId, syncSoon);
  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void syncNow();
      timer ??= setInterval(tick, STEP_MS);
      stop ??= listen(userId, syncSoon);
    } else if (state === 'background') {
      if (timer) clearInterval(timer);
      timer = null;
      stop?.();
      stop = null;
    }
  });
  return () => {
    sub.remove();
    onLocalChange(null);
    notSoon();
    stopPlanCheck();
    stop?.();
    if (timer) clearInterval(timer);
  };
}

// One for the whole app, however many parts of it are open
const run = { userId: null as string | null, users: 0, stop: () => undefined as void };

/** Keeps sync running while someone is signed in. Use in each signed-in part of the app: they share it. */
export function useSyncRunner(): void {
  const userId = useSession((s) => s.session?.user.id ?? null);
  useBackOnline(syncNow);

  useEffect(() => {
    if (!userId) return;
    if (run.userId !== userId) {
      run.stop();
      Object.assign(run, { userId, users: 0, stop: start(userId) });
    }
    run.users++;
    return () => {
      if (run.userId !== userId || --run.users) return;
      run.stop();
      Object.assign(run, { userId: null, stop: () => undefined });
    };
  }, [userId]);
}
