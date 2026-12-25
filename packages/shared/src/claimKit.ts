// The claim kit's words (FR-CLM-3): the message to the brand
import { formatDate, formatMoney } from './format';
import { esc, type Paper, paperFacts, paperSection } from './paper';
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

const COMPANY =
  /^(electronics|india|indian|pvt|private|ltd|limited|inc|corp|corporation|company|co|of)$/i;
/** The brand as people and maps say it: "LG Electronics India Pvt. Ltd." -> "LG" */
export function shortBrand(brand: string): string {
  const words = brand.trim().split(/\s+/);
  while (words.length > 1 && COMPANY.test(words.at(-1)!.replace(/[^a-z]/gi, ''))) words.pop();
  return words.join(' ').replace(/[,\s]+$/, '');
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
    t(f.coveredUntil ? 'claim.msgItem' : 'claim.msgItemHelp', {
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
  // "... is covered until 5 Jan 2027." has its full stop; without a warranty the sentence ends here
  const about = parts.join(' ') + (f.coveredUntil ? '' : language === 'hi' ? '।' : '.');
  return [about, fault, t('claim.msgAsk')]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .replace(/ ,/g, ',')
    .trim();
}

/** What the claim document says besides the message's facts. All of it may be missing. */
export interface KitMore {
  /** The person's own details, as their profile has them */
  customer?: { name?: string | null; phone?: string | null; email?: string | null };
  /** The maker, when it is known ("" when only the shop is) */
  maker?: string;
  gstin?: string | null;
  pricePaise?: number | null;
  warranty?: {
    kind: string;
    from: string | null;
    left: string | null;
    provider?: string | null;
    number?: string | null;
  } | null;
  /** The problem's photo, as a data: address */
  photo?: string | null;
  /** What follows the first page ("Invoice", "Warranty card") */
  attached?: readonly string[];
  reference?: string;
  /** 'YYYY-MM-DD' */
  today: string;
}

/** The claim as a document: who, what, the warranty, the problem, the request, and what is attached */
export function kitPaper(
  f: KitFacts,
  more: KitMore,
  message: string,
  language: Language,
  t: Translate,
): Paper {
  const day = (d: string | null | undefined) => (d ? formatDate(d, language) : null);
  const w = more.warranty;
  const attached = [more.photo ? t('claim.pdf.photo') : null, ...(more.attached ?? [])].filter(
    (a): a is string => !!a,
  );
  return {
    title: t(f.coveredUntil ? 'claim.kitTitle' : 'claim.serviceTitle'),
    sub: [f.brand ? t('claim.pdf.to', { brand: f.brand }) : null, f.name]
      .filter(Boolean)
      .join(' · '),
    date: formatDate(more.today, language),
    reference: more.reference,
    body: [
      paperSection(
        t('claim.pdf.customer'),
        paperFacts([
          [t('claim.pdf.name'), more.customer?.name],
          [t('claim.pdf.phone'), more.customer?.phone],
          [t('claim.pdf.email'), more.customer?.email],
        ]),
      ),
      paperSection(
        t('claim.pdf.product'),
        paperFacts([
          [t('claim.item'), f.name],
          [t('claim.pdf.brand'), more.maker],
          [t('claim.model'), f.model],
          [t('claim.serial'), f.serial],
          [t('claim.pdf.boughtOn'), day(f.boughtOn)],
          [t('claim.pdf.shop'), f.store],
          [t('claim.pdf.gstin'), more.gstin],
          [t('claim.pdf.price'), more.pricePaise == null ? null : formatMoney(more.pricePaise)],
        ]),
      ),
      paperSection(
        t('claim.pdf.warranty'),
        f.coveredUntil
          ? paperFacts([
              [t('claim.pdf.kind'), [w?.kind, w?.provider].filter(Boolean).join(' · ')],
              [t('claim.pdf.policy'), w?.number],
              [t('claim.pdf.from'), day(w?.from)],
              [t('claim.pdf.until'), day(f.coveredUntil)],
              [t('claim.pdf.left'), w?.left],
            ])
          : '',
      ),
      paperSection(
        t('claim.pdf.problem'),
        f.fault.trim() || more.photo
          ? `${f.fault.trim() ? `<div class="box">${esc(f.fault.trim())}</div>` : ''}${more.photo ? `<img class="photo" src="${more.photo}"/>` : ''}`
          : '',
      ),
      paperSection(
        t('claim.pdf.request'),
        `<div>${esc(t(f.coveredUntil ? 'claim.pdf.ask' : 'claim.pdf.askService'))}</div>`,
      ),
      paperSection(t('claim.pdf.message'), `<div class="box">${esc(message)}</div>`),
      paperSection(
        t('claim.pdf.attached'),
        attached.length ? `<ol>${attached.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>` : '',
      ),
      `<div class="sign"><p class="sub">${esc(t('claim.pdf.true'))}</p><table style="margin-top:36px"><tr><td><div class="line">${esc([t('claim.pdf.signature'), more.customer?.name].filter(Boolean).join(': '))}</div></td><td><div class="line">${esc(t('paper.date'))}</div></td></tr></table></div>`,
    ].join(''),
  };
}
