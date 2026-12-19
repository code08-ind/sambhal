// Insights (FR-ORG-4): what was spent, by category, year and store, and how much is still covered
import type { CoverageStatus } from './coverage';
import { categories } from './items';
import type { ItemCategory } from './ownedTypes';

export interface InsightItem {
  category: ItemCategory;
  price_paise: number | null;
  purchase_date: string | null;
  store_name: string | null;
  /** Sold, given away, disposed or archived: the money was still spent, but cover no longer matters */
  inactive: boolean;
  lead: { status: CoverageStatus; kind: string } | null;
}

export interface Amount<K> {
  key: K;
  paise: number;
  /** Share of the total, 0 to 1 */
  share: number;
}

export interface Insights {
  total: number;
  /** Things with a price, which the total is made of */
  count: number;
  /** Things without a price, missing from the total */
  unpriced: number;
  includesInactive: boolean;
  /** Most spent first; only categories with spending */
  byCategory: Amount<ItemCategory>[];
  /** The last years up to now, oldest first, with empty years between; none when nothing was spent in them */
  byYear: Amount<number>[];
  firstYear: number;
  /** Spent before `firstYear` */
  earlier: number;
  /** Spent on things without a purchase date */
  undated: number;
  /** The stores most was spent at */
  topStores: Amount<string>[];
  otherStores: number;
  noStore: number;
  coverage: Record<CoverageStatus | 'none', number>;
}

const YEARS = 4;
const STORES = 3;

/** `period` narrows the spending; coverage is always as of today, for the things still owned */
export function insights(
  items: readonly InsightItem[],
  today: string,
  period: 'year' | 'all',
): Insights {
  const now = Number(today.slice(0, 4));
  const yearOf = (i: InsightItem) => (i.purchase_date ? Number(i.purchase_date.slice(0, 4)) : null);
  const inPeriod = items.filter((i) => period === 'all' || yearOf(i) === now);
  const priced = inPeriod.filter((i) => i.price_paise !== null); // ₹0 is a price: a gift
  const sum = (list: readonly InsightItem[]) => list.reduce((n, i) => n + (i.price_paise ?? 0), 0);
  const total = sum(priced);
  const amount = <K>(key: K, paise: number): Amount<K> => ({
    key,
    paise,
    share: total ? paise / total : 0,
  });

  // Last year shown is this one, or later if a date is ahead
  const dated = priced.filter((i) => yearOf(i) !== null);
  const years = dated.map((i) => yearOf(i)!);
  const last = Math.max(now, ...years);
  const first = Math.max(last - YEARS + 1, Math.min(last, ...years));

  // "croma " and "Croma" are one store, shown as it was first written
  const stores = new Map<string, { name: string; paise: number }>();
  let noStore = 0;
  for (const i of priced) {
    const name = i.store_name?.trim().replace(/\s+/g, ' ');
    if (!name) {
      noStore += i.price_paise ?? 0;
      continue;
    }
    const s = stores.get(name.toLowerCase()) ?? { name, paise: 0 };
    s.paise += i.price_paise ?? 0;
    stores.set(name.toLowerCase(), s);
  }
  const ranked = [...stores.values()].sort((a, b) => b.paise - a.paise);

  const coverage = { covered: 0, expiring: 0, expired: 0, none: 0 };
  for (const i of items) {
    // A return window alone isn't protection (as on Home)
    if (!i.inactive) coverage[i.lead && i.lead.kind !== 'return_window' ? i.lead.status : 'none']++;
  }

  return {
    total,
    count: priced.length,
    unpriced: inPeriod.filter((i) => i.price_paise === null).length,
    includesInactive: priced.some((i) => i.inactive),
    byCategory: categories
      .map((c) => amount(c, sum(priced.filter((i) => i.category === c))))
      .filter((a) => a.paise)
      .sort((a, b) => b.paise - a.paise),
    byYear: dated.some((i) => i.price_paise && yearOf(i)! >= first)
      ? Array.from({ length: last - first + 1 }, (_, n) =>
          amount(first + n, sum(dated.filter((i) => yearOf(i) === first + n))),
        )
      : [],
    firstYear: first,
    earlier: sum(dated.filter((i) => yearOf(i)! < first)),
    undated: sum(priced.filter((i) => yearOf(i) === null)),
    topStores: ranked.slice(0, STORES).map((s) => amount(s.name, s.paise)),
    otherStores: ranked.slice(STORES).reduce((n, s) => n + s.paise, 0),
    noStore,
    coverage,
  };
}
