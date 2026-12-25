// The app's own words (packages/shared/i18n), so the dashboard and the phone say the same thing
import { resources } from '@sambhal/shared/i18n';
import type { Translate } from '@sambhal/shared';
import type { Lang } from '@/site';

const sections = [
  'status',
  'items',
  'itemForm',
  'itemDetail',
  'coverage',
  'coverageKind',
  'docs',
  'service',
  'claim',
  'family',
  'common',
  'review',
  'calendar',
  'renewals',
  'repeat',
  'settings',
  'privacy',
  'exportData',
  'plans',
  'app',
  'paper',
  'receipt',
] as const;
/** What the claim document says, in the brand's language */
const claimSections = [
  'app',
  'paper',
  'claim',
  'docs',
  'coverageKind',
  'itemDetail',
  'shareLink',
  'status',
] as const;
type Section = (typeof resources)['en']['translation'];
export type Words = Pick<Section, (typeof sections)[number]>;
/** The page's language, and both languages for the message to the brand */
export interface PageWords {
  page: Words;
  claim: Record<Lang, Pick<Section, (typeof claimSections)[number]>>;
}

const claimWords = (lang: Lang) =>
  Object.fromEntries(
    claimSections.map((s) => [s, resources[lang].translation[s]]),
  ) as unknown as PageWords['claim'][Lang];

/** Runs while the pages are built, so a page carries only the words it needs */
export function pickWords(lang: Lang): PageWords {
  const all = resources[lang].translation;
  return {
    page: Object.fromEntries(sections.map((s) => [s, all[s]])) as unknown as Words,
    claim: { en: claimWords('en'), hi: claimWords('hi') },
  };
}

/** The page of a shared thing needs only a few */
export function sharedWords(lang: Lang) {
  const { status, claim, coverageKind, itemDetail, handover, service, shareLink } =
    resources[lang].translation;
  return {
    status,
    coverageKind,
    handover,
    claim: {
      years_one: claim.years_one,
      years_other: claim.years_other,
      months_one: claim.months_one,
      months_other: claim.months_other,
      serial: claim.serial,
      modelLine: claim.modelLine,
    },
    itemDetail: { part: itemDetail.part },
    shareLink: {
      left: shareLink.left,
      daysLeft_one: shareLink.daysLeft_one,
      daysLeft_other: shareLink.daysLeft_other,
    },
    service: { title: service.title, underWarranty: service.underWarranty },
  };
}
export type SharedWords = ReturnType<typeof sharedWords>;

/** Looks strings up the way i18next does: dotted keys, {{values}}, and _one / _other by `count` */
export function translator(words: object, lang: Lang): Translate {
  const plural = new Intl.PluralRules(lang);
  const find = (key: string) =>
    key
      .split('.')
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], words);
  return (key: string, values: Record<string, unknown> = {}) => {
    // i18next's context: `{ context: 'none' }` picks `key_none` when there is one
    const exact =
      (typeof values.context === 'string' ? find(`${key}_${values.context}`) : undefined) ??
      find(key);
    const found =
      typeof values.count === 'number'
        ? (find(`${key}_${plural.select(values.count)}`) ?? exact)
        : exact;
    if (typeof found !== 'string') return key;
    return found.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(values[k] ?? ''));
  };
}
