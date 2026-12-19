// Service history of an item (FR-ITEM-6): repairs and servicing, with who did it, what it cost and
// its receipt. Reads are synchronous; writes go through saveRow / deleteRow so they sync.
import { and, desc, eq, isNull } from 'drizzle-orm';
import { dataChanged } from '@/data/changes';
import { service_events } from '@/db/schema';
import type { Db } from '@/db/types';
import type { CoverageNow, Item } from '@/features/items/model';
import { newId } from '@/sync/ids';
import { deleteRow, saveRow } from '@/sync/local';

export type ServiceRecord = typeof service_events.$inferSelect;

/** Newest first */
export function serviceFor(db: Db, itemId: string): ServiceRecord[] {
  return db
    .select()
    .from(service_events)
    .where(and(eq(service_events.item_id, itemId), isNull(service_events.deleted_at)))
    .orderBy(desc(service_events.happened_on), desc(service_events.created_at))
    .all();
}

/** Paise spent; records without a cost don't count */
export const totalSpent = (list: readonly ServiceRecord[]) =>
  list.reduce((sum, r) => sum + (r.cost_paise ?? 0), 0);

/** The warranty (or AMC, insurance, part warranty) that was running on a day, the longest one first */
export function coverageOn(list: readonly CoverageNow[], day: string): CoverageNow | null {
  return (
    list.find((c) => c.kind !== 'return_window' && c.starts_on <= day && c.ends_on >= day) ?? null
  );
}

export interface ServiceFields {
  happened_on: string;
  summary: string;
  cost_paise: number | null;
  provider: string;
  note: string;
  under_warranty: boolean;
  document_id: string | null;
}

/** Adds (no id) or changes a record. The database has the same limits on length. */
export function saveService(
  db: Db,
  item: Pick<Item, 'id' | 'vault_id'>,
  f: ServiceFields,
  id: string = newId(),
): string {
  const summary = f.summary.trim().slice(0, 200);
  if (!summary) throw new Error('A service record needs what was done');
  saveRow(db, 'service_events', {
    id,
    vault_id: item.vault_id,
    item_id: item.id,
    ...f,
    summary,
    provider: f.provider.trim().slice(0, 120) || null,
    note: f.note.trim().slice(0, 2000) || null,
  });
  dataChanged();
  return id;
}

/** Its receipt stays with the item's documents */
export function deleteService(db: Db, id: string): void {
  deleteRow(db, 'service_events', id);
  dataChanged();
}
