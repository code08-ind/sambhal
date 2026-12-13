// Local writes. Every change is saved on the phone first and queued in the outbox; sync pushes it
// later, so adding an item works the same offline and online (03_API_DESIGN.md section 1).
import { and, eq, sql } from 'drizzle-orm';
import { outbox } from '@/db/schema';
import type { Db } from '@/db/types';
import { type PushableTableName, syncedTables } from './tables';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Row = Record<string, unknown> & { id: string };

const nowIso = (now: () => Date) => now().toISOString();

/** Adds or updates the outbox entry for a row. A pending delete is never turned back into an upsert. */
function enqueue(
  tx: Tx | Db,
  table: PushableTableName,
  rowId: string,
  op: 'upsert' | 'delete',
  baseSeq: number,
  at: string,
) {
  tx.insert(outbox)
    .values({ table_name: table, row_id: rowId, op, base_seq: baseSeq, created_at: at })
    .onConflictDoUpdate({
      target: [outbox.table_name, outbox.row_id],
      set: {
        op: op === 'delete' ? 'delete' : sql`${outbox.op}`,
        rev: sql`${outbox.rev} + 1`,
      },
    })
    .run();
}

function findRow(tx: Tx | Db, table: PushableTableName, id: string): Row | undefined {
  const t = syncedTables[table];
  return tx.select().from(t).where(eq(t.id, id)).get() as Row | undefined;
}

/**
 * Saves a new or changed row on the phone and queues it for sync. `values` needs `id`
 * (make new ids with `newId()`); missing columns keep their current or default values.
 */
export function saveRow(
  db: Db,
  table: PushableTableName,
  values: Row,
  now: () => Date = () => new Date(),
): Row {
  const at = nowIso(now);
  return db.transaction((tx) => {
    const existing = findRow(tx, table, values.id);
    const row = {
      ...existing,
      ...values,
      created_at: existing?.created_at ?? at,
      updated_at: at,
      server_seq: existing?.server_seq ?? 0,
    };
    const t = syncedTables[table];
    tx.insert(t)
      .values(row as never)
      .onConflictDoUpdate({ target: t.id, set: row as never })
      .run();
    enqueue(tx, table, values.id, 'upsert', Number(existing?.server_seq ?? 0), at);
    return row;
  });
}

/** Soft-deletes a row (deleted_at) and queues the delete. A row the server never had is just dropped from the queue. */
export function deleteRow(
  db: Db,
  table: PushableTableName,
  id: string,
  now: () => Date = () => new Date(),
): void {
  const at = nowIso(now);
  db.transaction((tx) => {
    const existing = findRow(tx, table, id);
    if (!existing) return;
    const t = syncedTables[table];
    tx.update(t)
      .set({ deleted_at: at, updated_at: at } as never)
      .where(eq(t.id, id))
      .run();
    if (Number(existing.server_seq ?? 0) === 0) {
      tx.delete(outbox)
        .where(and(eq(outbox.table_name, table), eq(outbox.row_id, id)))
        .run();
    } else {
      enqueue(tx, table, id, 'delete', Number(existing.server_seq), at);
    }
  });
}

/** Number of changes waiting to sync (for the "not backed up yet" hint) */
export function pendingCount(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(outbox)
      .get()?.n ?? 0
  );
}
