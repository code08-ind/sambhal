// Lives at the root of the app: keeps the phone's reminders in step with the data (after every
// change, sync, language change and return to the app), and handles taps on reminders: opening the
// right item or renewal, Mark renewed and Remind tomorrow.
import { report } from '@/lib/monitoring';
import { track } from '@/lib/track';
import type { Language } from '@sambhal/shared/i18n';
import { formatDate, localStamp, localToday } from '@sambhal/shared';
import {
  DEFAULT_ACTION_IDENTIFIER,
  dismissNotificationAsync,
  type NotificationResponse,
  useLastNotificationResponse,
} from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useSession } from '@/auth/session';
import { useDataVersion } from '@/data/changes';
import { db } from '@/db/client';
import { canEditVault } from '@/features/family/model';
import { getRenewal, markRenewed } from '@/features/renewals/model';
import { openStore, useUpdate } from '@/features/update/update';
import i18n from '@/lib/i18n';
import {
  ACTION_LATER,
  ACTION_RENEW,
  ACTION_SNOOZE,
  ACTION_UPDATE,
  nativeNotifications,
  notificationsAllowed,
  notificationsSupported,
  setUpNotifications,
} from '@/notifications/native';
import { reconcile } from '@/notifications/scheduler';
import { usePrefs } from '@/prefs/store';
import { toast, useUi } from '@/ui';
import { wantedReminders } from './plan';
import { getReminderSettings } from './settings';
import { type SourceTable, snoozeUntilTomorrow, useSnoozes } from './snoozes';

let running: Promise<void> | null = null;
let again = false;
/** Set again once since the app started (ReconcileOptions.rearm) */
let rearmed = false;

/** Reschedules reminders now (one run at a time; a request during a run runs once more after it) */
export async function rescheduleReminders(): Promise<void> {
  if (!notificationsSupported) return;
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        const userId = useSession.getState().session?.user.id ?? null;
        if (!userId || !(await notificationsAllowed())) return;
        const t = i18n.t.bind(i18n);
        await setUpNotifications(t);
        const now = localStamp(new Date());
        const input = {
          userId,
          settings: getReminderSettings(db, userId),
          now,
          t,
          language: (i18n.language === 'hi' ? 'hi' : 'en') as Language,
          snoozes: useSnoozes.getState().at,
        };
        // Only today's: an older one would say the wrong number of days
        const today = { ...input, now: `${now.slice(0, 10)}T00:00`, until: now, max: Infinity };
        await reconcile(db, wantedReminders(db, input), nativeNotifications, {
          past: () => wantedReminders(db, today),
          rearm: !rearmed,
        });
        rearmed = true;
      } while (again);
    } catch (e) {
      // Never break the app over reminders; the next change or foreground tries again
      report(e, 'reminders');
    } finally {
      running = null;
    }
  })();
  return running;
}

/** All of them again, once Android lets them come on time: those set before stay as they were */
export function rearmReminders(): Promise<void> {
  rearmed = false;
  return rescheduleReminders();
}

/** What a tap on a reminder (or one of its buttons) does */
export function handleReminderResponse(
  actionId: string,
  data: { url?: unknown; table?: unknown; id?: unknown; offset?: unknown },
  userId: string | null,
): void {
  const t = i18n.t.bind(i18n);
  if (actionId === ACTION_LATER) return;
  if (actionId === ACTION_UPDATE) {
    void openStore(useUpdate.getState().release).then((ok) => {
      if (!ok) toast({ message: t('update.cantOpen'), problem: true });
    });
    return;
  }
  if (data.table === 'renewals' || data.table === 'coverages')
    track('reminder_opened', {
      kind: data.table === 'renewals' ? 'renewal' : 'coverage',
      days_before: typeof data.offset === 'number' && data.offset >= 0 ? data.offset : null,
    });
  const url = typeof data.url === 'string' ? data.url : null;
  const table =
    data.table === 'renewals' || data.table === 'coverages' ? (data.table as SourceTable) : null;
  const id = typeof data.id === 'string' ? data.id : null;
  if (actionId === ACTION_SNOOZE && table && id) {
    snoozeUntilTomorrow(table, id, getReminderSettings(db, userId));
    toast({ message: t('remind.snoozed') });
    void rescheduleReminders();
    return;
  }
  if (actionId === ACTION_RENEW && table === 'renewals' && id) {
    const r = getRenewal(db, id, localToday());
    if (r?.locked) {
      // Extra private, and this phone has no key yet: its past renewals can't be seen, so not changed
      router.push('/private/open');
      return;
    }
    if (r && canEditVault(db, userId, r.vault_id)) {
      const next = markRenewed(db, r, localToday(), r.amount_paise);
      const lang = i18n.language === 'hi' ? 'hi' : 'en';
      toast({
        message: next
          ? t('renewal.renewedNext', { date: formatDate(next, lang) })
          : t('renewal.renewedDone'),
      });
      if (url) router.push(url as never);
      return;
    }
  }
  if (url) router.push(url as never);
}

export function ReminderHost() {
  const version = useDataVersion((s) => s.version);
  const userId = useSession((s) => s.session?.user.id ?? null);
  const setupDone = usePrefs((s) => s.setupDone);
  const snoozes = useSnoozes((s) => s.at);
  const { language } = useUi();
  const response = useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  // Reschedule after changes (debounced: a sync can write many rows)
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => void rescheduleReminders(), 800);
    return () => clearTimeout(timer);
  }, [version, userId, language, snoozes]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void rescheduleReminders();
    });
    return () => sub.remove();
  }, []);

  // A tap on a reminder: act once it can be handled (signed in and set up)
  useEffect(() => {
    if (!response || !userId || !setupDone) return;
    const key = `${response.notification.request.identifier}|${response.notification.date}|${response.actionIdentifier}`;
    if (handled.current === key) return;
    handled.current = key;
    const action = responseAction(response);
    // Its button leaves the notification up on Android
    if (action === ACTION_LATER || action === ACTION_UPDATE)
      void dismissNotificationAsync(response.notification.request.identifier).catch(
        () => undefined,
      );
    handleReminderResponse(
      action,
      (response.notification.request.content.data ?? {}) as Record<string, unknown>,
      userId,
    );
  }, [response, userId, setupDone]);

  return null;
}

const responseAction = (r: NotificationResponse) =>
  r.actionIdentifier === DEFAULT_ACTION_IDENTIFIER ? 'open' : r.actionIdentifier;
