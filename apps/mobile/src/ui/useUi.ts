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
