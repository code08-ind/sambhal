// Changes the server refused (sync_issues, kind 'rejected'). They stay recorded until the row is
// accepted, so Settings can say so and offer to try again. Items over the plan's limit have their
// own message (requeue.ts). A bill already saved from another phone is refused as a duplicate: the
// account has the file, so there is nothing to tell.
import { and, eq } from 'drizzle-orm';
import { outbox, sync_issues } from '@/db/schema';
import type { Db } from '@/db/types';
import { refusedBase } from './base';
import { PLAN_REQUIRED, unbackedItems } from './requeue';
import { pushableTables, type PushableTableName, syncedTables } from './tables';

const QUIET = [PLAN_REQUIRED, 'duplicate'];

export interface RejectedRow {
  table: PushableTableName;
  id: string;
  serverSeq: number;
}

type Owned = { item_id?: string | null; renewal_id?: string | null; claim_id?: string | null };

/** Is it a warranty, bill, service, claim or renewal of a thing that isn't backed up? */
function waitsForItem(db: Db, row: Owned, unbacked: ReadonlySet<string>): boolean {
  if (!unbacked.size) return false;
  if (row.item_id) return unbacked.has(row.item_id);
  const { renewals, claims } = syncedTables;
  const owner = row.renewal_id
    ? db.select({ i: renewals.item_id }).from(renewals).where(eq(renewals.id, row.renewal_id)).get()
    : row.claim_id
      ? db.select({ i: claims.item_id }).from(claims).where(eq(claims.id, row.claim_id)).get()
      : null;
  return !!owner?.i && unbacked.has(owner.i);
}

/** Rows still on this phone whose last change wasn't accepted, each parent before its children */
export function rejectedRows(db: Db): RejectedRow[] {
  const issues = db.select().from(sync_issues).where(eq(sync_issues.kind, 'rejected')).all();
  const out: RejectedRow[] = [];
  const unbacked = unbackedItems(db);
  for (const table of ORDER) {
    const t = syncedTables[table];
    const ids = new Set(
      issues
        .filter((i) => i.table_name === table && !QUIET.includes(i.code ?? ''))
        .map((i) => i.row_id),
    );
    for (const id of ids) {
      const row = db.select().from(t).where(eq(t.id, id)).get();
      // What belongs to a thing over the plan's limit waits with it, and goes with it (requeue.ts)
      if (row && waitsForItem(db, row as Owned, unbacked)) continue;
      if (row && !row.deleted_at) out.push({ table, id, serverSeq: row.server_seq });
    }
  }
  return out;
}

// Renewals before documents: a policy PDF belongs to its renewal
const ORDER: readonly PushableTableName[] = [
  'profiles',
  'items',
  'renewals',
  ...pushableTables.filter((t) => !['profiles', 'items', 'renewals'].includes(t)),
];

/** Queues them again; the next sync sends them */
export function retryRejected(db: Db, now: () => Date = () => new Date()): number {
  const rows = rejectedRows(db);
  db.transaction((tx) => {
    for (const r of rows) {
      tx.delete(outbox)
        .where(and(eq(outbox.table_name, r.table), eq(outbox.row_id, r.id)))
        .run();
      tx.insert(outbox)
        .values({
          table_name: r.table,
          row_id: r.id,
          op: 'upsert',
          base_seq: r.serverSeq,
          base: refusedBase(tx, r.table, r.id)?.base ?? null,
          created_at: now().toISOString(),
        })
        .run();
    }
  });
  return rows.length;
}
