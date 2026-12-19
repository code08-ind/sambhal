// The claim kit's words (FR-CLM-3): the message to the brand
import { formatDate } from './format';
import type { Language } from './i18n';
import { BRANDS } from './billText';
import { guessCategory, type Translate } from './items';

export interface KitFacts {
  brand: string;
  name: string;
  model: string | null;
  serial: string | null;
  boughtOn: string | null;
  store: string | null;
  coveredUntil: string | null;
  fault: string;
}

/** First words that can't be a brand: "Old mixer", "मेरा फ्रिज" */
const NOT_BRAND =
  /^(old|new|my|our|the|an?|no|big|small|double|single|kitchen|bedroom|home|पुराना|पुरानी|नया|नई|मेरा|मेरी|हमारा|हमारी|\d.*)$/i;

/**
 * Whom to address: the item's brand, else a brand in its name ("LG Washing Machine" -> "LG"), else the
 * first word if it could be one, else the shop ("Old mixer" from Croma -> "Croma").
 */
export function brandOf(item: {
  brand: string | null;
  name: string;
  store_name?: string | null;
}): string {
  const name = item.name.trim();
  if (item.brand?.trim()) return item.brand.trim();
  const padded = ` ${name.toLowerCase()} `;
  const known = BRANDS.filter((b) => padded.includes(` ${b.toLowerCase()} `)).sort(
    (a, b) => b.length - a.length,
  )[0];
  if (known) return known;
  const first = name.split(/\s+/)[0] ?? '';
  const couldBe = first && !NOT_BRAND.test(first) && guessCategory(first) === null;
  return (couldBe ? first : item.store_name?.trim()) || first || name;
}

/** `t` must look up strings in `language` */
export function claimMessage(f: KitFacts, language: Language, t: Translate): string {
  const ids = [
    f.model ? t('claim.msgModel', { model: f.model }) : null,
    f.serial ? t('claim.msgSerial', { serial: f.serial }) : null,
  ].filter(Boolean);
  const parts = [
    t('claim.msgHello', { brand: f.brand }),
    t('claim.msgItem', {
      name: f.name,
      ids: ids.length ? ` (${ids.join(', ')})` : '',
    }),
    f.boughtOn
      ? t(f.store ? 'claim.msgBoughtAt' : 'claim.msgBought', {
          date: formatDate(f.boughtOn, language),
          store: f.store,
        })
      : null,
    f.coveredUntil ? t('claim.msgCovered', { date: formatDate(f.coveredUntil, language) }) : null,
  ].filter(Boolean);
  const fault = f.fault.trim()
    ? f.fault.trim().replace(/[.।]?$/, language === 'hi' ? '।' : '.')
    : '';
  return [parts.join(' '), fault, t('claim.msgAsk')]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The kit's cover page: what each fact is called, and the fact. Facts that aren't known are left out. */
export function kitRows(f: KitFacts, language: Language, t: Translate): [string, string][] {
  const rows: [string, string | null][] = [
    [t('claim.item'), f.name],
    [t('claim.model'), f.model],
    [t('claim.serial'), f.serial],
    [
      t('claim.bought'),
      f.boughtOn ? [formatDate(f.boughtOn, language), f.store].filter(Boolean).join(' · ') : null,
    ],
    [t('claim.coveredUntil'), f.coveredUntil ? formatDate(f.coveredUntil, language) : null],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
