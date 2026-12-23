import { hindi, phoneType as type, simpleMode } from '@sambhal/tokens';
import type { Language } from '@sambhal/shared/i18n';
import type { TextStyle } from 'react-native';
import { type UiMode, usePrefs } from '@/prefs/store';

export type TypeVariant = keyof typeof type;
export type Weight = '400' | '500' | '600';

/** Font family names registered in app/_layout.tsx (useFonts) */
export const fontFamilies: Record<Language, Record<Weight, string>> = {
  en: { '400': 'DMSans_400Regular', '500': 'DMSans_500Medium', '600': 'DMSans_600SemiBold' },
  hi: {
    '400': 'NotoSansDevanagari_400Regular',
    '500': 'NotoSansDevanagari_500Medium',
    '600': 'NotoSansDevanagari_600SemiBold',
  },
};

/** Page titles and big numbers, as the website's headings. One weight is enough for them. */
export const headingFamilies: Record<Language, string> = {
  en: 'AnekLatin_600SemiBold',
  hi: 'AnekDevanagari_600SemiBold',
};
const HEADINGS: readonly TypeVariant[] = ['metricXl', 'metricL', 'display', 'title'];

/**
 * Size, line height, tracking and font for a type token (06_DESIGN_DOC.md sections 3.2 to 3.4):
 * Hindi adds 4 to the line height and drops negative tracking; Simple Mode scales text by 1.2,
 * line height by 1.05 more, and uses at least weight 500. "Make text bigger" (Help) adds 15% a step;
 * useUi re-renders the callers when it changes.
 */
export function textStyle(
  variant: TypeVariant,
  language: Language,
  mode: UiMode,
  weight?: Weight,
  boost: number = usePrefs.getState().textBoost,
): TextStyle {
  const t = type[variant];
  const simple = mode === 'simple';
  const scale = (simple ? simpleMode.textScale : 1) * (1 + 0.15 * boost);
  const size = Math.round(t.size * scale);
  let line = Math.round(t.line * scale * (simple ? simpleMode.lineScale : 1));
  if (language === 'hi') line += hindi.lineHeightAdd;
  let w = (weight ?? t.weight) as Weight;
  if (simple && w === '400') w = '500';
  return {
    fontFamily: HEADINGS.includes(variant) ? headingFamilies[language] : fontFamilies[language][w],
    fontSize: size,
    lineHeight: line,
    letterSpacing: language === 'hi' ? hindi.tracking : Math.round(t.size * t.tracking * 100) / 100,
  };
}
