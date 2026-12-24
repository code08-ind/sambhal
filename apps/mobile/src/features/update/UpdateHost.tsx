// Lives at the root: checks for a new release on start and when the app comes back, notifies once
// per version (FR-SET-7), and shows "Please update" when this version is no longer supported (or
// the server said so with a 426 during sync).
import { scheduleNotificationAsync, SchedulableTriggerInputTypes } from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSession } from '@/auth/session';
import { db } from '@/db/client';
import i18n from '@/lib/i18n';
import {
  notificationsAllowed,
  notificationsSupported,
  setUpNotifications,
  UPDATE_CATEGORY,
} from '@/notifications/native';
import { REMINDER_CHANNEL } from '@/notifications/permission';
import { getReminderSettings } from '@/reminders/settings';
import { useSyncStatus } from '@/sync/runner';
import { fromStamp } from '@sambhal/shared';
import { PleaseUpdateScreen } from './PleaseUpdateScreen';
import { checkForUpdate, notifyAt, updateState, useUpdate } from './update';

async function maybeNotify() {
  const release = await checkForUpdate();
  if (updateState(release) !== 'available' || !release) return;
  const s = useUpdate.getState();
  if (s.notifiedVersion === release.latest || !notificationsSupported) return;
  if (!(await notificationsAllowed())) return;
  const settings = getReminderSettings(db, useSession.getState().session?.user.id ?? null);
  const at = notifyAt(new Date(), settings.quietStart, settings.quietEnd);
  const t = i18n.t.bind(i18n);
  await setUpNotifications(t); // its buttons
  await scheduleNotificationAsync({
    identifier: `update:${release.latest}`,
    content: {
      title: t('update.notifyTitle', { version: release.latest }),
      body: t('update.notifyBody'),
      data: { url: '/settings' },
      categoryIdentifier: UPDATE_CATEGORY,
    },
    trigger: at
      ? {
          type: SchedulableTriggerInputTypes.DATE,
          date: fromStamp(at),
          channelId: REMINDER_CHANNEL,
        }
      : null,
  }).catch(() => undefined);
  s.setNotified(release.latest);
}

export function UpdateHost() {
  const release = useUpdate((s) => s.release);
  const upgradeRequired = useSyncStatus((s) => s.upgradeRequired);
  useEffect(() => {
    void maybeNotify();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void maybeNotify();
    });
    return () => sub.remove();
  }, []);
  if (upgradeRequired || updateState(release) === 'required') return <PleaseUpdateScreen />;
  return null;
}
