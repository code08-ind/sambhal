// Items over the free plan's backup limit (01_PRD.md items.cloud_limit; Design Doc "Free limit
// reached"). The server refuses them with plan_required; that answer is kept in sync_issues until the
// item is accepted, and marks the item "Not backed up". Once older items are removed, the waiting
// ones are queued again, with everything that belongs to them (refused along with the item).
// When paid plans exist, call this with the plan's limit after an upgrade.
import { FREE_ITEM_LIMIT } from '@sambhal/shared';
import { and, asc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { items, outbox, sync_issues, vaults } from '@/db/schema';
import type { Db } from '@/db/types';
import { type PushableTableName, syncedTables } from './tables';

export const PLAN_REQUIRED = 'plan_required';

/** Ids of items the server refused to back up because of the plan's limit */
export function unbackedItems(db: Db): Set<string> {
  return new Set(
    db
      .select({ id: sync_issues.row_id })
      .from(sync_issues)
      .where(and(eq(sync_issues.table_name, 'items'), eq(sync_issues.code, PLAN_REQUIRED)))
      .all()
      .map((r) => r.id),
  );
}

/**
 * Items that count towards this user's limit: those in vaults they own. A family vault counts for
 * its owner. (The only personal vault on a phone is its user's own.)
 */
const countsForMe = sql`${items.vault_id} not in (
  select ${vaults.id} from ${vaults} where ${vaults.kind} = 'family' and ${vaults.owner_id} not in (
    select p.owner_id from ${vaults} p where p.kind = 'personal'))`;

export const countsTowardsLimit = (db: Db, itemId: string): boolean =>
  db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.id, itemId), countsForMe))
    .get() !== undefined;

/** This user's items, not deleted, backed up or not */
export function liveItemCount(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(isNull(items.deleted_at), countsForMe))
      .get()?.n ?? 0
  );
}

export function requeueUnbacked(db: Db, now: () => Date, limit = FREE_ITEM_LIMIT): number {
  const refused = [...unbackedItems(db)];
  if (!refused.length) return 0;
  const backedUp =
    db
      .select({ n: sql<number>`count(*)` })
      .from(items)
      .where(and(isNull(items.deleted_at), gt(items.server_seq, 0), countsForMe))
      .get()?.n ?? 0;
  const room = limit - backedUp;
  if (room <= 0) return 0;

  const itemIds = db
    .select({ id: items.id })
    .from(items)
    .where(and(inArray(items.id, refused), isNull(items.deleted_at), eq(items.server_seq, 0)))
    .orderBy(asc(items.created_at))
    .limit(room)
    .all()
    .map((r) => r.id);
  if (!itemIds.length) return 0;

  const { renewals, documents, coverages, service_events, claims, claim_events } = syncedTables;
  db.transaction((tx) => {
    const queue = (table: PushableTableName, ids: string[]) => {
      for (const id of ids) {
        // Taken out and put at the end, so a row always goes after the one it belongs to
        tx.delete(outbox)
          .where(and(eq(outbox.table_name, table), eq(outbox.row_id, id)))
          .run();
        tx.insert(outbox)
          .values({
            table_name: table,
            row_id: id,
            op: 'upsert',
            base_seq: 0,
            created_at: now().toISOString(),
          })
          .run();
      }
      return ids;
    };
    type Child = typeof coverages; // these tables share id, server_seq and deleted_at
    const childIds = (t: unknown, owner: ReturnType<typeof inArray> | undefined) => {
      const c = t as Child;
      return tx
        .select({ id: c.id })
        .from(c)
        .where(and(owner, eq(c.server_seq, 0), isNull(c.deleted_at)))
        .all()
        .map((r) => r.id);
    };
    queue('items', itemIds);
    const renewalIds = queue('renewals', childIds(renewals, inArray(renewals.item_id, itemIds)));
    queue(
      'documents',
      childIds(
        documents,
        or(inArray(documents.item_id, itemIds), inArray(documents.renewal_id, renewalIds)),
      ),
    );
    queue('coverages', childIds(coverages, inArray(coverages.item_id, itemIds)));
    queue('service_events', childIds(service_events, inArray(service_events.item_id, itemIds)));
    const claimIds = queue('claims', childIds(claims, inArray(claims.item_id, itemIds)));
    queue('claim_events', childIds(claim_events, inArray(claim_events.claim_id, claimIds)));
  });
  return itemIds.length;
}
