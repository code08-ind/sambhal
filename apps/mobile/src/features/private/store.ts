// Extra-private things in the phone's database, with no other app imports (the local-stack tests use
// it): which rows belong to a private thing, marking one private and back, and opening locked rows.
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import {
  claim_events,
  claims,
  coverages,
  documents,
  items,
  outbox,
  renewals,
  service_events,
  sync_state,
} from '@/db/schema';
import type { Db } from '@/db/types';
import { saveRow } from '@/sync/local';
import { openRow, type RandomBytes } from './crypto';
import {
  createRowCodec,
  LOCK_COLUMNS,
  PARENTS,
  type Privacy,
  PRIVATE_COLUMNS,
  type RowCodec,
  type SealedTable,
  sealedTables,
} from './rows';

type Row = Record<string, unknown>;

/** items.kept_private and documents.kept_private (db/schema.ts) */
export const PRIVATE = 1;
export const TURNED_OFF = 2;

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

function privacyOfItem(db: Db, itemId: string | null): Privacy {
  if (!itemId) return 'open';
  const i = db
    .select({ sealed: items.sealed, kept: items.kept_private, off: items.off_seq })
    .from(items)
    .where(eq(items.id, itemId))
    .get();
  if (!i) return 'open';
  return i.off !== null ? 'held' : i.sealed || i.kept === PRIVATE ? 'private' : 'open';
}

export const itemIsPrivate = (db: Db, itemId: string | null): boolean =>
  privacyOfItem(db, itemId) !== 'open';

/**
 * Is this phone's row private: sealed itself (it stays so until turned off here, whatever thing the
 * server says it belongs to), marked so (a bill), or part of a private thing?
 */
export function rowPrivacy(db: Db, table: SealedTable, row: Row): Privacy {
  if (table === 'items')
    return row.off_seq != null
      ? 'held'
      : row.sealed || row.kept_private === PRIVATE
        ? 'private'
        : 'open';
  const item = privacyOfItem(db, itemOf(db, table, row));
  return item === 'open' && (row.sealed || row.kept_private === PRIVATE) ? 'private' : item;
}
export const rowIsPrivate = (db: Db, table: SealedTable, row: Row): boolean =>
  rowPrivacy(db, table, row) !== 'open';

/** The codec for this phone's database */
export const dbCodec = (
  db: Db,
  key: () => Uint8Array | null,
  random: RandomBytes,
  now?: () => number,
): RowCodec =>
  createRowCodec({ key, random, now, privacy: (table, row) => rowPrivacy(db, table, row) });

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
  saveRow(db, 'items', { id: itemId, sealed: 'pending', kept_private: PRIVATE, off_seq: null });
  for (const { table, row } of rowsOf(db, itemId)) {
    const c = ciphers.get(String(row.id));
    saveRow(db, table, {
      id: String(row.id),
      ...(table === 'documents' && { kept_private: PRIVATE }),
      ...(c && { cipher_sha256: c.sha256, cipher_bytes: c.bytes }),
    });
  }
}

const inOutbox = (db: Db) =>
  new Set(
    db
      .select({ t: outbox.table_name, id: outbox.row_id })
      .from(outbox)
      .all()
      .map((e) => `${e.t}:${e.id}`),
  );

/**
 * Rows of a private thing that are still readable on the server: added or changed on another phone that
 * hadn't heard yet, and pulled here after the thing was made private. They go to the outbox, to be
 * sealed. Bills only once their encrypted file is worked out (prepareBills). Needs the key.
 */
export function queueUnsealed(db: Db): number {
  const pending = inOutbox(db);
  let queued = 0;
  const privateItems = db
    .select({ id: items.id, sealed: items.sealed })
    .from(items)
    .where(
      and(
        sql`(${items.sealed} is not null or ${items.kept_private} = ${PRIVATE})`,
        eq(items.locked, 0),
        isNull(items.off_seq),
        isNull(items.deleted_at),
      ),
    )
    .all();
  for (const { id, sealed } of privateItems) {
    // Made private here, but the server never took it
    if ((!sealed || sealed === 'pending') && !pending.has(`items:${id}`)) {
      saveRow(db, 'items', { id, sealed: 'pending', kept_private: PRIVATE });
      queued++;
    }
    for (const { table, row } of rowsOf(db, id)) {
      if (row.sealed || row.locked || pending.has(`${table}:${String(row.id)}`)) continue;
      if (table === 'documents' && !row.cipher_sha256) continue;
      saveRow(db, table, { id: String(row.id) });
      queued++;
    }
  }
  return queued;
}

/**
 * Rows still sealed although the person turned the thing off here (or said so): added on another phone
 * that hadn't heard yet. They go back readable, a bill only when its file is here (`hasFile`), as the
 * backup holds just the encrypted one. Only rows whose sealed copy itself says which thing they belong
 * to: the server could otherwise make a private row readable by moving it to a thing that is open.
 * (Notes in a claim, and papers of a renewal, name only the claim or renewal, so they stay sealed.)
 */
export function queueReadable(db: Db, hasFile: (documentId: string) => boolean): number {
  const pending = inOutbox(db);
  let queued = 0;
  const open = db
    .select({ id: items.id })
    .from(items)
    .where(and(isNull(items.sealed), eq(items.kept_private, TURNED_OFF), isNull(items.deleted_at)))
    .all();
  for (const { id } of open) {
    for (const { table, row } of rowsOf(db, id)) {
      if (!row.sealed || row.locked || !row.seal_n || row.item_id !== id) continue;
      if (pending.has(`${table}:${String(row.id)}`)) continue;
      if (table === 'documents' && !hasFile(String(row.id))) continue;
      saveRow(db, table, readable(table, row));
      queued++;
    }
  }
  return queued;
}

/** A row's change when it stops being private, by the person's own word */
export const readable = (table: SealedTable, row: Row) => ({
  id: String(row.id),
  ...(row.sealed ? { sealed: null } : {}),
  ...(table === 'documents' && { kept_private: 0 }),
});

/** Turns it off: everything goes back to the server readable, and the bills are sent again as they are */
export function turnOffPrivate(db: Db, itemId: string): void {
  saveRow(db, 'items', { id: itemId, sealed: null, kept_private: TURNED_OFF, off_seq: null });
  for (const { table, row } of rowsOf(db, itemId)) saveRow(db, table, readable(table, row));
}

/** A renewal's papers, live ones */
const papersOf = (db: Db, renewalId: string): Row[] =>
  db
    .select()
    .from(documents)
    .where(and(eq(documents.renewal_id, renewalId), isNull(documents.deleted_at)))
    .all();
export const paperIds = (db: Db, renewalId: string) =>
  papersOf(db, renewalId).map((d) => String(d.id));

/**
 * Would this renewal stop being private by belonging to `itemId` (or to nothing) instead? True only for
 * one that is private now: the form asks first.
 */
export function leavesPrivate(db: Db, renewalId: string, itemId: string | null): boolean {
  const r = db.select().from(renewals).where(eq(renewals.id, renewalId)).get();
  return !!r && r.item_id !== itemId && itemIsPrivate(db, r.item_id) && !itemIsPrivate(db, itemId);
}

/** After the person said so: its papers go back readable with it (renewals/model.ts updateRenewal) */
export function papersReadable(db: Db, renewalId: string): void {
  for (const d of papersOf(db, renewalId)) saveRow(db, 'documents', readable('documents', d));
}

/** Things the server says are no longer private, waiting for the person's answer on this phone */
export function askedAbout(db: Db) {
  return db
    .select({ id: items.id, name: items.name, locked: items.locked })
    .from(items)
    .where(and(isNotNull(items.off_seq), isNull(items.deleted_at)))
    .all();
}

/** "Yes, I turned it off on my other phone": what was held back is taken with the next pull */
export function believeOff(db: Db, itemId: string): void {
  db.transaction((tx) => {
    const item = tx.select().from(items).where(eq(items.id, itemId)).get();
    if (!item || item.off_seq === null) return;
    for (const { table, row } of rowsOf(tx as unknown as Db, itemId)) {
      const t = tables[table];
      tx.update(t)
        .set({ sealed: null, ...(table === 'documents' && { kept_private: 0 }) } as never)
        .where(eq(t.id, String(row.id)))
        .run();
    }
    tx.update(items)
      .set({ sealed: null, kept_private: TURNED_OFF, off_seq: null })
      .where(eq(items.id, itemId))
      .run();
    tx.update(sync_state)
      .set({
        last_pull_seq: sql`min(${sync_state.last_pull_seq}, ${Math.max(0, item.off_seq - 1)})`,
      })
      .where(eq(sync_state.id, 1))
      .run();
  });
}

/**
 * "No, I didn't": private again, and this phone's words win over whatever the server has now. The base
 * lists every private column, so all of them count as changed here. Needs the key.
 */
export function keepPrivate(db: Db, itemId: string): void {
  db.transaction((tx) => {
    const item = tx.select().from(items).where(eq(items.id, itemId)).get();
    if (!item || item.off_seq === null || item.locked) return;
    tx.update(items)
      .set({ sealed: 'pending', kept_private: PRIVATE, off_seq: null })
      .where(eq(items.id, itemId))
      .run();
    const at = new Date().toISOString();
    for (const { table, row } of [
      { table: 'items' as SealedTable, row: item as Row },
      ...rowsOf(tx as unknown as Db, itemId),
    ]) {
      const id = String(row.id);
      const base: Row = { sealed: null };
      for (const c of [...PRIVATE_COLUMNS[table], ...PARENTS[table]]) base[c] = null;
      const mine = and(eq(outbox.table_name, table), eq(outbox.row_id, id));
      const waits = tx.select().from(outbox).where(mine).get();
      if (waits) {
        if (waits.base)
          tx.update(outbox)
            .set({ base: { ...base, ...waits.base }, rev: waits.rev + 1 })
            .where(mine)
            .run();
        continue;
      }
      tx.insert(outbox)
        .values({
          table_name: table,
          row_id: id,
          op: 'upsert',
          base_seq: Number(row.server_seq ?? 0),
          base,
          created_at: at,
        })
        .run();
    }
  });
}

/**
 * Does this key open everything this phone has locked? Every row, not just the first: a server that
 * made up a key could have made up one row to go with it. (True when nothing is locked.)
 */
export function opensLocked(db: Db, key: Uint8Array): boolean {
  return sealedTables.every((table) => {
    const t = tables[table];
    const rows = db
      .select({ id: t.id, sealed: t.sealed })
      .from(t)
      .where(and(eq(t.locked, 1), isNotNull(t.sealed)))
      .all();
    return rows.every((r) => openRow(key, table, r.id, r.sealed!) !== null);
  });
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
 * Past renewals from both: a renewal marked renewed while locked here (an older app allowed it) has only
 * that one entry, and the sealed copy has the rest. Newest first, as the app keeps them.
 */
function mergeHistory(here: unknown, sealed: unknown): Row[] {
  const list = (h: unknown): Row[] => (Array.isArray(h) ? (h as Row[]) : []);
  const all = new Map(
    [...list(sealed), ...list(here)].map((e) => [`${String(e.done_on)} ${String(e.due_on)}`, e]),
  );
  return [...all.values()].sort((a, b) => String(b.done_on).localeCompare(String(a.done_on)));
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
      // Still waiting for the person's answer, if it was
      if (table === 'items') out.off_seq = row.off_seq;
      for (const k of changes.get(String(row.id)) ?? [])
        if (k in row && !LOCK_COLUMNS.has(k))
          out[k] = k === 'history' ? mergeHistory(row[k], out[k]) : row[k];
      db.update(t)
        .set(out as never)
        .where(eq(t.id, String(row.id)))
        .run();
      opened++;
    }
  }
  return opened;
}
