// The phone's own speech recogniser (FR-CAP-8). Sambhal never records or sends sound itself.
import type { Language } from '@sambhal/shared/i18n';
import { spokenHints } from '@sambhal/shared';
import { ExpoSpeechRecognitionModule as Speech } from 'expo-speech-recognition';
import { Platform } from 'react-native';

export { useSpeechRecognitionEvent } from 'expo-speech-recognition';

const locales: Record<Language, string> = { en: 'en-IN', hi: 'hi-IN' };

/** Some phones have no speech service at all */
export function voiceAvailable(): boolean {
  try {
    return Speech.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** The browser asks by itself when listening starts */
const web = Platform.OS === 'web';

export const microphoneAllowed = async (): Promise<boolean> =>
  web ? false : (await Speech.getPermissionsAsync()).granted;

export const askForMicrophone = async (): Promise<boolean> =>
  web || (await Speech.requestPermissionsAsync()).granted;

/** Whether this language can be understood without sending the sound anywhere */
export async function worksOffline(language: Language): Promise<boolean> {
  if (web || !Speech.supportsOnDeviceRecognition()) return false;
  try {
    const { installedLocales } = await Speech.getSupportedLocales({});
    return installedLocales.some((l) => l.replace('_', '-') === locales[language]);
  } catch {
    return false;
  }
}

export function listen(language: Language, onDevice: boolean): void {
  Speech.start({
    lang: locales[language],
    interimResults: true,
    maxAlternatives: 1,
    continuous: false,
    requiresOnDeviceRecognition: onDevice,
    contextualStrings: [...spokenHints],
    iosTaskHint: 'dictation',
    // People stop to think about the price or the date
    androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 3000 },
    volumeChangeEventOptions: { enabled: true, intervalMillis: 150 },
  });
}

/** Ends the sentence; the last words still arrive */
export const finish = () => Speech.stop();
/** Drops it */
export const cancel = () => Speech.abort();
