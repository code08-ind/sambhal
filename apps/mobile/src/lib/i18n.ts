import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources, type Language } from '@sambhal/shared/i18n';
import { usePrefs } from '@/prefs/store';

/** Hindi when the phone is set to Hindi, otherwise English. The Welcome screen and Settings can change it. */
export function deviceLanguage(): Language {
  return getLocales()[0]?.languageCode === 'hi' ? 'hi' : 'en';
}

if (!i18n.isInitialized) {
  // eslint-disable-next-line import/no-named-as-default-member -- i18next's documented setup
  void i18n.use(initReactI18next).init({
    resources,
    lng: usePrefs.getState().language ?? deviceLanguage(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false }, // React already escapes text
    returnNull: false,
  });
}

export default i18n;

/** Changes the language everywhere at once and remembers it (FR-AUTH-2) */
export function setLanguage(language: Language): void {
  usePrefs.getState().setLanguage(language);
  // eslint-disable-next-line import/no-named-as-default-member -- the instance method, as i18next documents
  void i18n.changeLanguage(language);
}
