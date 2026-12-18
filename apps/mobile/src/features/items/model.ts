// Items and their coverages on the phone (MVP step 2; FR-ITEM-1, 2, 3, 5, 7; FR-CAP-5).
// Reads are synchronous queries on the device database; writes go through saveRow / deleteRow so
// they sync, then signal screens to re-read.
import { type CoverageStatus, coverageStatus, daysBetween, remainingShare } from '@sambhal/shared';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import {
  claim_events,
  claims,
  coverages,
  documents,
  items,
  renewals,
  service_events,
  vaults,
} from '@/db/schema';
import { deleteRenewal } from '@/features/renewals/model';
import type { Db } from '@/db/types';
import { newId } from '@/sync/ids';
import { deleteRow, saveRow } from '@/sync/local';
import { unbackedItems } from '@/sync/requeue';

export type Item = typeof items.$inferSelect;
export type Coverage = typeof coverages.$inferSelect;
export type CoverageKind = Coverage['kind'];
export type ItemStatus = Item['status'];

/** Item categories (the database's list; 02_DB_DESIGN.md, items.category) */
export const categories = [
  'appliance',
  'electronics',
  'vehicle',
  'furniture',
  'gadget',
  'other',
] as const;
export type Category = (typeof categories)[number];
export const asCategory = (c: string): Category =>
  (categories as readonly string[]).includes(c) ? (c as Category) : 'other';

/** A coverage with today's status worked out */
export interface CoverageNow extends Coverage {
  status: CoverageStatus;
  /** Days from today to the last covered day; negative once ended */
  daysLeft: number;
  /** Share of the period still to come, 0 to 1 */
  share: number;
}

export function coverageNow(c: Coverage, today: string): CoverageNow {
  return {
    ...c,
    status: coverageStatus(c.ends_on, today),
    daysLeft: daysBetween(today, c.ends_on),
    share: remainingShare(c.starts_on, c.ends_on, today),
  };
}

/**
 * The coverage that speaks for the whole item on cards and in filters: among whole-item coverages
 * (not part warranties), the one that lasts longest, since that is what keeps the item covered.
 * Falls back to part warranties when there is nothing else.
 */
export function leadCoverage(list: readonly CoverageNow[]): CoverageNow | null {
  const whole = list.filter((c) => c.kind !== 'part_warranty');
  const pool = whole.length ? whole : list;
  let best: CoverageNow | null = null;
  for (const c of pool) if (!best || c.ends_on > best.ends_on) best = c;
  return best;
}

export interface ItemSummary extends Item {
  category: Category;
  lead: CoverageNow | null;
  /** Sold, given away, disposed or archived: listed apart, no reminders */
  inactive: boolean;
  /** Over the free plan's limit: on this phone only */
  unbacked: boolean;
  /** In the family vault */
  shared: boolean;
}

/** All items on the phone (not deleted), with their lead coverage for `today` */
export function listItems(db: Db, today: string): ItemSummary[] {
  const rows = db.select().from(items).where(isNull(items.deleted_at)).all();
  if (!rows.length) return [];
  const covs = db
    .select()
    .from(coverages)
    .where(
      and(
        isNull(coverages.deleted_at),
        inArray(
          coverages.item_id,
          rows.map((r) => r.id),
        ),
      ),
    )
    .all();
  const byItem = new Map<string, CoverageNow[]>();
  for (const c of covs) {
    const list = byItem.get(c.item_id) ?? [];
    list.push(coverageNow(c, today));
    byItem.set(c.item_id, list);
  }
  const unbacked = unbackedItems(db);
  const family = new Set(
    db
      .select({ id: vaults.id })
      .from(vaults)
      .where(eq(vaults.kind, 'family'))
      .all()
      .map((v) => v.id),
  );
  return rows.map((r) => ({
    ...r,
    category: asCategory(r.category),
    lead: leadCoverage(byItem.get(r.id) ?? []),
    inactive: r.status !== 'active' || r.archived_at !== null,
    unbacked: unbacked.has(r.id),
    shared: family.has(r.vault_id),
  }));
}

export interface ItemDetail {
  item: Item & { category: Category };
  /** Whole-item coverages first (longest last-day first), then part warranties */
  coverages: CoverageNow[];
  lead: CoverageNow | null;
}

export function getItem(db: Db, id: string, today: string): ItemDetail | null {
  const item = db
    .select()
    .from(items)
    .where(and(eq(items.id, id), isNull(items.deleted_at)))
    .get();
  if (!item) return null;
  const list = db
    .select()
    .from(coverages)
    .where(and(eq(coverages.item_id, id), isNull(coverages.deleted_at)))
    .orderBy(asc(coverages.ends_on))
    .all()
    .map((c) => coverageNow(c, today));
  const lead = leadCoverage(list);
  const rank = (c: CoverageNow) => (c === lead ? 0 : c.kind === 'part_warranty' ? 2 : 1);
  list.sort((a, b) => rank(a) - rank(b) || b.ends_on.localeCompare(a.ends_on));
  return { item: { ...item, category: asCategory(item.category) }, coverages: list, lead };
}

// Filters, sorting and grouping for the Items list ------------------------------------------------

export type StatusFilter = 'all' | CoverageStatus;
export type VaultFilter = 'both' | 'me' | 'family';
export type SortBy = 'expiry' | 'recent' | 'price';

export interface ItemFilters {
  status: StatusFilter;
  categories: Category[];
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

export function applyFilters(list: readonly ItemSummary[], f: ItemFilters): ItemSummary[] {
  const out = list.filter(
    (i) =>
      (f.status === 'all' || i.lead?.status === f.status) &&
      (!f.categories.length || f.categories.includes(i.category)) &&
      (!f.rooms.length || (i.room !== null && f.rooms.includes(i.room))) &&
      (f.vault === 'both' || i.shared === (f.vault === 'family')),
  );
  const byExpiry = (a: ItemSummary, b: ItemSummary) => {
    // Soonest last day first; expired ones (already past) after the live ones; no coverage last
    const key = (i: ItemSummary) => (!i.lead ? 3 : i.lead.status === 'expired' ? 2 : 1);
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
  const sorters: Record<SortBy, (a: ItemSummary, b: ItemSummary) => number> = {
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

export interface ItemGroup {
  /** Room name, or a category when no item has a room; null = "No room" */
  key: string | null;
  by: 'room' | 'category';
  items: ItemSummary[];
}

/**
 * Groups for the list (Design Doc 6.2): by room, or by category when no item has a room. Groups
 * keep the order of their first item; items without a room come last.
 */
export function groupItems(list: readonly ItemSummary[]): ItemGroup[] {
  const by: ItemGroup['by'] = list.some((i) => i.room) ? 'room' : 'category';
  const groups = new Map<string | null, ItemSummary[]>();
  for (const i of list) {
    const key = by === 'room' ? i.room?.trim() || null : i.category;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  const out = [...groups].map(([key, members]) => ({ key, by, items: members }));
  return [...out.filter((g) => g.key !== null), ...out.filter((g) => g.key === null)];
}

/** Rooms in use, for filter chips, most used first */
export function roomsInUse(list: readonly ItemSummary[]): string[] {
  const count = new Map<string, number>();
  for (const i of list) {
    const r = i.room?.trim();
    if (r) count.set(r, (count.get(r) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([r]) => r);
}

// Writes -------------------------------------------------------------------------------------------

/** The signed-in user's personal vault, once it has synced to the phone */
export function personalVaultId(db: Db, userId: string): string | null {
  return (
    db
      .select({ id: vaults.id })
      .from(vaults)
      .where(
        and(eq(vaults.owner_id, userId), eq(vaults.kind, 'personal'), isNull(vaults.deleted_at)),
      )
      .get()?.id ?? null
  );
}

export interface ItemFields {
  name: string;
  category: Category;
  room?: string | null;
  brand?: string | null;
  model?: string | null;
  serial_no?: string | null;
  store_name?: string | null;
  purchase_date?: string | null;
  delivery_date?: string | null;
  price_paise?: number | null;
}

const tidy = (s: string | null | undefined) => (s?.trim() ? s.trim() : null);

function cleanFields(f: ItemFields) {
  const name = f.name.trim();
  if (!name) throw new Error('An item needs a name');
  return {
    name: name.slice(0, 120),
    category: f.category,
    room: tidy(f.room),
    brand: tidy(f.brand),
    model: tidy(f.model),
    serial_no: tidy(f.serial_no),
    store_name: tidy(f.store_name),
    purchase_date: f.purchase_date ?? null,
    delivery_date: f.delivery_date ?? null,
    price_paise: f.price_paise ?? null,
  };
}

/** Saves a new item typed in by hand (FR-CAP-5). Returns its id. */
export function createItem(
  db: Db,
  vaultId: string,
  fields: ItemFields,
  makeId: () => string = newId,
  source: Item['source'] = 'manual',
): string {
  const id = makeId();
  saveRow(db, 'items', {
    id,
    vault_id: vaultId,
    source,
    status: 'active',
    ...cleanFields(fields),
  });
  dataChanged();
  return id;
}

const same = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? '').trim().toLowerCase().replace(/\s+/g, ' ') ===
  (b ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export interface SimilarItem {
  item: Item;
  sameName: boolean;
}

/**
 * A saved item from the same shop, day and amount (FR-CAP-9): perhaps the same bill twice. All three
 * must be there. One with the same name comes first.
 */
export function findSimilarItem(db: Db, f: ItemFields): SimilarItem | null {
  const { store_name, purchase_date, price_paise } = f;
  if (!store_name?.trim() || !purchase_date || !price_paise) return null;
  const found = db
    .select()
    .from(items)
    .where(
      and(
        eq(items.purchase_date, purchase_date),
        eq(items.price_paise, price_paise),
        isNull(items.deleted_at),
      ),
    )
    .all()
    .filter((i) => same(i.store_name, store_name))
    .map((item) => ({ item, sameName: same(item.name, f.name) }));
  return found.find((s) => s.sameName) ?? found[0] ?? null;
}

export function updateItem(db: Db, id: string, fields: ItemFields): void {
  saveRow(db, 'items', { id, ...cleanFields(fields) });
  dataChanged();
}

/** Sold, given away, disposed, or back to active (FR-ITEM-7). Reminders follow the status. */
export function setItemStatus(db: Db, id: string, status: ItemStatus, now = new Date()): void {
  saveRow(db, 'items', { id, status, status_changed_at: now.toISOString() });
  dataChanged();
}

export function setArchived(db: Db, id: string, archived: boolean, now = new Date()): void {
  saveRow(db, 'items', { id, archived_at: archived ? now.toISOString() : null });
  dataChanged();
}

/** Deletes the item with everything that belongs to it: a deleted car's insurance must not keep reminding */
export function deleteItem(db: Db, id: string): void {
  const own = db
    .select({ id: coverages.id })
    .from(coverages)
    .where(and(eq(coverages.item_id, id), isNull(coverages.deleted_at)))
    .all();
  for (const c of own) deleteRow(db, 'coverages', c.id);
  const docs = db
    .select({ id: documents.id })
    .from(documents)
    .where(and(eq(documents.item_id, id), isNull(documents.deleted_at)))
    .all();
  for (const d of docs) deleteRow(db, 'documents', d.id);
  const linked = <T extends typeof renewals | typeof claims | typeof service_events>(t: T) =>
    db
      .select({ id: t.id })
      .from(t as typeof renewals)
      .where(and(eq(t.item_id, id), isNull(t.deleted_at)))
      .all();
  for (const r of linked(renewals)) deleteRenewal(db, r.id);
  for (const s of linked(service_events)) deleteRow(db, 'service_events', s.id);
  for (const c of linked(claims)) {
    const events = db
      .select({ id: claim_events.id })
      .from(claim_events)
      .where(and(eq(claim_events.claim_id, c.id), isNull(claim_events.deleted_at)))
      .all();
    for (const e of events) deleteRow(db, 'claim_events', e.id);
    deleteRow(db, 'claims', c.id);
  }
  deleteRow(db, 'items', id);
  dataChanged();
}

export interface CoverageFields {
  kind: CoverageKind;
  part_name?: string | null;
  provider?: string | null;
  starts_on: string;
  ends_on: string;
  /** Days before the end to remind; null = the user's defaults */
  reminder_offsets?: number[] | null;
}

/** Adds (no id) or changes a coverage on an item (FR-ITEM-2, FR-ITEM-3) */
export function saveCoverage(
  db: Db,
  item: Pick<Item, 'id' | 'vault_id'>,
  fields: CoverageFields,
  id?: string,
  makeId: () => string = newId,
): string {
  if (fields.ends_on < fields.starts_on) throw new Error('A coverage must end after it starts');
  if (fields.kind === 'part_warranty' && !tidy(fields.part_name)) {
    throw new Error('A part warranty needs the part name');
  }
  const rowId = id ?? makeId();
  // A new coverage reminds the same people as the item's others (FR-FAM-4)
  const people = id
    ? {}
    : {
        remind_user_ids:
          db
            .select({ ids: coverages.remind_user_ids })
            .from(coverages)
            .where(and(eq(coverages.item_id, item.id), isNull(coverages.deleted_at)))
            .get()?.ids ?? null,
      };
  saveRow(db, 'coverages', {
    id: rowId,
    ...people,
    vault_id: item.vault_id,
    item_id: item.id,
    kind: fields.kind,
    part_name: fields.kind === 'part_warranty' ? tidy(fields.part_name) : null,
    provider: tidy(fields.provider),
    starts_on: fields.starts_on,
    ends_on: fields.ends_on,
    reminder_offsets: fields.reminder_offsets ?? null,
  });
  dataChanged();
  return rowId;
}

/** Changes only a coverage's reminder timing (null = the user's defaults) */
export function setCoverageReminders(db: Db, id: string, offsets: number[] | null): void {
  saveRow(db, 'coverages', { id, reminder_offsets: offsets });
  dataChanged();
}

export function deleteCoverage(db: Db, id: string): void {
  deleteRow(db, 'coverages', id);
  dataChanged();
}
