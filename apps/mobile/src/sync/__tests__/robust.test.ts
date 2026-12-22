// One bad row, a dead connection or an app update must not stop sync for good
import { readFileSync } from 'node:fs';
import { eq } from 'drizzle-orm';
import { items, outbox, sync_issues, sync_state } from '@/db/schema';
import { fetchWithin, TimeoutError, within } from '@/lib/limits';
import { type PushChange, type SyncApi, SyncHttpError } from '@/sync/api';
import { createSyncEngine, SCHEMA_VERSION } from '@/sync/engine';
import { saveRow } from '@/sync/local';
import { backedUp } from '@/sync/backedUp';
import { cleanText } from '@/sync/text';
import { memoryDb } from '@/test/memoryDb';

const VAULT = '10000000-0000-0000-0000-000000000001';
const add = (db: ReturnType<typeof memoryDb>, id: string, name = id) =>
  saveRow(db, 'items', { id, vault_id: VAULT, name, category: 'other', source: 'manual' });

/** A server that can't take a batch with one of `bad` in it */
function server(bad: (c: PushChange) => boolean, status = 500) {
  const taken: string[] = [];
  const pull = jest.fn(async (q: { since: number }) => ({
    rows: {},
    next_since: q.since,
    has_more: false,
    removed_vaults: [],
    joined_vaults: [],
    server_time: '2026-12-05T10:00:00Z',
  }));
  const push = jest.fn(async ({ changes }: { changes: PushChange[] }) => {
    if (changes.some(bad)) throw new SyncHttpError(status, 'internal', 'no');
    taken.push(...changes.map((c) => c.row.id));
    return {
      applied: changes.map((c, i) => ({ table: c.table, id: c.row.id, server_seq: i + 1 })),
      conflicts: [],
      rejected: [],
    };
  });
  return { api: { push, pull } as unknown as SyncApi, push, pull, taken };
}

it('a row the server cannot read does not hold up the others', async () => {
  const db = memoryDb();
  for (const id of ['a', 'b', 'c', 'bad', 'd']) add(db, id);
  const s = server((c) => c.row.id === 'bad', 400);
  await createSyncEngine({ db, api: s.api, deviceId: 'dev' }).sync();
  expect(s.taken.sort()).toEqual(['a', 'b', 'c', 'd']);
  expect(s.pull).toHaveBeenCalled();
  expect(db.select().from(sync_issues).all()).toMatchObject([{ row_id: 'bad', kind: 'rejected' }]);
  expect(db.select().from(outbox).all()).toHaveLength(0);
});

it('a row the server breaks on waits for later syncs, and is refused only after many', async () => {
  const db = memoryDb();
  for (const id of ['a', 'bad', 'd']) add(db, id);
  const s = server((c) => c.row.id === 'bad');
  const engine = createSyncEngine({ db, api: s.api, deviceId: 'dev' });
  await engine.sync();
  expect(s.taken.sort()).toEqual(['a', 'd']);
  expect(s.pull).toHaveBeenCalled();
  for (let i = 1; i < 10; i++) {
    add(db, `more${i}`);
    await engine.sync();
  }
  expect(db.select().from(sync_issues).all()).toHaveLength(0);
  expect(db.select().from(outbox).all()).toMatchObject([{ row_id: 'bad', attempts: 10 }]);
  add(db, 'last');
  await engine.sync();
  expect(db.select().from(sync_issues).all()).toMatchObject([{ row_id: 'bad', kind: 'rejected' }]);
  expect(db.select().from(outbox).all()).toHaveLength(0);
});

it('a server that goes down half way costs no change', async () => {
  const db = memoryDb();
  for (let i = 0; i < 40; i++) add(db, `i${i}`);
  let down = true;
  // It takes only the second call: the first half
  const s = server(() => down && s.push.mock.calls.length !== 2);
  const engine = createSyncEngine({ db, api: s.api, deviceId: 'dev' });
  await engine.sync();
  expect(s.taken).toHaveLength(20);
  expect(s.push.mock.calls.length).toBeLessThan(20);
  expect(db.select().from(sync_issues).all()).toHaveLength(0);
  expect(db.select().from(outbox).all()).toHaveLength(20);
  down = false;
  await engine.sync();
  expect(s.taken).toHaveLength(40);
  expect(db.select().from(outbox).all()).toHaveLength(0);
});

it('a server that is down refuses nothing: everything waits, and it is not asked for each row', async () => {
  const db = memoryDb();
  for (let i = 0; i < 100; i++) add(db, `i${i}`);
  const s = server(() => true);
  await expect(createSyncEngine({ db, api: s.api, deviceId: 'dev' }).sync()).rejects.toBeInstanceOf(
    SyncHttpError,
  );
  expect(db.select().from(outbox).all()).toHaveLength(100);
  expect(db.select().from(sync_issues).all()).toHaveLength(0);
  expect(s.push.mock.calls.length).toBeLessThan(15);
  expect(s.pull).toHaveBeenCalled(); // what others changed still comes in
});

it('changes that must wait do not fill the batch', async () => {
  const db = memoryDb();
  for (let i = 0; i < 205; i++) add(db, `w${i}`);
  add(db, 'ready');
  const s = server(() => false);
  const codec = {
    seal: (_t: string, row: Record<string, unknown>, base: Record<string, unknown> | null) =>
      String(row.id).startsWith('w') ? ('wait' as const) : { row, base },
    open: (_t: string, row: Record<string, unknown>) => row,
    take: (_t: string, row: Record<string, unknown>) => ({ row, kept: false }),
  };
  await createSyncEngine({ db, api: s.api, deviceId: 'dev', codec }).sync();
  expect(s.taken).toEqual(['ready']);
  expect(db.select().from(outbox).all()).toHaveLength(205);
});

it('half an emoji and NUL never get in', () => {
  expect(cleanText({ a: 'x\ud83d', b: ['\udE00y', 'ok 😀'], c: 'n\u0000ul', d: 5 })).toEqual({
    a: 'x',
    b: ['y', 'ok 😀'],
    c: 'nul',
    d: 5,
  });
  const db = memoryDb();
  add(db, 'cut', 'Fridge 😀'.slice(0, -1));
  expect(db.select().from(items).get()?.name).toBe('Fridge ');
});

it('the schema version is the number of device migrations', () => {
  const journal = JSON.parse(
    readFileSync(`${__dirname}/../../../drizzle/meta/_journal.json`, 'utf8'),
  ) as { entries: unknown[] };
  expect(SCHEMA_VERSION).toBe(journal.entries.length);
});

it('after an update everything is pulled again, once', async () => {
  const db = memoryDb();
  db.insert(sync_state)
    .values({ id: 1, schema_version: SCHEMA_VERSION - 1, last_pull_seq: 40 })
    .run();
  const s = server(() => false);
  const engine = createSyncEngine({ db, api: s.api, deviceId: 'dev' });
  await engine.sync();
  expect(s.pull.mock.calls[0]![0].since).toBe(0);
  db.update(sync_state).set({ last_pull_seq: 40 }).where(eq(sync_state.id, 1)).run();
  await engine.sync();
  expect(s.pull.mock.calls.at(-1)![0].since).toBe(40);
});

it('a request that never answers ends', async () => {
  let signal: AbortSignal | undefined;
  globalThis.fetch = ((_u: string, init: RequestInit) => {
    signal = init.signal!;
    return new Promise(() => undefined);
  }) as never;
  await expect(fetchWithin(20)('http://x')).rejects.toBeInstanceOf(TimeoutError);
  expect(signal?.aborted).toBe(true);
  await expect(within(1000, Promise.resolve('in time'))).resolves.toBe('in time');
});

it('says when changes have waited over a day for a failing sync, and only then', () => {
  const db = memoryDb();
  const now = Date.now();
  expect(backedUp(db, true, now)).toEqual({ last: null, stale: false });
  add(db, 'a');
  expect(backedUp(db, true, now).stale).toBe(false);
  const later = now + 25 * 3_600_000;
  expect(backedUp(db, true, later).stale).toBe(true);
  const at = new Date(later - 1000).toISOString();
  db.insert(sync_state).values({ id: 1, schema_version: SCHEMA_VERSION, last_pull_at: at }).run();
  expect(backedUp(db, false, later)).toEqual({ last: at, stale: false });
});
