// Sync engine: push the outbox, then pull until up to date (02_DB_DESIGN.md section 7).
import { and, eq, inArray, isNotNull, notInArray, sql } from 'drizzle-orm';
import { outbox, sync_issues, sync_state } from '@/db/schema';
import type { Db } from '@/db/types';
import {
  itemsFirst,
  LOCK_COLUMNS,
  PARENTS,
  PRIVATE_COLUMNS,
  isSealedTable,
  type RowCodec,
} from '@/features/private/rows';
import {
  type PullResult,
  type PushChange,
  type PushResult,
  type SyncApi,
  SyncHttpError,
} from './api';
import { changedFrom } from './base';
import { requeueUnbacked } from './requeue';
import { cleanText } from './text';
import {
  isSyncedTable,
  pickColumns,
  type PushableTableName,
  pushableTables,
  type SyncedTableName,
  syncedTables,
  vaultScopedTables,
} from './tables';

/**
 * Device database schema version, sent with every sync: the number of device migrations (a test checks
 * it). After an update that raises it everything is pulled again, to fill in the new columns.
 */
export const SCHEMA_VERSION = 9;
const PUSH_BATCH = 200;
const PULL_PAGE = 500;
const ISSUE_DAYS = 7;
/** Refused because it must be sealed, or was sealed from an old copy: see keepToSeal */
const MUST_BE_SEALED = 'must_be_sealed';
const STALE_SEALED = 'stale_sealed';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Someone else signed in (or the user signed out) during a sync: its answers are thrown away */
export class AccountChangedError extends Error {
  override name = 'AccountChangedError';
}

export interface SyncReport {
  pushed: number;
  conflictsLost: number;
  rejected: number;
  pulled: number;
  removedVaults: number;
  /** Things and renewals taken off this phone */
  removedRows: number;
}

/** Whether it changed anything a screen may show */
export const changedAnything = (r: SyncReport): boolean => Object.values(r).some((n) => n > 0);

export interface SyncEngine {
  /** Runs one full sync. Calls made while one is running wait for it instead of starting another. */
  sync(): Promise<SyncReport>;
}

/** A single row the server broke on while it took others, and one it was too broken to be asked about */
const SERVER_ERROR = 'server_error';
const NOT_SENT = 'not_sent';
/** Syncs in which the server may break on a row before it is refused, so an outage never costs a change */
const SERVER_TRIES = 10;

export function createSyncEngine(options: {
  db: Db;
  api: SyncApi;
  deviceId: string;
  now?: () => Date;
  /** Who is signed in now */
  account?: () => string | null;
  /** Seals extra-private rows on the way out and opens them on the way in (features/private) */
  codec?: RowCodec;
  /** Items the plan backs up; the free plan's number when missing */
  itemLimit?: () => number;
}): SyncEngine {
  const { db, api, deviceId } = options;
  /** A server row as it is to be stored: opened, and checked against the phone's own copy */
  const take = (
    table: string,
    row: Record<string, unknown>,
    local: Record<string, unknown> | undefined,
  ) => options.codec?.take(table, row, local) ?? { row, kept: false };
  const now = options.now ?? (() => new Date());
  let running: Promise<SyncReport> | null = null;
  let startedBy: string | null = null;
  /** Refused as must_be_sealed in this run: not sent again before the pull */
  let held = new Set<string>();
  /** Outbox entries that can't go in this run: left out, so they don't fill every batch */
  let waiting = new Set<number>();

  /** After every answer, before writing it: is this still the account that asked? */
  function sameAccount<T>(answer: T): T {
    if (options.account && options.account() !== startedBy) throw new AccountChangedError();
    return answer;
  }

  function state() {
    const s = db.select().from(sync_state).where(eq(sync_state.id, 1)).get();
    if (s && s.schema_version >= SCHEMA_VERSION) return s;
    if (s)
      db.update(sync_state)
        .set({ schema_version: SCHEMA_VERSION, last_pull_seq: 0 })
        .where(eq(sync_state.id, 1))
        .run();
    else db.insert(sync_state).values({ id: 1, schema_version: SCHEMA_VERSION }).run();
    return db.select().from(sync_state).where(eq(sync_state.id, 1)).get()!;
  }

  function clearRejected(tx: Tx, table: string, id: string) {
    tx.delete(sync_issues)
      .where(
        and(
          eq(sync_issues.table_name, table),
          eq(sync_issues.row_id, id),
          eq(sync_issues.kind, 'rejected'),
        ),
      )
      .run();
  }

  function logIssue(
    tx: Tx,
    entry: {
      table: string;
      id: string;
      kind: 'server_won' | 'rejected';
      code?: string;
      message?: string;
      local?: unknown;
      base?: Record<string, unknown> | null;
    },
  ) {
    // One record per refused row, however often it is tried (rejected.ts, requeue.ts)
    if (entry.kind === 'rejected') clearRejected(tx, entry.table, entry.id);
    tx.insert(sync_issues)
      .values({
        table_name: entry.table,
        row_id: entry.id,
        kind: entry.kind,
        code: entry.code ?? null,
        message: entry.message ?? null,
        local_row: (entry.local as Record<string, unknown> | undefined) ?? null,
        base: entry.base ?? null,
        created_at: now().toISOString(),
      })
      .run();
  }

  /** Writes a row from the server into the device table (only the columns the device knows) */
  function storeServerRow(tx: Tx | Db, table: SyncedTableName, row: Record<string, unknown>) {
    const t = syncedTables[table];
    const values = pickColumns(table, row);
    if (table === 'vault_members') {
      const vm = syncedTables.vault_members;
      tx.insert(vm)
        .values(values as never)
        .onConflictDoUpdate({ target: [vm.vault_id, vm.user_id], set: values as never })
        .run();
    } else {
      const idCol = (t as typeof syncedTables.items).id;
      tx.insert(t)
        .values(values as never)
        .onConflictDoUpdate({ target: idCol, set: values as never })
        .run();
    }
  }

  function localRow(tx: Tx | Db, table: PushableTableName, id: string) {
    const t = syncedTables[table];
    return tx.select().from(t).where(eq(t.id, id)).get() as Record<string, unknown> | undefined;
  }

  // Push -----------------------------------------------------------------------------------------------

  /**
   * Sends a batch. One the server can't take at all (400: it can't read it; 500: it broke on it) is
   * halved until the row at fault is alone, and the others aren't held up by it. A row it can't read is
   * refused; one it broke on may only have met a server going down, so that one waits (SERVER_TRIES).
   */
  async function pushAll(changes: PushChange[]): Promise<PushResult> {
    const all: PushResult = { applied: [], conflicts: [], rejected: [] };
    let failures = 0;
    let taken = false;
    let broke: unknown;
    const unsent = (part: PushChange[], code: string) =>
      all.rejected.push(...part.map(({ table, row }) => ({ table, id: row.id, code })));
    const send = async (part: PushChange[]): Promise<void> => {
      // It went down on the way. What it took is settled; the rest is for the next sync.
      if (failures > 10) return void unsent(part, NOT_SENT);
      try {
        const r = await api.push({
          device_id: deviceId,
          schema_version: SCHEMA_VERSION,
          changes: part,
        });
        taken = true;
        failures = 0;
        all.applied.push(...r.applied);
        all.conflicts.push(...r.conflicts);
        all.rejected.push(...r.rejected);
      } catch (e) {
        const status = e instanceof SyncHttpError ? e.status : 0;
        // Failing again and again without taking anything: the server is down, not one row wrong
        if ((status !== 400 && status !== 500) || (++failures > 10 && !taken)) throw e;
        if (failures > 10) return void unsent(part, NOT_SENT);
        if (part.length > 1) {
          const half = Math.ceil(part.length / 2);
          await send(part.slice(0, half));
          await send(part.slice(half));
          return;
        }
        broke = e;
        unsent(part, status === 400 ? 'unreadable' : SERVER_ERROR);
      }
    };
    await send(changes);
    // It took nothing at all: that is the server, and says nothing about these rows
    if (!taken && broke && all.rejected.every((x) => x.code !== 'unreadable')) throw broke;
    return all;
  }

  async function pushOnce(report: SyncReport): Promise<boolean> {
    const entries = db
      .select()
      .from(outbox)
      .where(notInArray(outbox.id, [...waiting]))
      .orderBy(outbox.id)
      .limit(PUSH_BATCH)
      .all();
    if (entries.length === 0) return false;

    const changes: PushChange[] = [];
    const sent = new Map<string, (typeof entries)[number] & { row: Record<string, unknown> }>();
    for (const e of entries) {
      const table = e.table_name as PushableTableName;
      const row = (pushableTables as readonly string[]).includes(table)
        ? localRow(db, table, e.row_id)
        : undefined;
      if (!row) {
        db.delete(outbox).where(eq(outbox.id, e.id)).run(); // the row is gone; nothing to send
        continue;
      }
      if (held.has(`${table}:${e.row_id}`)) {
        waiting.add(e.id);
        continue;
      }
      const { server_seq: _seq, updated_by: _by, ...local } = cleanText(row);
      const out = options.codec
        ? options.codec.seal(table, local, (e.base as Record<string, unknown> | null) ?? null)
        : { row: local, base: e.base };
      if (out === 'wait') {
        waiting.add(e.id); // an extra-private bill not ready yet: it stays for later
        continue;
      }
      changes.push({
        table,
        op: e.op,
        base_seq: e.base_seq,
        ...(out.base && { base: out.base }),
        row: out.row as PushChange['row'],
      });
      sent.set(`${table}:${e.row_id}`, { ...e, row });
    }
    // Only rows that were gone, or that wait: look at the next ones
    if (changes.length === 0) return true;

    const result: PushResult = sameAccount(await pushAll(itemsFirst(changes)));

    db.transaction((tx) => {
      // Clears the outbox entry unless the row was edited again while the push was in flight;
      // then it stays, with only the new edits, based on the version the server now has.
      // `serverRow` replaces the phone's copy, except for those new edits.
      const settle = (
        table: PushableTableName,
        id: string,
        serverSeq: number | null,
        serverRow?: Record<string, unknown>,
      ) => {
        const e = sent.get(`${table}:${id}`);
        const local = localRow(tx, table, id);
        const newer = e && local ? changedFrom(e.row, local) : {};
        if (serverRow) {
          const mine: Record<string, unknown> = {};
          for (const k of Object.keys(newer)) {
            mine[k] = local![k];
            newer[k] = serverRow[k] ?? null;
          }
          if (local?.deleted_at && !e?.row.deleted_at) mine.deleted_at = local.deleted_at;
          if (Object.keys(mine).length) mine.updated_at = local!.updated_at;
          storeServerRow(tx, table, { ...take(table, serverRow, local).row, ...mine });
        }
        if (!e) return;
        const current = tx.select().from(outbox).where(eq(outbox.id, e.id)).get();
        if (!current) return;
        if (current.rev === e.rev) tx.delete(outbox).where(eq(outbox.id, e.id)).run();
        else if (serverSeq !== null)
          tx.update(outbox)
            .set({ base_seq: serverSeq, base: newer })
            .where(eq(outbox.id, e.id))
            .run();
      };

      /**
       * The row belongs to a thing another phone made extra private before this one heard, or its
       * sealed copy was made from an older one than the server has. The change isn't lost: it stays in
       * the outbox, and is sent again sealed (once this phone knows, and has the key). The server's
       * copy, when it sent one, comes in now under this phone's changes, so the next push seals both;
       * otherwise the next pull brings the thing, which is what was missing.
       */
      const keepToSeal = (
        table: PushableTableName,
        id: string,
        stale: boolean,
        serverRow?: Record<string, unknown>,
      ) => {
        const e = sent.get(`${table}:${id}`);
        if (!e) return;
        const local = localRow(tx, table, id);
        if (serverRow && local) {
          report.pulled++; // stored below, and the pull skips it: the screens must still hear of it
          const { row: theirs, kept } = take(table, serverRow, local);
          if (theirs.off_seq != null) {
            // "Not private any more", says the server: the change waits for the person's answer
            storeServerRow(tx, table, theirs);
            return;
          }
          // What this phone changed: the base's fields (all of them for a whole row), and any since.
          // When the server's copy can't be taken, this phone's words are all sent again.
          const changed = Object.keys({
            ...(e.base ? { ...e.base, ...changedFrom(e.row, local) } : changedFrom(theirs, local)),
            ...(kept &&
              isSealedTable(table) &&
              Object.fromEntries(
                [...PRIVATE_COLUMNS[table], ...PARENTS[table]].map((k) => [k, 1]),
              )),
          }).filter((k) => !LOCK_COLUMNS.has(k));
          const mine: Record<string, unknown> = {};
          const base: Record<string, unknown> = {};
          for (const k of changed) {
            mine[k] = local[k];
            base[k] = (kept ? serverRow : theirs)[k] ?? null;
          }
          // Made private or turned off here: that stands, whatever the server's copy says
          const locking = stale && (local.sealed === 'pending' || (e.base && 'sealed' in e.base));
          if (locking)
            for (const k of ['sealed', 'kept_private']) if (k in local) mine[k] = local[k];
          if (locking || kept) base.sealed = serverRow.sealed ?? null;
          storeServerRow(tx, table, { ...theirs, ...mine, updated_at: local.updated_at });
          tx.update(outbox)
            .set({ base_seq: Number(serverRow.server_seq ?? 0), base })
            .where(eq(outbox.id, e.id))
            .run();
        }
        tx.update(outbox)
          .set({ attempts: sql`${outbox.attempts} + 1` })
          .where(eq(outbox.id, e.id))
          .run();
        if (stale) return; // sealed again from the server's copy, it can go at once
        held.add(`${table}:${id}`);
        // The thing it belongs to may have come by while this row waited: pull it again
        const seq = Number(local?.server_seq ?? 0);
        tx.update(sync_state)
          .set({ last_pull_seq: sql`min(${sync_state.last_pull_seq}, ${seq})` })
          .where(eq(sync_state.id, 1))
          .run();
      };

      for (const a of result.applied) {
        if (!isSyncedTable(a.table)) continue;
        const table = a.table as PushableTableName;
        const t = syncedTables[table];
        if (a.lost?.length) {
          logIssue(tx, { table, id: a.id, kind: 'server_won', local: localRow(tx, table, a.id) });
          report.conflictsLost++;
        }
        tx.update(t)
          .set({ server_seq: a.server_seq } as never)
          .where(eq(t.id, a.id))
          .run();
        settle(table, a.id, a.server_seq, a.server_row);
        // Deleted here while its first push was on the way: the server has it now, so delete it there
        const gone = tx
          .select({ deleted: t.deleted_at })
          .from(t)
          .where(eq(t.id, a.id))
          .get()?.deleted;
        if (gone && sent.get(`${a.table}:${a.id}`)?.op === 'upsert') {
          tx.insert(outbox)
            .values({
              table_name: a.table,
              row_id: a.id,
              op: 'delete',
              base_seq: a.server_seq,
              created_at: now().toISOString(),
            })
            .onConflictDoNothing()
            .run();
        }
        clearRejected(tx, a.table, a.id);
        report.pushed++;
      }
      for (const c of result.conflicts) {
        if (!isSyncedTable(c.table)) continue;
        const table = c.table as PushableTableName;
        logIssue(tx, { table, id: c.id, kind: 'server_won', local: localRow(tx, table, c.id) });
        settle(table, c.id, Number(c.server_row.server_seq ?? 0), c.server_row);
        report.conflictsLost++;
      }
      for (const r of result.rejected) {
        if ((r.code === MUST_BE_SEALED || r.code === STALE_SEALED) && isSyncedTable(r.table)) {
          const stale = r.code === STALE_SEALED;
          keepToSeal(r.table as PushableTableName, r.id, stale, r.server_row);
          continue;
        }
        const e = sent.get(`${r.table}:${r.id}`);
        if (e && (r.code === NOT_SENT || (r.code === SERVER_ERROR && e.attempts < SERVER_TRIES))) {
          waiting.add(e.id); // not again in this sync
          if (r.code === SERVER_ERROR)
            tx.update(outbox)
              .set({ attempts: sql`${outbox.attempts} + 1` })
              .where(eq(outbox.id, e.id))
              .run();
          continue;
        }
        if (r.code === 'conflict') {
          if (e)
            tx.update(outbox)
              .set({ attempts: sql`${outbox.attempts} + 1` })
              .where(eq(outbox.id, e.id))
              .run();
          continue; // try again next time
        }
        const local = isSyncedTable(r.table)
          ? localRow(tx, r.table as PushableTableName, r.id)
          : undefined;
        logIssue(tx, {
          table: r.table,
          id: r.id,
          kind: 'rejected',
          code: r.code,
          message: r.message,
          local,
          base: e?.base,
        });
        if (isSyncedTable(r.table)) settle(r.table as PushableTableName, r.id, null);
        // A pull may have skipped the server's newer version while this change was waiting: look again
        const seq = Number(local?.server_seq ?? 0);
        if (seq > 0) {
          tx.update(sync_state)
            .set({ last_pull_seq: sql`min(${sync_state.last_pull_seq}, ${seq})` })
            .where(eq(sync_state.id, 1))
            .run();
        }
        report.rejected++;
      }
      tx.update(sync_state)
        .set({ last_push_at: now().toISOString() })
        .where(eq(sync_state.id, 1))
        .run();
    });
    return true;
  }

  // Pull ------------------------------------------------------------------------------------------------

  function applyPage(tx: Tx, page: PullResult, report: SyncReport) {
    const pending = new Set(
      tx
        .select({ t: outbox.table_name, id: outbox.row_id })
        .from(outbox)
        .all()
        .map((e) => `${e.t}:${e.id}`),
    );

    for (const [table, rows] of Object.entries(page.rows)) {
      if (!isSyncedTable(table)) continue; // a table this app version doesn't know yet
      for (const row of rows) {
        const id = String(row.id ?? '');
        if (id && pending.has(`${table}:${id}`)) continue; // a local edit is waiting; the push settles it
        const have =
          table !== 'vault_members' && id
            ? localRow(tx, table as PushableTableName, id)
            : undefined;
        // The same version is stored again: the server may have filled in or corrected columns
        // the phone didn't know when it pushed (created_by, the vault after a move)
        if (have && Number(have.server_seq) > Number(row.server_seq ?? 0)) continue;
        storeServerRow(tx, table, take(table, row, have).row);
        report.pulled++;
      }
    }
  }

  function removeVaults(tx: Tx, vaultIds: string[], report: SyncReport) {
    // A vault with private things is the person's own: it is never taken away (removeRows too)
    const kept = vaultIds.length
      ? new Set(
          tx
            .select({ id: syncedTables.items.vault_id })
            .from(syncedTables.items)
            .where(eq(syncedTables.items.kept_private, 1))
            .all()
            .map((i) => i.id),
        )
      : new Set();
    vaultIds = vaultIds.filter((v) => !kept.has(v));
    if (vaultIds.length === 0) return;
    for (const table of vaultScopedTables) {
      const t = syncedTables[table];
      tx.delete(t).where(inArray(t.vault_id, vaultIds)).run();
    }
    tx.delete(syncedTables.vaults).where(inArray(syncedTables.vaults.id, vaultIds)).run();
    dropOrphanedOutbox(tx);
    report.removedVaults += vaultIds.length;
  }

  /** Items and renewals that moved to a vault this user isn't in, with all that belongs to them */
  function removeRows(tx: Tx, rows: { table: string; id: string }[]) {
    const { items, renewals, documents, coverages, service_events, claims, claim_events } =
      syncedTables;
    const ids = (table: string) => rows.filter((r) => r.table === table).map((r) => r.id);
    // Private things can't move to another vault, so the server has no reason to take one away. Gone
    // and sent again readable, this phone would have forgotten that it is private.
    const kept = new Set(
      [
        tx.select({ id: items.id }).from(items).where(eq(items.kept_private, 1)).all(),
        tx.select({ id: renewals.id }).from(renewals).where(isNotNull(renewals.sealed)).all(),
      ].flatMap((r) => r.map((x) => x.id)),
    );
    const itemIds = ids('items').filter((id) => !kept.has(id));
    const renewalIds = ids('renewals').filter((id) => !kept.has(id));
    if (itemIds.length) {
      renewalIds.push(
        ...tx
          .select({ id: renewals.id })
          .from(renewals)
          .where(inArray(renewals.item_id, itemIds))
          .all()
          .map((r) => r.id),
      );
      const claimIds = tx
        .select({ id: claims.id })
        .from(claims)
        .where(inArray(claims.item_id, itemIds))
        .all()
        .map((c) => c.id);
      tx.delete(claim_events).where(inArray(claim_events.claim_id, claimIds)).run();
      for (const t of [claims, service_events, coverages, documents])
        tx.delete(t).where(inArray(t.item_id, itemIds)).run();
      tx.delete(items).where(inArray(items.id, itemIds)).run();
    }
    if (renewalIds.length) {
      tx.delete(documents).where(inArray(documents.renewal_id, renewalIds)).run();
      tx.delete(renewals).where(inArray(renewals.id, renewalIds)).run();
    }
    if (rows.length) dropOrphanedOutbox(tx);
  }

  /** Outbox entries whose rows are gone from the phone */
  function dropOrphanedOutbox(tx: Tx) {
    for (const table of pushableTables) {
      const t = syncedTables[table];
      tx.delete(outbox)
        .where(
          and(
            eq(outbox.table_name, table),
            sql`${outbox.row_id} not in (select ${t.id} from ${t})`,
          ),
        )
        .run();
    }
  }

  async function pull(report: SyncReport) {
    for (;;) {
      const s = state();
      const page = sameAccount(
        await api.pull({
          since: s.last_pull_seq,
          limit: PULL_PAGE,
          schema_version: SCHEMA_VERSION,
        }),
      );
      db.transaction((tx) => {
        applyPage(tx, page, report);
        removeVaults(tx, page.removed_vaults, report);
        removeRows(tx, page.removed_rows ?? []);
        report.removedRows += page.removed_rows?.length ?? 0;
        const pendingVaults = [
          ...new Set([...state().pending_vaults, ...page.joined_vaults]),
        ].filter((v) => !page.removed_vaults.includes(v));
        tx.update(sync_state)
          .set({
            // Set back meanwhile (private/store.ts believeOff): from there again, not from this page on
            last_pull_seq: Math.min(
              Math.max(s.last_pull_seq, page.next_since),
              state().last_pull_seq < s.last_pull_seq ? state().last_pull_seq : Infinity,
            ),
            pending_vaults: pendingVaults,
            last_pull_at: now().toISOString(),
          })
          .where(eq(sync_state.id, 1))
          .run();
      });
      if (!page.has_more) break;
    }

    // Vaults joined since the last pull: fetch each in full (03_API_DESIGN.md section 4.3)
    for (const vaultId of state().pending_vaults) {
      let since = 0;
      for (;;) {
        const page = sameAccount(
          await api.pull({
            since,
            limit: PULL_PAGE,
            vault_id: vaultId,
            schema_version: SCHEMA_VERSION,
          }),
        );
        db.transaction((tx) => applyPage(tx, page, report));
        since = page.next_since;
        if (!page.has_more) break;
      }
      db.update(sync_state)
        .set({ pending_vaults: state().pending_vaults.filter((v) => v !== vaultId) })
        .where(eq(sync_state.id, 1))
        .run();
    }
  }

  async function run(): Promise<SyncReport> {
    const report: SyncReport = {
      pushed: 0,
      conflictsLost: 0,
      rejected: 0,
      pulled: 0,
      removedVaults: 0,
      removedRows: 0,
    };
    startedBy = options.account?.() ?? null;
    held = new Set();
    waiting = new Set();
    state();
    requeueUnbacked(db, now, options.itemLimit?.());
    // Push until the outbox is empty (or 10 batches, to bound one run)
    let failed: unknown = null;
    for (let i = 0; i < 10; i++) {
      try {
        if (!(await pushOnce(report))) break;
      } catch (e) {
        // What others changed still comes in; an old app, or nobody signed in, gets nothing more
        if (!(e instanceof SyncHttpError) || e.status < 500) throw e;
        failed = e;
        break;
      }
      if (
        db
          .select({ n: sql<number>`count(*)` })
          .from(outbox)
          .where(sql`${outbox.attempts} < 5`)
          .get()?.n === 0
      )
        break;
    }
    await pull(report);
    if (failed) throw failed;
    const cutoff = new Date(now().getTime() - ISSUE_DAYS * 86_400_000).toISOString();
    db.delete(sync_issues)
      .where(sql`${sync_issues.created_at} < ${cutoff} and ${sync_issues.kind} <> 'rejected'`)
      .run();
    return report;
  }

  return {
    sync() {
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
  };
}
