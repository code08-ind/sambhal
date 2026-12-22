// The claim kit's words (FR-CLM-3): the message to the brand
import { formatDate } from './format';
import type { Language } from './i18n';
import { BRANDS } from './billText';
import type { Translate } from './items';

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

/**
 * The item's maker: its brand, else a brand we know in its name ("LG Washing Machine" -> "LG"), else
 * '' (never a guess from the first word: "Study table" is not a brand). `known`: more brands, such as
 * those we hold service numbers for.
 */
export function makerOf(
  item: { brand: string | null; name: string },
  known: readonly string[] = [],
): string {
  if (item.brand?.trim()) return item.brand.trim();
  const padded = ` ${item.name.trim().toLowerCase()} `;
  return (
    [...BRANDS, ...known]
      .filter((b) => padded.includes(` ${b.toLowerCase()} `))
      .sort((a, b) => b.length - a.length)[0] ?? ''
  );
}

/**
 * Whom to address a claim or complaint to: the maker, else the shop ("Old mixer" from Croma ->
 * "Croma"), else '' (the words then name no one: see `brandContext`).
 */
export function brandOf(
  item: { brand: string | null; name: string; store_name?: string | null },
  known: readonly string[] = [],
): string {
  return makerOf(item, known) || item.store_name?.trim() || '';
}

/** Options for a string with {{brand}}: when there is none, i18next picks its `_none` form */
export const brandContext = (brand: string) =>
  brand ? { brand } : { brand: '', context: 'none' as const };

/** `t` must look up strings in `language` */
export function claimMessage(f: KitFacts, language: Language, t: Translate): string {
  const ids = [
    f.model ? t('claim.msgModel', { model: f.model }) : null,
    f.serial ? t('claim.msgSerial', { serial: f.serial }) : null,
  ].filter(Boolean);
  const parts = [
    t('claim.msgHello', brandContext(f.brand)),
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
