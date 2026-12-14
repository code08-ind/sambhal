// Notification permission (FR-AUTH-5). Asked once, on Allow notifications, after explaining why.
import {
  AndroidImportance,
  IosAuthorizationStatus,
  requestPermissionsAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';

/** Android channel for reminders. Android 13+ shows the permission prompt only once a channel exists. */
export const REMINDER_CHANNEL = 'reminders';

/** Shows the system prompt. True if reminders can be shown (iOS "provisional" counts). */
export async function askForNotifications(channelName: string): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await setNotificationChannelAsync(REMINDER_CHANNEL, {
        name: channelName,
        importance: AndroidImportance.HIGH,
      });
    }
    const result = await requestPermissionsAsync();
    return result.granted || result.ios?.status === IosAuthorizationStatus.PROVISIONAL;
  } catch {
    return false; // never block onboarding on the prompt; Settings can ask again later
  }
}
