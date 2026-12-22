// Extra-private things in the phone's database, with no other app imports (the local-stack tests use
// it): which rows belong to a private thing, marking one private and back, and opening locked rows.
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  claim_events,
  claims,
  coverages,
  documents,
  items,
  outbox,
  renewals,
  service_events,
} from '@/db/schema';
import type { Db } from '@/db/types';
import { saveRow } from '@/sync/local';
import { type RowCodec, type SealedTable, sealedTables } from './rows';

type Row = Record<string, unknown>;

const tables = { items, coverages, documents, service_events, claims, claim_events, renewals };

/** The item a row belongs to */
function itemOf(db: Db, table: SealedTable, row: Row): string | null {
  if (table === 'items') return String(row.id);
  if (table === 'claim_events') {
    const c = db
      .select({ item: claims.item_id })
      .from(claims)
      .where(eq(claims.id, String(row.claim_id)))
      .get();
    return c?.item ?? null;
  }
  if (table === 'documents' && !row.item_id && row.renewal_id) {
    const r = db
      .select({ item: renewals.item_id })
      .from(renewals)
      .where(eq(renewals.id, String(row.renewal_id)))
      .get();
    return r?.item ?? null;
  }
  return (row.item_id as string | null) ?? null;
}

export function itemIsPrivate(db: Db, itemId: string | null): boolean {
  if (!itemId) return false;
  const i = db.select({ s: items.sealed }).from(items).where(eq(items.id, itemId)).get();
  return !!i?.s;
}

export function rowIsPrivate(db: Db, table: SealedTable, row: Row): boolean {
  if (table === 'items') return !!row.sealed;
  return itemIsPrivate(db, itemOf(db, table, row));
}

/** Every live row that belongs to the thing: its own and its renewals' */
export function rowsOf(db: Db, itemId: string): { table: SealedTable; row: Row }[] {
  const out: { table: SealedTable; row: Row }[] = [];
  const live = <
    T extends typeof coverages | typeof service_events | typeof claims | typeof renewals,
  >(
    t: T,
  ) =>
    db
      .select()
      .from(t)
      .where(and(eq(t.item_id, itemId), isNull(t.deleted_at)))
      .all() as Row[];
  for (const row of live(coverages)) out.push({ table: 'coverages', row });
  for (const row of live(service_events)) out.push({ table: 'service_events', row });
  const cs = live(claims);
  for (const row of cs) out.push({ table: 'claims', row });
  if (cs.length) {
    for (const row of db
      .select()
      .from(claim_events)
      .where(
        and(
          inArray(
            claim_events.claim_id,
            cs.map((c) => String(c.id)),
          ),
          isNull(claim_events.deleted_at),
        ),
      )
      .all() as Row[])
      out.push({ table: 'claim_events', row });
  }
  const rs = live(renewals);
  for (const row of rs) out.push({ table: 'renewals', row });
  const owners = [itemId, ...rs.map((r) => String(r.id))];
  for (const row of db
    .select()
    .from(documents)
    .where(
      and(
        sql`(${documents.item_id} = ${itemId} or ${inArray(documents.renewal_id, owners)})`,
        isNull(documents.deleted_at),
      ),
    )
    .all() as Row[])
    out.push({ table: 'documents', row });
  return out;
}

/**
 * Marks a thing private: it and everything that belongs to it go to the outbox, to be sealed as they
 * sync. `ciphers` has each bill's encrypted file (size and fingerprint), worked out beforehand.
 */
export function markPrivate(
  db: Db,
  itemId: string,
  ciphers: ReadonlyMap<string, { sha256: string; bytes: number }>,
): void {
  saveRow(db, 'items', { id: itemId, sealed: 'pending' });
  for (const { table, row } of rowsOf(db, itemId)) {
    const c = ciphers.get(String(row.id));
    saveRow(
      db,
      table,
      c
        ? { id: String(row.id), cipher_sha256: c.sha256, cipher_bytes: c.bytes }
        : { id: String(row.id) },
    );
  }
}

/**
 * Rows of a private thing that are still readable on the server: added or changed on another phone that
 * hadn't heard yet, and pulled here after the thing was made private. They go to the outbox, to be
 * sealed. Bills only once their encrypted file is worked out (prepareBills). Needs the key.
 */
export function queueUnsealed(db: Db): number {
  const pending = new Set(
    db
      .select({ t: outbox.table_name, id: outbox.row_id })
      .from(outbox)
      .all()
      .map((e) => `${e.t}:${e.id}`),
  );
  let queued = 0;
  const privateItems = db
    .select({ id: items.id })
    .from(items)
    .where(and(sql`${items.sealed} is not null`, eq(items.locked, 0), isNull(items.deleted_at)))
    .all();
  for (const { id } of privateItems) {
    for (const { table, row } of rowsOf(db, id)) {
      if (row.sealed || row.locked || pending.has(`${table}:${String(row.id)}`)) continue;
      if (table === 'documents' && !row.cipher_sha256) continue;
      saveRow(db, table, { id: String(row.id) });
      queued++;
    }
  }
  return queued;
}

/** Turns it off: everything goes back to the server readable, and the bills are sent again as they are */
export function turnOffPrivate(db: Db, itemId: string): void {
  saveRow(db, 'items', { id: itemId, sealed: null });
  for (const { table, row } of rowsOf(db, itemId)) {
    saveRow(db, table, row.sealed ? { id: String(row.id), sealed: null } : { id: String(row.id) });
  }
}

/** Does this codec's key open what this phone has locked? (True when nothing is locked.) */
export function opensLocked(db: Db, codec: RowCodec): boolean {
  for (const table of sealedTables) {
    const t = tables[table];
    const row = db.select().from(t).where(eq(t.locked, 1)).limit(1).get() as Row | undefined;
    if (row) return !codec.open(table, row).locked;
  }
  return true;
}

/** Each waiting change of a table: the row's id and the fields changed on this phone */
function waiting(db: Db, table: SealedTable): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const e of db
    .select({ id: outbox.row_id, base: outbox.base })
    .from(outbox)
    .where(eq(outbox.table_name, table))
    .all())
    out.set(e.id, Object.keys((e.base as Row | null) ?? {}));
  return out;
}

/**
 * Once this phone has the key: opens what arrived locked. A change made here before the phone heard
 * the thing was private (engine.ts keepToSeal) stays on top of what is opened, to be sent sealed.
 */
export function openLockedWith(db: Db, codec: RowCodec): number {
  let opened = 0;
  for (const table of sealedTables) {
    const t = tables[table];
    const changes = waiting(db, table);
    for (const row of db.select().from(t).where(eq(t.locked, 1)).all() as Row[]) {
      const out = codec.open(table, row);
      if (out.locked) continue;
      for (const k of changes.get(String(row.id)) ?? []) if (k in row) out[k] = row[k];
      db.update(t)
        .set(out as never)
        .where(eq(t.id, String(row.id)))
        .run();
      opened++;
    }
  }
  return opened;
}
