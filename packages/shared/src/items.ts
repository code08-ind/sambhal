// What the app and the web dashboard both work out about items: which coverage speaks for an item,
// filters and sorting, a look-alike already saved, and what the name says the thing is.
import { type CoverageStatus, coverageStatus, remainingShare } from './coverage';
import { addDays, daysBetween, monthsLeft } from './dates';
import type { ItemCategory } from './ownedTypes';

/** i18next's `t`, or anything that looks up the shared strings the same way */
export interface Translate {
  (key: string): string;
  (key: string, values: Record<string, unknown>): string;
}

/** Item categories (the database's list; 02_DB_DESIGN.md, items.category) */
export const categories = [
  'appliance',
  'electronics',
  'vehicle',
  'furniture',
  'gadget',
  'other',
] as const satisfies readonly ItemCategory[];
export const asCategory = (c: string): ItemCategory =>
  (categories as readonly string[]).includes(c) ? (c as ItemCategory) : 'other';

// Coverages ---------------------------------------------------------------------------------------

export interface CoverageDates {
  kind: string;
  starts_on: string;
  ends_on: string;
}

/** A coverage with today's status worked out */
export type WithStatus<C> = C & {
  status: CoverageStatus;
  /** Days from today to the last covered day; negative once ended */
  daysLeft: number;
  /** Share of the period still to come, 0 to 1 */
  share: number;
};

export function coverageNow<C extends CoverageDates>(c: C, today: string): WithStatus<C> {
  return {
    ...c,
    status: coverageStatus(c.ends_on, today),
    daysLeft: daysBetween(today, c.ends_on),
    share: remainingShare(c.starts_on, c.ends_on, today),
  };
}

const longest = <C extends CoverageDates>(list: readonly C[]): C | null =>
  list.reduce<C | null>((best, c) => (!best || c.ends_on > best.ends_on ? c : best), null);

/**
 * The coverage that speaks for the whole item on cards and in filters: among whole-item coverages
 * (not part warranties), the one that lasts longest, since that is what keeps the item covered.
 * Falls back to part warranties when there is nothing else.
 */
export function leadCoverage<C extends CoverageDates>(list: readonly C[]): C | null {
  return longest(list.filter((c) => c.kind !== 'part_warranty')) ?? longest(list);
}

/** In place: the lead first, then whole-item coverages (longest last-day first), then part warranties */
export function sortCoverages<C extends CoverageDates>(list: C[]): C[] {
  const lead = leadCoverage(list);
  const rank = (c: C) => (c === lead ? 0 : c.kind === 'part_warranty' ? 2 : 1);
  return list.sort((a, b) => rank(a) - rank(b) || b.ends_on.localeCompare(a.ends_on));
}

/**
 * The coverage a claim is made on: the whole-item warranty (or extended warranty, AMC, insurance)
 * that runs longest and is still live; else the latest one that ended. Return windows and part
 * warranties don't count.
 */
export function claimCoverageOf<C extends CoverageDates & { status: CoverageStatus }>(
  list: readonly C[],
): { coverage: C | null; live: boolean } {
  const usable = list.filter((c) => c.kind !== 'return_window' && c.kind !== 'part_warranty');
  const live = longest(usable.filter((c) => c.status !== 'expired'));
  return live ? { coverage: live, live: true } : { coverage: longest(usable), live: false };
}

/** "Motor (part warranty)" or "Extended warranty" */
export const coverageTitle = (c: { kind: string; part_name: string | null }, t: Translate) =>
  c.kind === 'part_warranty' && c.part_name
    ? t('itemDetail.part', { part: c.part_name })
    : t(`coverageKind.${c.kind}`);

/** Time left in the largest unit that reads well: "9 yrs left", "5 months left", "20 days left" */
export function timeLeft(daysLeft: number, t: Translate): string {
  if (daysLeft === 0) return t('status.lastDay');
  if (daysLeft >= 730) return t('itemDetail.yearsLeft', { count: Math.floor(daysLeft / 365) });
  if (daysLeft >= 90) return t('itemDetail.monthsLeft', { count: Math.floor(daysLeft / 30) });
  return t('status.daysLeft', { count: daysLeft });
}

/**
 * For a buyer: "1 year 8 months left", or days in the last month. `long` says what is left, for a page
 * that stands on its own: "1 year 8 months of warranty left".
 */
export function warrantyLeft(
  c: { ends_on: string; daysLeft: number },
  today: string,
  t: Translate,
  long = false,
): string {
  const months = monthsLeft(today, addDays(c.ends_on, 1)); // the last day counts
  if (!months)
    return c.daysLeft
      ? t(long ? 'shareLink.daysLeft' : 'status.daysLeft', { count: c.daysLeft })
      : t('status.lastDay');
  const years = Math.floor(months / 12);
  const time = [
    years ? t('claim.years', { count: years }) : null,
    months % 12 ? t('claim.months', { count: months % 12 }) : null,
  ];
  return t(long ? 'shareLink.left' : 'handover.left', { time: time.filter(Boolean).join(' ') });
}

/** Show the count of days on a covered item when this close to the end (the designs show "41 days left") */
const SHOW_DAYS_WITHIN = 60;

/** Status chip text for a card: "20 days left", "Covered", "Expired" */
export function leadLabel(lead: { status: CoverageStatus; daysLeft: number }, t: Translate) {
  if (lead.status === 'expired') return t('status.expired');
  if (lead.daysLeft === 0) return t('status.lastDay');
  if (lead.status === 'expiring' || lead.daysLeft <= SHOW_DAYS_WITHIN) {
    return t('status.daysLeft', { count: lead.daysLeft });
  }
  return t('status.covered');
}

/** What happened to an inactive item ("Sold", "Archived") */
export const inactiveLabel = (
  item: { status: string; archived_at: string | null },
  t: Translate,
): string => t(`items.state.${item.archived_at ? 'archived' : item.status}`);

// Filters and sorting -----------------------------------------------------------------------------

export type StatusFilter = 'all' | CoverageStatus;
export type VaultFilter = 'both' | 'me' | 'family';
export type SortBy = 'expiry' | 'recent' | 'price';

export interface ItemFilters {
  status: StatusFilter;
  categories: ItemCategory[];
  rooms: string[];
  vault: VaultFilter;
  sort: SortBy;
}

export const noFilters: ItemFilters = {
  status: 'all',
  categories: [],
  rooms: [],
  vault: 'both',
  sort: 'expiry',
};

export interface ListedItem {
  name: string;
  category: ItemCategory;
  room: string | null;
  price_paise: number | null;
  created_at: string;
  /** In the family vault */
  shared: boolean;
  lead: { status: CoverageStatus; ends_on: string } | null;
}

export function applyFilters<I extends ListedItem>(list: readonly I[], f: ItemFilters): I[] {
  const out = list.filter(
    (i) =>
      (f.status === 'all' || i.lead?.status === f.status) &&
      (!f.categories.length || f.categories.includes(i.category)) &&
      (!f.rooms.length || (i.room !== null && f.rooms.includes(i.room))) &&
      (f.vault === 'both' || i.shared === (f.vault === 'family')),
  );
  const byExpiry = (a: I, b: I) => {
    // Soonest last day first; expired ones (already past) after the live ones; no coverage last
    const key = (i: I) => (!i.lead ? 3 : i.lead.status === 'expired' ? 2 : 1);
    return (
      key(a) - key(b) ||
      (a.lead && b.lead
        ? key(a) === 2
          ? b.lead.ends_on.localeCompare(a.lead.ends_on)
          : a.lead.ends_on.localeCompare(b.lead.ends_on)
        : 0) ||
      a.name.localeCompare(b.name)
    );
  };
  const sorters: Record<SortBy, (a: I, b: I) => number> = {
    expiry: byExpiry,
    recent: (a, b) => b.created_at.localeCompare(a.created_at),
    price: (a, b) => (b.price_paise ?? -1) - (a.price_paise ?? -1) || byExpiry(a, b),
  };
  return out.sort(sorters[f.sort]);
}

/** How many filters are on (for the filter button's badge) */
export function activeFilterCount(f: ItemFilters): number {
  return (
    (f.status === 'all' ? 0 : 1) +
    f.categories.length +
    f.rooms.length +
    (f.vault === 'both' ? 0 : 1)
  );
}

/** Rooms in use, for filter chips, most used first */
export function roomsInUse(list: readonly { room: string | null }[]): string[] {
  const count = new Map<string, number>();
  for (const i of list) {
    const r = i.room?.trim();
    if (r) count.set(r, (count.get(r) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([r]) => r);
}

// The same bill twice -----------------------------------------------------------------------------

export interface BillFacts {
  name: string;
  store_name?: string | null;
  purchase_date?: string | null;
  price_paise?: number | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase().replace(/\s+/g, ' ') ===
  (b ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * A saved item from the same shop, day and amount (FR-CAP-9): perhaps the same bill twice. All three
 * must be there. One with the same name comes first.
 */
export function similarItem<I extends BillFacts>(
  saved: readonly I[],
  f: BillFacts,
): { item: I; sameName: boolean } | null {
  if (!f.store_name?.trim() || !f.purchase_date || !f.price_paise) return null;
  const found = saved
    .filter(
      (i) =>
        i.purchase_date === f.purchase_date &&
        i.price_paise === f.price_paise &&
        same(i.store_name, f.store_name),
    )
    .map((item) => ({ item, sameName: same(item.name, f.name) }));
  return found.find((s) => s.sameName) ?? found[0] ?? null;
}

// What the name says it is ------------------------------------------------------------------------

/** One icon each (apps/mobile items/look.ts, apps/web ItemIcon.tsx) */
export type ItemLook =
  | 'fridge'
  | 'washer'
  | 'ac'
  | 'tv'
  | 'purifier'
  | 'battery'
  | 'kitchen'
  | 'laptop'
  | 'phone'
  | 'bike'
  | 'car'
  | 'furniture'
  | 'papers'
  | 'policy'
  | 'jewel'
  | 'other';

// Words in the name that say what it is, English and Hindi (checked in order)
const byName: readonly [RegExp, ItemLook, ItemCategory][] = [
  [/fridge|refrigerator|फ़्रिज|फ्रिज/i, 'fridge', 'appliance'],
  [/washing|washer|वॉशिंग/i, 'washer', 'appliance'],
  [/\b(ac|a\/c)\b|air ?condition|एसी/i, 'ac', 'appliance'],
  [/\btv\b|television|bravia|टीवी/i, 'tv', 'electronics'],
  [/purifier|\bro\b|प्यूरीफायर/i, 'purifier', 'appliance'],
  [/inverter|battery|इन्वर्टर/i, 'battery', 'electronics'],
  [/mixer|grinder|microwave|oven|cooker|kettle|मिक्सर/i, 'kitchen', 'appliance'],
  [/laptop|macbook|लैपटॉप/i, 'laptop', 'electronics'],
  [/phone|iphone|galaxy|pixel|फ़ोन|फोन/i, 'phone', 'gadget'],
  [/scooter|bike|activa|motorcycle|बाइक|स्कूटर/i, 'bike', 'vehicle'],
  [/\bcar\b|kia|maruti|hyundai|कार/i, 'car', 'vehicle'],
  [/sofa|bed|table|chair|wardrobe|सोफ़ा|सोफा/i, 'furniture', 'furniture'],
  [/passport|aadhaar|licen[cs]e|certificate|\bdeed\b|पासपोर्ट|आधार|लाइसेंस/i, 'papers', 'other'],
  [/polic(y|ies)|insurance|पॉलिसी|बीमा/i, 'policy', 'other'],
  [/jewel|\bgold\b|necklace|bangle|\bring\b|गहने|ज़ेवर|सोने/i, 'jewel', 'other'],
];

const byCategory: Record<ItemCategory, ItemLook> = {
  appliance: 'fridge',
  electronics: 'tv',
  vehicle: 'car',
  furniture: 'furniture',
  gadget: 'phone',
  other: 'other',
};

export const itemLook = (name: string, category: ItemCategory): ItemLook =>
  byName.find(([re]) => re.test(name))?.[1] ?? byCategory[category];

/** A category from the name ("Samsung fridge" -> appliance), or null when the name doesn't say */
export const guessCategory = (name: string): ItemCategory | null =>
  byName.find(([re]) => re.test(name))?.[2] ?? null;
