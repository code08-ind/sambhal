// A light tap when something is saved or a claim step is done (05_TECH_STACK.md). Never the only sign:
// the screen always says it too.
import { notificationAsync, NotificationFeedbackType } from 'expo-haptics';

export function doneTap(): void {
  // Nothing to feel on some tablets and in the browser
  notificationAsync(NotificationFeedbackType.Success).catch(() => undefined);
}
