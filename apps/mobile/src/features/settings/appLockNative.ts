// The phone's own lock (fingerprint, face, or the phone PIN as fallback) and hiding the screen.
import { authenticateAsync, getEnrolledLevelAsync, SecurityLevel } from 'expo-local-authentication';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { Platform } from 'react-native';

/** True when the phone has a screen lock that can unlock Sambhal */
export async function canLock(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await getEnrolledLevelAsync()) !== SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/**
 * True only when the phone says it has no screen lock (it was removed after App lock was turned on).
 * Not knowing is not enough: that must never open Sambhal.
 */
export async function nothingToUnlockWith(): Promise<boolean> {
  try {
    return (await getEnrolledLevelAsync()) === SecurityLevel.NONE;
  } catch {
    return false;
  }
}

/** Shows the phone's unlock prompt; the phone PIN works when biometrics fail */
export async function unlock(prompt: string): Promise<boolean> {
  try {
    const r = await authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}

/** `what`: why, so one screen's reason to hide doesn't end another's */
export async function hideScreen(hide: boolean, what = 'sambhal-lock'): Promise<void> {
  if (Platform.OS === 'web') return;
  await (hide ? preventScreenCaptureAsync(what) : allowScreenCaptureAsync(what)).catch(
    () => undefined,
  );
}
