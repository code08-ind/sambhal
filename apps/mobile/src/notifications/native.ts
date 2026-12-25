// expo-notifications behind the NotificationApi, and the reminder buttons (Designs/Push notification).
import {
  cancelScheduledNotificationAsync,
  getAllScheduledNotificationsAsync,
  getExactAlarmPermissionsAsync,
  getPermissionsAsync,
  IosAuthorizationStatus,
  SchedulableTriggerInputTypes,
  requestExactAlarmPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationCategoryAsync,
  setNotificationHandler,
} from 'expo-notifications';
import type { TFunction } from 'i18next';
import { Platform } from 'react-native';
import type { WantedReminder } from '@/reminders/plan';
import type { NotificationApi } from './scheduler';
import { createReminderChannel, REMINDER_CHANNEL } from './permission';

/** Local notifications exist only on phones (the web preview has none) */
export const notificationsSupported = Platform.OS !== 'web';

const request = (r: WantedReminder) => ({
  identifier: r.id,
  content: {
    title: r.title,
    body: r.body,
    data: { url: r.url, table: r.source_table, id: r.source_id, offset: r.offset },
    categoryIdentifier: r.category,
  },
});

export const nativeNotifications: NotificationApi = {
  async schedule(r, at) {
    await scheduleNotificationAsync({
      ...request(r),
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: at, channelId: REMINDER_CHANNEL },
    });
  },
  async cancel(id) {
    await cancelScheduledNotificationAsync(id);
  },
  async show(r) {
    await scheduleNotificationAsync({ ...request(r), trigger: { channelId: REMINDER_CHANNEL } });
  },
  async pending() {
    return new Set((await getAllScheduledNotificationsAsync()).map((n) => n.identifier));
  },
};

export async function notificationsAllowed(): Promise<boolean> {
  if (!notificationsSupported) return false;
  const p = await getPermissionsAsync().catch(() => null);
  return !!p && (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL);
}

/** Whether reminders come at their minute. Without it Android may hold them back to save battery. */
export async function onTimeAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  // When the phone can't say, there is nothing to ask for
  return getExactAlarmPermissionsAsync().then(
    (p) => p.granted,
    () => true,
  );
}

/** Opens the phone's own page for it, and answers when the person is back */
export async function askOnTime(): Promise<boolean> {
  return requestExactAlarmPermissionsAsync().then(
    (p) => p.granted,
    () => false,
  );
}

export const TEST_AFTER_MS = 60_000;

/** A made-up reminder in a minute, by the same way as the real ones: does this phone show them? */
export async function sendTestReminder(t: TFunction): Promise<void> {
  if (Platform.OS === 'android') await createReminderChannel(t('remind.channel'));
  await scheduleNotificationAsync({
    identifier: 'test',
    content: {
      title: t('reminders.testTitle'),
      body: t('reminders.testBody'),
      data: { url: '/settings/reminders' },
    },
    trigger: {
      type: SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + TEST_AFTER_MS),
      channelId: REMINDER_CHANNEL,
    },
  });
}

export const ACTION_RENEW = 'renew';
export const ACTION_SNOOZE = 'snooze';
export const ACTION_UPDATE = 'update';
export const ACTION_LATER = 'later';
export const UPDATE_CATEGORY = 'update';

let handlerSet = false;

/** Shows reminders while the app is open, and sets the buttons in the current language */
export async function setUpNotifications(t: TFunction): Promise<void> {
  if (!notificationsSupported) return;
  if (!handlerSet) {
    handlerSet = true;
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  }
  // Also here: a phone set up before, or with onboarding skipped, may not have the channel yet
  if (Platform.OS === 'android')
    await createReminderChannel(t('remind.channel')).catch(() => undefined);
  const buttons = [
    {
      identifier: ACTION_RENEW,
      buttonTitle: t('remind.markRenewed'),
      options: { opensAppToForeground: true },
    },
    {
      identifier: ACTION_SNOOZE,
      buttonTitle: t('remind.remindTomorrow'),
      options: { opensAppToForeground: true },
    },
  ];
  await setNotificationCategoryAsync('renewal', buttons).catch(() => undefined);
  await setNotificationCategoryAsync('coverage', [buttons[1]!]).catch(() => undefined);
  await setNotificationCategoryAsync(UPDATE_CATEGORY, [
    {
      identifier: ACTION_UPDATE,
      buttonTitle: t('update.update'),
      options: { opensAppToForeground: true },
    },
    {
      identifier: ACTION_LATER,
      buttonTitle: t('update.later'),
      options: { opensAppToForeground: false },
    },
  ]).catch(() => undefined);
}
