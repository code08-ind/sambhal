import { eq } from 'drizzle-orm';
import {
  coverages,
  items,
  outbox,
  sync_issues,
  sync_state,
  vault_members,
  vaults,
} from '@/db/schema';
import type { PullResult, PushResult, SyncApi } from '@/sync/api';
import { AccountChangedError, changedAnything, createSyncEngine } from '@/sync/engine';
import { deleteRow, saveRow } from '@/sync/local';
import { rejectedRows, retryRejected } from '@/sync/rejected';
import { memoryDb } from '@/test/memoryDb';

const V1 = '10000000-0000-0000-0000-000000000001';
const V2 = '10000000-0000-0000-0000-000000000002';

const emptyPull = (since = 0): PullResult => ({
  rows: {},
  next_since: since,
  has_more: false,
  removed_vaults: [],
  joined_vaults: [],
  server_time: '2026-12-05T10:00:00Z',
});
const noPush: PushResult = { applied: [], conflicts: [], rejected: [] };

/** A fake server: answers from queues and records what it was sent */
function fakeApi(script: { push?: PushResult[]; pull?: PullResult[] }) {
  const calls = {
    push: [] as Parameters<SyncApi['push']>[0][],
    pull: [] as Parameters<SyncApi['pull']>[0][],
  };
  const api: SyncApi = {
    async push(body) {
      calls.push.push(body);
      return script.push?.shift() ?? noPush;
    },
    async pull(q) {
      calls.pull.push(q);
      return script.pull?.shift() ?? emptyPull(q.since);
    },
  };
  return { api, calls };
}

const serverItem = (id: string, seq: number, extra: Record<string, unknown> = {}) => ({
  id,
  vault_id: V1,
  name: 'From server',
  category: 'other',
  currency: 'INR',
  status: 'active',
  source: 'manual',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
  server_seq: seq,
  updated_by: 'someone',
  a_column_from_a_newer_server: true,
  ...extra,
});

describe('sync engine', () => {
  it('drops an item that moved to a vault this user is not in, with what belongs to it', async () => {
    const db = memoryDb();
    const cov = {
      item_id: 'a',
      kind: 'warranty',
      starts_on: '2026-01-01',
      ends_on: '2027-01-01',
    };
    const { api } = fakeApi({
      pull: [
        {
          ...emptyPull(),
          rows: {
            items: [serverItem('a', 1), serverItem('b', 2)],
            coverages: [serverItem('c1', 3, cov), serverItem('c2', 4, { ...cov, item_id: 'b' })],
          },
          next_since: 4,
        },
        { ...emptyPull(4), removed_rows: [{ table: 'items', id: 'a' }] },
      ],
    });
    const engine = createSyncEngine({ db, api, deviceId: 'dev' });
    await engine.sync();
    saveRow(db, 'items', { id: 'a', room: 'Kitchen' }); // an edit waiting for it goes too
    await engine.sync();
    expect(
      db
        .select()
        .from(items)
        .all()
        .map((i) => i.id),
    ).toEqual(['b']);
    expect(
      db
        .select()
        .from(coverages)
        .all()
        .map((c) => c.id),
    ).toEqual(['c2']);
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });

  it('says that something changed when an edit is held back for a thing now private', async () => {
    const db = memoryDb();
    const now = serverItem('a', 2, { name: 'Extra private', sealed: 'v1.x' });
    const { api } = fakeApi({
      pull: [
        { ...emptyPull(), rows: { items: [serverItem('a', 1)] }, next_since: 1 },
        // Left out: the edit is still waiting
        { ...emptyPull(2), rows: { items: [now] } },
      ],
      push: [
        {
          ...noPush,
          rejected: [
            { table: 'items', id: 'a', code: 'must_be_sealed', message: '', server_row: now },
          ],
        },
      ],
    });
    const engine = createSyncEngine({ db, api, deviceId: 'dev' });
    await engine.sync();
    saveRow(db, 'items', { id: 'a', room: 'Kitchen' });
    // Or the open screen goes on showing it readable (runner.ts)
    expect(changedAnything(await engine.sync())).toBe(true);
    expect(db.select().from(items).get()?.sealed).toBe('v1.x');
    expect(changedAnything(await engine.sync())).toBe(false);
  });

  it('takes the vault the server has for a row it just pushed', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
    const { api } = fakeApi({
      push: [
        { applied: [{ table: 'items', id: 'a', server_seq: 9 }], conflicts: [], rejected: [] },
      ],
      pull: [
        {
          ...emptyPull(),
          rows: { items: [serverItem('a', 9, { vault_id: V2, created_by: 'me' })] },
          next_since: 9,
        },
      ],
    });
    await createSyncEngine({ db, api, deviceId: 'dev' }).sync();
    expect(db.select().from(items).get()).toMatchObject({ vault_id: V2, created_by: 'me' });
  });

  it('pushes the outbox and records the server_seq it gets back', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge', price_paise: 2499000 });
    const { api, calls } = fakeApi({
      push: [
        { applied: [{ table: 'items', id: 'a', server_seq: 81 }], conflicts: [], rejected: [] },
      ],
    });

    const report = await createSyncEngine({ db, api, deviceId: 'dev' }).sync();

    expect(report.pushed).toBe(1);
    const change = calls.push[0]!.changes[0]!;
    expect(change).toMatchObject({ table: 'items', op: 'upsert', base_seq: 0 });
    expect(change.row).toMatchObject({ id: 'a', name: 'Fridge', price_paise: 2499000 });
    expect(change.row).not.toHaveProperty('server_seq');
    expect(db.select().from(items).get()?.server_seq).toBe(81);
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });

  it('keeps an edit made while the push was in flight', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
    const api: SyncApi = {
      async push() {
        saveRow(db, 'items', { id: 'a', room: 'Kitchen' }); // the user edits during the request
        return {
          applied: [{ table: 'items', id: 'a', server_seq: 81 }],
          conflicts: [],
          rejected: [],
        };
      },
      pull: async (q) => emptyPull(q.since),
    };
    // One push batch only, so the second write is still waiting afterwards
    const engine = createSyncEngine({
      db,
      api: { ...api, push: jestOnce(api.push) },
      deviceId: 'dev',
    });
    await engine.sync();

    expect(db.select().from(outbox).get()).toMatchObject({ row_id: 'a', base_seq: 81 });
    expect(db.select().from(items).get()?.room).toBe('Kitchen');
  });

  describe('changes to different fields', () => {
    /** An item both the server and the phone have */
    const synced = () => {
      const db = memoryDb();
      saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge', notes: 'Old' });
      db.update(items).set({ server_seq: 40 }).run();
      db.delete(outbox).run();
      return db;
    };
    const waiting = (db: ReturnType<typeof memoryDb>) => db.select().from(outbox).get();
    const refusal = { table: 'items', id: 'a', code: 'invalid_request', message: 'no' };

    it('sends what each changed field was before the first waiting edit', async () => {
      const db = synced();
      saveRow(db, 'items', { id: 'a', name: 'Fridge', room: 'Kitchen', notes: 'New' });
      saveRow(db, 'items', { id: 'a', notes: 'Newer', brand: 'LG' });
      const { api, calls } = fakeApi({});
      await createSyncEngine({
        db,
        api: { ...api, push: jestOnce(api.push) },
        deviceId: 'd',
      }).sync();
      expect(calls.push[0]!.changes[0]).toMatchObject({
        base: { room: null, notes: 'Old', brand: null },
        row: { name: 'Fridge', room: 'Kitchen', notes: 'Newer', brand: 'LG' },
      });
      expect(calls.push[0]!.changes[0]!.base).not.toHaveProperty('name');
    });

    it('sends a new item whole, also after more edits', async () => {
      const db = memoryDb();
      saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
      saveRow(db, 'items', { id: 'a', room: 'Kitchen' });
      expect(waiting(db)?.base).toBeNull();
    });

    it('stores the merged row, and keeps a note of what lost', async () => {
      const db = synced();
      saveRow(db, 'items', { id: 'a', room: 'Kitchen', notes: 'Mine' });
      const { api } = fakeApi({
        push: [
          {
            ...noPush,
            applied: [
              {
                table: 'items',
                id: 'a',
                server_seq: 50,
                lost: ['notes'],
                server_row: serverItem('a', 50, { room: 'Kitchen', notes: 'Theirs', brand: 'LG' }),
              },
            ],
          },
        ],
      });
      const report = await createSyncEngine({ db, api, deviceId: 'd' }).sync();
      expect(report).toMatchObject({ pushed: 1, conflictsLost: 1 });
      expect(db.select().from(items).get()).toMatchObject({
        room: 'Kitchen',
        notes: 'Theirs',
        brand: 'LG',
        server_seq: 50,
      });
      expect(db.select().from(sync_issues).get()).toMatchObject({
        kind: 'server_won',
        local_row: { notes: 'Mine' },
      });
      expect(waiting(db)).toBeUndefined();
    });

    it.each(['applied', 'conflicts'] as const)(
      'keeps an edit made during the push on top of the row that comes back (%s)',
      async (answer) => {
        const db = synced();
        saveRow(db, 'items', { id: 'a', room: 'Kitchen' });
        const server_row = serverItem('a', 50, { room: 'Hall', notes: 'Theirs', brand: 'LG' });
        const push = async () => {
          saveRow(db, 'items', { id: 'a', notes: 'Typed meanwhile' });
          return answer === 'applied'
            ? { ...noPush, applied: [{ table: 'items', id: 'a', server_seq: 50, server_row }] }
            : {
                ...noPush,
                conflicts: [
                  { table: 'items', id: 'a', resolution: 'server_won' as const, server_row },
                ],
              };
        };
        const { api } = fakeApi({});
        await createSyncEngine({ db, api: { ...api, push: jestOnce(push) }, deviceId: 'd' }).sync();
        expect(db.select().from(items).get()).toMatchObject({
          room: 'Hall',
          notes: 'Typed meanwhile',
          brand: 'LG',
        });
        expect(waiting(db)).toMatchObject({ base_seq: 50, base: { notes: 'Theirs' } });
      },
    );

    it('stays deleted when the merged row of an earlier edit comes back', async () => {
      const db = synced();
      saveRow(db, 'items', { id: 'a', room: 'Kitchen' });
      const push = async () => {
        deleteRow(db, 'items', 'a');
        const server_row = serverItem('a', 50, { room: 'Kitchen' });
        return { ...noPush, applied: [{ table: 'items', id: 'a', server_seq: 50, server_row }] };
      };
      const { api } = fakeApi({});
      await createSyncEngine({ db, api: { ...api, push: jestOnce(push) }, deviceId: 'd' }).sync();
      expect(db.select().from(items).get()?.deleted_at).toBeTruthy();
      expect(waiting(db)).toMatchObject({ op: 'delete', base_seq: 50 });
    });

    it('sends a refused change again with the correction, and what it started from', async () => {
      const db = synced();
      saveRow(db, 'items', { id: 'a', room: 'Kitchen' });
      const { api } = fakeApi({ push: [{ ...noPush, rejected: [refusal] }] });
      await createSyncEngine({ db, api, deviceId: 'd' }).sync();
      expect(waiting(db)).toBeUndefined();

      retryRejected(db);
      expect(waiting(db)).toMatchObject({ base: { room: null } });
      db.delete(outbox).run();
      saveRow(db, 'items', { id: 'a', notes: 'Shorter' }); // the user corrects another field
      expect(waiting(db)).toMatchObject({ base: { room: null, notes: 'Old' } });
    });
  });

  it('deletes on the server what was deleted here while its first push was in flight', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
    const pushed: string[] = [];
    const api: SyncApi = {
      async push(body) {
        pushed.push(body.changes[0]!.op);
        if (pushed.length === 1) deleteRow(db, 'items', 'a');
        return {
          applied: [{ table: 'items', id: 'a', server_seq: 80 + pushed.length }],
          conflicts: [],
          rejected: [],
        };
      },
      pull: async (q) => emptyPull(q.since),
    };
    await createSyncEngine({ db, api, deviceId: 'dev' }).sync();
    expect(pushed).toEqual(['upsert', 'delete']);
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });

  it('throws away answers meant for someone who is no longer signed in', async () => {
    const db = memoryDb();
    let user: string | null = 'A';
    const { api } = fakeApi({});
    api.pull = async () => {
      user = 'B';
      return { ...emptyPull(), rows: { items: [serverItem('a', 5)] }, next_since: 5 };
    };
    const engine = createSyncEngine({ db, api, deviceId: 'dev', account: () => user });
    await expect(engine.sync()).rejects.toThrow(AccountChangedError);
    expect(db.select().from(items).all()).toHaveLength(0);
  });

  it('remembers a refused change until it is accepted, and can send it again', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
    const refused = { table: 'items', id: 'a', code: 'invalid_request', message: 'no' };
    const { api, calls } = fakeApi({
      push: [
        { ...noPush, rejected: [refused] },
        { ...noPush, rejected: [refused] },
        { ...noPush, applied: [{ table: 'items', id: 'a', server_seq: 9 }] },
      ],
    });
    let now = new Date('2026-12-01T00:00:00Z');
    const engine = createSyncEngine({ db, api, deviceId: 'dev', now: () => now });
    await engine.sync();
    now = new Date('2026-12-30T00:00:00Z'); // long after other issues are cleared
    await engine.sync();
    expect(rejectedRows(db)).toEqual([{ table: 'items', id: 'a', serverSeq: 0 }]);
    expect(calls.push).toHaveLength(1);

    retryRejected(db);
    await engine.sync();
    expect(db.select().from(sync_issues).all()).toHaveLength(1);
    retryRejected(db);
    await engine.sync();
    expect(rejectedRows(db)).toEqual([]);
    expect(db.select().from(items).get()?.server_seq).toBe(9);
  });

  it('takes the server row when the server wins, and keeps the lost version for 7 days', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'My name' });
    const { api } = fakeApi({
      push: [
        {
          applied: [],
          rejected: [],
          conflicts: [
            {
              table: 'items',
              id: 'a',
              resolution: 'server_won',
              server_row: serverItem('a', 90, { name: 'Their name' }),
            },
          ],
        },
      ],
    });
    const report = await createSyncEngine({ db, api, deviceId: 'dev' }).sync();

    expect(report.conflictsLost).toBe(1);
    expect(db.select().from(items).get()).toMatchObject({ name: 'Their name', server_seq: 90 });
    const issue = db.select().from(sync_issues).get()!;
    expect(issue).toMatchObject({ kind: 'server_won', row_id: 'a' });
    expect(issue.local_row).toMatchObject({ name: 'My name' });
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });

  it('logs a rejection and keeps the row on the phone', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Item 11' });
    const { api } = fakeApi({
      push: [
        {
          applied: [],
          conflicts: [],
          rejected: [
            {
              table: 'items',
              id: 'a',
              code: 'plan_required',
              message: 'The free plan backs up 10 items',
            },
          ],
        },
      ],
    });
    await createSyncEngine({ db, api, deviceId: 'dev' }).sync();

    expect(db.select().from(sync_issues).get()).toMatchObject({
      kind: 'rejected',
      code: 'plan_required',
    });
    expect(db.select().from(items).get()?.name).toBe('Item 11');
    expect(db.select().from(outbox).all()).toHaveLength(0);
  });

  it('retries a change the server reports as still changing', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Fridge' });
    const { api } = fakeApi({
      push: [
        { applied: [], conflicts: [], rejected: [{ table: 'items', id: 'a', code: 'conflict' }] },
      ],
    });
    await createSyncEngine({
      db,
      api: { ...api, push: jestOnce(api.push) },
      deviceId: 'dev',
    }).sync();
    expect(db.select().from(outbox).get()).toMatchObject({ row_id: 'a', attempts: 1 });
  });

  it('pulls pages until done, ignores unknown columns and tables, and moves the cursor', async () => {
    const db = memoryDb();
    const { api, calls } = fakeApi({
      pull: [
        {
          ...emptyPull(),
          rows: { items: [serverItem('a', 10)], some_future_table: [{ id: 'x' }] },
          next_since: 10,
          has_more: true,
        },
        { ...emptyPull(), rows: { items: [serverItem('b', 11)] }, next_since: 11 },
      ],
    });
    const report = await createSyncEngine({ db, api, deviceId: 'dev' }).sync();

    expect(report.pulled).toBe(2);
    expect(calls.pull.map((c) => c.since)).toEqual([0, 10]);
    expect(db.select().from(sync_state).get()?.last_pull_seq).toBe(11);
    expect(
      db
        .select()
        .from(items)
        .all()
        .map((i) => i.id)
        .sort(),
    ).toEqual(['a', 'b']);
  });

  it('does not overwrite a local edit that is still waiting to push', async () => {
    const db = memoryDb();
    saveRow(db, 'items', { id: 'a', vault_id: V1, name: 'Local edit' });
    const { api } = fakeApi({
      push: [
        { applied: [], conflicts: [], rejected: [{ table: 'items', id: 'a', code: 'conflict' }] },
      ],
      pull: [
        {
          ...emptyPull(),
          rows: { items: [serverItem('a', 12, { name: 'Server version' })] },
          next_since: 12,
        },
      ],
    });
    await createSyncEngine({
      db,
      api: { ...api, push: jestOnce(api.push) },
      deviceId: 'dev',
    }).sync();
    expect(db.select().from(items).get()?.name).toBe('Local edit');
  });

  it('drops a vault the user was removed from, and fetches a newly joined vault in full', async () => {
    const db = memoryDb();
    const vault = (id: string, seq: number) => ({
      id,
      kind: 'family',
      name: 'Family',
      owner_id: 'o',
      created_at: 'x',
      updated_at: 'x',
      deleted_at: null,
      server_seq: seq,
      updated_by: null,
    });
    const member = (v: string, seq: number) => ({
      vault_id: v,
      user_id: 'me',
      role: 'member',
      gets_reminders: true,
      managed_by: null,
      joined_at: 'x',
      updated_at: 'x',
      deleted_at: null,
      server_seq: seq,
      updated_by: null,
    });
    const { api, calls } = fakeApi({
      pull: [
        {
          ...emptyPull(),
          rows: {
            vaults: [vault(V1, 1)],
            vault_members: [member(V1, 2)],
            items: [serverItem('a', 3)],
          },
          next_since: 3,
        },
        { ...emptyPull(3), removed_vaults: [V1], joined_vaults: [V2], next_since: 20 },
        {
          ...emptyPull(),
          rows: { vaults: [vault(V2, 5)], items: [serverItem('old-in-v2', 6, { vault_id: V2 })] },
          next_since: 6,
        },
      ],
    });
    const engine = createSyncEngine({ db, api, deviceId: 'dev' });
    await engine.sync();
    expect(db.select().from(items).all()).toHaveLength(1);
    expect(db.select().from(vault_members).all()).toHaveLength(1);

    const report = await engine.sync();
    expect(report.removedVaults).toBe(1);
    expect(calls.pull.at(-1)).toMatchObject({ since: 0, vault_id: V2 });
    expect(
      db
        .select()
        .from(vaults)
        .all()
        .map((v) => v.id),
    ).toEqual([V2]);
    expect(
      db
        .select()
        .from(items)
        .all()
        .map((i) => i.id),
    ).toEqual(['old-in-v2']);
    expect(
      db.select().from(vault_members).where(eq(vault_members.vault_id, V1)).all(),
    ).toHaveLength(0);
    expect(db.select().from(sync_state).get()?.pending_vaults).toEqual([]);
  });

  it('runs one sync at a time', async () => {
    const db = memoryDb();
    const { api, calls } = fakeApi({});
    const engine = createSyncEngine({ db, api, deviceId: 'dev' });
    await Promise.all([engine.sync(), engine.sync(), engine.sync()]);
    expect(calls.pull).toHaveLength(1);
  });
});

/** Lets the first call through, then answers "nothing to do" (to stop the engine's push loop) */
function jestOnce(fn: SyncApi['push']): SyncApi['push'] {
  let used = false;
  return async (body) => {
    if (used) return { applied: [], conflicts: [], rejected: [] };
    used = true;
    return fn(body);
  };
}
