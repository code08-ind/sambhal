// Items and their coverages on the phone (MVP step 2; FR-ITEM-1, 2, 3, 5, 7; FR-CAP-5).
// Reads are synchronous queries on the device database; writes go through saveRow / deleteRow so
// they sync, then signal screens to re-read.
import {
  asCategory,
  coverageNow,
  type ItemCategory,
  leadCoverage,
  similarItem,
  sortCoverages,
  type WithStatus,
} from '@sambhal/shared';
import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm';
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

export {
  activeFilterCount,
  applyFilters,
  asCategory,
  categories,
  coverageNow,
  type ItemFilters,
  leadCoverage,
  noFilters,
  roomsInUse,
  type SortBy,
  type StatusFilter,
  type VaultFilter,
} from '@sambhal/shared';
export type Category = ItemCategory;
/** A coverage with today's status worked out */
export type CoverageNow = WithStatus<Coverage>;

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
  sortCoverages(list);
  return {
    item: { ...item, category: asCategory(item.category) },
    coverages: list,
    lead: leadCoverage(list),
  };
}

// Grouping for the Items list ----------------------------------------------------------------------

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
  /** From the bill (FR-CAP-4). Left as it is when not given. */
  store_gstin?: string | null;
  purchase_date?: string | null;
  delivery_date?: string | null;
  price_paise?: number | null;
}

const tidy = (s: string | null | undefined) => (s?.trim() ? s.trim().slice(0, 200) : null);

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
    ...(f.store_gstin === undefined ? {} : { store_gstin: tidy(f.store_gstin) }),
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

export interface SimilarItem {
  item: Item;
  sameName: boolean;
}

/** A saved item from the same shop, day and amount (FR-CAP-9): perhaps the same bill twice */
export function findSimilarItem(db: Db, f: ItemFields): SimilarItem | null {
  if (!f.purchase_date || !f.price_paise) return null;
  const saved = db
    .select()
    .from(items)
    .where(
      and(
        eq(items.purchase_date, f.purchase_date),
        eq(items.price_paise, f.price_paise),
        isNull(items.deleted_at),
      ),
    )
    .all();
  return similarItem(saved, f);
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
const isOpen = (i: Item) => !i.sealed && !i.locked && i.kept_private !== 1;

/**
 * Two things can share one picture: it is stored once in a vault, under the first (photo.ts). When the
 * first gives it up, it goes to the other instead of being deleted. False when nothing else shows it.
 * Extra-private things are left out: their files are locked with their own key.
 */
export function handOverPhoto(db: Db, docId: string, from: string): boolean {
  const others = db
    .select()
    .from(items)
    .where(and(eq(items.cover_document_id, docId), ne(items.id, from), isNull(items.deleted_at)))
    .all();
  const giver = db.select().from(items).where(eq(items.id, from)).get();
  const next = others.find((i) => isOpen(i) && i.vault_id === giver?.vault_id);
  if (!next || !giver || !isOpen(giver)) return false;
  saveRow(db, 'documents', { id: docId, item_id: next.id });
  return true;
}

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
  for (const d of docs) if (!handOverPhoto(db, d.id, id)) deleteRow(db, 'documents', d.id);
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

/** The warranty's small print, for "Is this covered?" (features/ask) */
export function setTerms(db: Db, coverageId: string, text: string): void {
  saveRow(db, 'coverages', { id: coverageId, terms_text: text.trim() || null });
  dataChanged();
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
