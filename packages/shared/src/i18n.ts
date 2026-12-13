import en from '../i18n/en.json';
import hi from '../i18n/hi.json';

export const languages = ['en', 'hi'] as const;
export type Language = (typeof languages)[number];

/** i18next resources: one `translation` namespace per language */
export const resources = {
  en: { translation: en },
  hi: { translation: hi },
} as const;

export type Strings = typeof en;
