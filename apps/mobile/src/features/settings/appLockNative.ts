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

/** Shows the phone's unlock prompt; the phone PIN works when biometrics fail */
export async function unlock(prompt: string): Promise<boolean> {
  try {
    const r = await authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}

export async function hideScreen(hide: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  await (
    hide ? preventScreenCaptureAsync('sambhal-lock') : allowScreenCaptureAsync('sambhal-lock')
  ).catch(() => undefined);
}
