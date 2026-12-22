import { useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Language } from '@sambhal/shared/i18n';
import { usePrefs } from '@/prefs/store';

/** What every UI component needs: strings, language and mode */
export function useUi() {
  const { t, i18n } = useTranslation();
  const language: Language = i18n.language === 'hi' ? 'hi' : 'en';
  const mode = usePrefs((s) => s.uiMode);
  usePrefs((s) => s.textBoost); // textStyle reads it
  return { t, language, mode, simple: mode === 'simple' };
}

/**
 * Not much room beside things: a small phone, larger text, or Simple Mode. What stands at the end of a
 * row (a date, a value) then goes under the words, which would otherwise be cut to a few letters.
 */
export function useTight(): boolean {
  const { simple } = useUi();
  const bigger = usePrefs((s) => s.textBoost > 0);
  const { width, fontScale } = useWindowDimensions();
  return simple || bigger || width < 380 || fontScale > 1.15;
}
