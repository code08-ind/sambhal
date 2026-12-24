// Local writes. Every change is saved on the phone first and queued in the outbox; sync pushes it
// later, so adding an item works the same offline and online (03_API_DESIGN.md section 1).
import { and, eq, sql } from 'drizzle-orm';
import { outbox } from '@/db/schema';
import type { Db } from '@/db/types';
import { addToBase, type Base, changedFrom, refusedBase } from './base';
import { type PushableTableName, syncedTables } from './tables';
import { cleanText } from './text';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Row = Record<string, unknown> & { id: string };

let listener: (() => void) | null = null;
/** Sync listens here, so that every change on this phone goes to the server straight away */
export function onLocalChange(run: (() => void) | null): void {
  listener = run;
}
/** Something here is waiting to be sent */
export function localChanged(): void {
  listener?.();
}

const nowIso = (now: () => Date) => now().toISOString();

/** Adds or updates the outbox entry for a row. A pending delete is never turned back into an upsert. */
function enqueue(
  tx: Tx | Db,
  table: PushableTableName,
  rowId: string,
  op: 'upsert' | 'delete',
  baseSeq: number,
  at: string,
  base: Base = null,
) {
  tx.insert(outbox)
    .values({ table_name: table, row_id: rowId, op, base_seq: baseSeq, base, created_at: at })
    .onConflictDoUpdate({
      target: [outbox.table_name, outbox.row_id],
      set: {
        op: op === 'delete' ? 'delete' : sql`${outbox.op}`,
        rev: sql`${outbox.rev} + 1`,
        ...(op === 'upsert' && { base }),
      },
    })
    .run();
}

/** What a save starts from, counting the changes to this row that the server doesn't have yet */
function baseOf(tx: Tx | Db, table: PushableTableName, existing: Row | undefined, values: Row) {
  if (!existing || Number(existing.server_seq ?? 0) === 0) return null;
  const changed = changedFrom(existing, values);
  const waiting = tx
    .select({ base: outbox.base })
    .from(outbox)
    .where(and(eq(outbox.table_name, table), eq(outbox.row_id, values.id)))
    .get();
  const older = waiting ?? refusedBase(tx, table, values.id);
  return older ? addToBase(older.base, changed) : changed;
}

function findRow(tx: Tx | Db, table: PushableTableName, id: string): Row | undefined {
  const t = syncedTables[table];
  return tx.select().from(t).where(eq(t.id, id)).get() as Row | undefined;
}

/** An extra-private row this phone has no key for yet: a change could only overwrite words it can't see */
export class LockedRowError extends Error {
  override name = 'LockedRowError';
  constructor() {
    super('The row is locked on this phone');
  }
}

/**
 * Saves a new or changed row on the phone and queues it for sync. `values` needs `id`
 * (make new ids with `newId()`); missing columns keep their current or default values.
 */
export function saveRow(
  db: Db,
  table: PushableTableName,
  given: Row,
  now: () => Date = () => new Date(),
): Row {
  const values = cleanText(given);
  const at = nowIso(now);
  const saved = db.transaction((tx) => {
    const existing = findRow(tx, table, values.id);
    if (existing?.locked) throw new LockedRowError();
    const row = {
      ...existing,
      ...values,
      created_at: existing?.created_at ?? at,
      updated_at: at,
      server_seq: existing?.server_seq ?? 0,
    };
    const base = baseOf(tx, table, existing, values);
    const t = syncedTables[table];
    tx.insert(t)
      .values(row as never)
      .onConflictDoUpdate({ target: t.id, set: row as never })
      .run();
    enqueue(tx, table, values.id, 'upsert', Number(existing?.server_seq ?? 0), at, base);
    return row;
  });
  localChanged();
  return saved;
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
  localChanged();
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
