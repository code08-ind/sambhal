// The attacks and losses found in the security review of extra-private things (22 December 2026), each
// shown closed: what a dishonest server says, two phones changing one thing, and a locked phone.
import { eq } from 'drizzle-orm';
import { randomBytes as nodeRandom } from 'node:crypto';
import {
  claims,
  coverages,
  documents,
  items,
  local_files,
  outbox,
  renewals,
  service_events,
  vaults,
} from '@/db/schema';
import { listFiles, toUpload } from '@/features/backup/model';
import { getRenewal, markRenewed, updateRenewal } from '@/features/renewals/model';
import { createSyncEngine } from '@/sync/engine';
import { LockedRowError, saveRow } from '@/sync/local';
import { memoryDb } from '@/test/memoryDb';
import { syncServer } from '@/test/syncServer';
import { newAccountKey, openRow, sealRow } from '../crypto';
import {
  askedAbout,
  believeOff,
  dbCodec,
  keepPrivate,
  leavesPrivate,
  markPrivate,
  openLockedWith,
  opensLocked,
  queueReadable,
  queueUnsealed,
  turnOffPrivate,
} from '../store';

jest.mock('@/features/capture/native', () => ({
  keptFile: () => null,
  fileExists: (p: string) => p === 'here',
  deleteKept: () => undefined,
}));

const random = (n: number) => new Uint8Array(nodeRandom(n));
const key = newAccountKey(random);
const VAULT = 'v1';
const CAR = 'car';
const stamp = { created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' };

type Server = ReturnType<typeof syncServer>;

function phone(server: Server, withKey = true) {
  const db = memoryDb();
  let mine: Uint8Array | null = withKey ? key : null;
  db.insert(vaults)
    .values({ id: VAULT, kind: 'personal', name: 'Me', owner_id: 'u1', ...stamp })
    .run();
  const codec = dbCodec(db, () => mine, random);
  const engine = createSyncEngine({ db, api: server.api, deviceId: 'd', codec });
  const one = <T extends typeof items | typeof coverages | typeof renewals | typeof documents>(
    t: T,
    id: string,
  ) => db.select().from(t).where(eq(t.id, id)).get() as T['$inferSelect'];
  return {
    db,
    codec,
    sync: () => engine.sync(),
    setKey: (k: Uint8Array | null) => (mine = k),
    car: () => one(items, CAR),
    cover: () => one(coverages, 'cover'),
    policy: () => one(renewals, 'policy'),
    bill: (id = 'bill') => one(documents, id),
    uploads: () => toUpload(listFiles(db)).map((f) => f.doc.id),
  };
}
type Phone = ReturnType<typeof phone>;

/** A private car with a coverage, a renewal, and a bill of each, all on the server */
async function privateCar(server: Server): Promise<Phone> {
  const a = phone(server);
  const row = { vault_id: VAULT };
  saveRow(a.db, 'items', { id: CAR, ...row, name: 'Nexon', notes: 'Spare key in the safe' });
  saveRow(a.db, 'coverages', {
    ...row,
    id: 'cover',
    item_id: CAR,
    kind: 'insurance',
    policy_no: 'SECRET-1',
    starts_on: '2026-01-01',
    ends_on: '2027-01-01',
  });
  saveRow(a.db, 'renewals', {
    ...row,
    id: 'policy',
    item_id: CAR,
    kind: 'vehicle_insurance',
    title: 'SECRET-2',
    due_on: '2026-12-05',
    repeat_unit: 'year',
    repeat_every: 1,
    history: [
      { done_on: '2025-12-01', due_on: '2025-12-05', amount_paise: 500000 },
      { done_on: '2024-12-01', due_on: '2024-12-05', amount_paise: 450000 },
    ],
  });
  for (const [id, owner] of [
    ['bill', { item_id: CAR }],
    ['paper', { renewal_id: 'policy' }],
  ] as const) {
    saveRow(a.db, 'documents', {
      ...row,
      id,
      ...owner,
      file_key: 'k',
      mime_type: 'application/pdf',
      bytes: 3,
      sha256: `sha-${id}`,
      source: 'scan',
    });
    here(a, id);
  }
  await a.sync();
  const cipher = (id: string) => [id, { sha256: `cipher-${id}`, bytes: 19 }] as const;
  markPrivate(a.db, CAR, new Map([cipher('bill'), cipher('paper')]));
  await a.sync();
  for (const id of ['bill', 'paper']) server.put('documents', { id, upload_state: 'uploaded' });
  await a.sync();
  server.sent.length = 0;
  return a;
}
const here = (p: Phone, id: string) =>
  p.db
    .insert(local_files)
    .values({ document_id: id, local_path: 'here', upload_state: 'pending', updated_at: '' })
    .run();

/** The server says it is readable now, as after "Turn off extra private" on another phone */
function flip(server: Server, table: string, id: string, more: Record<string, unknown> = {}) {
  const words = table === 'items' ? { name: 'Extra private' } : {};
  server.put(table, { id, sealed: null, ...words, ...more });
}
const flipAll = (server: Server) => {
  flip(server, 'items', CAR);
  flip(server, 'coverages', 'cover');
  flip(server, 'renewals', 'policy', { title: 'Extra private' });
  for (const id of ['bill', 'paper']) flip(server, 'documents', id, { upload_state: 'pending' });
};
const readableWords = (server: Server) => JSON.stringify(server.sent).match(/SECRET|Nexon|safe/g);

describe('a server that says a thing is no longer private', () => {
  it('gets neither its words nor its bills: the thing waits for the person', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    flipAll(server);
    await a.sync();
    expect(a.car()).toMatchObject({ name: 'Nexon', sealed: expect.stringMatching(/^v1\./) });
    expect(a.uploads()).toEqual([]);
    expect(askedAbout(a.db)).toEqual([{ id: CAR, name: 'Nexon', locked: 0 }]);
    // An edit made meanwhile waits too
    saveRow(a.db, 'coverages', { id: 'cover', ends_on: '2028-01-01' });
    saveRow(a.db, 'items', { id: CAR, notes: 'Spare key at the office' });
    expect(queueUnsealed(a.db) + queueReadable(a.db, () => true)).toBe(0);
    await a.sync();
    expect(server.sent).toEqual([]);
    expect(a.db.select().from(outbox).all()).toHaveLength(2);
  });

  it('"No": it is private again, with the words of this phone', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    flipAll(server);
    server.put('items', { id: CAR, notes: 'Changed by somebody' });
    await a.sync();
    saveRow(a.db, 'coverages', { id: 'cover', ends_on: '2028-01-01' });
    keepPrivate(a.db, CAR);
    expect(askedAbout(a.db)).toEqual([]);
    await a.sync();
    expect(a.db.select().from(outbox).all()).toEqual([]);
    expect(readableWords(server)).toBeNull();
    for (const [t, id] of [
      ['items', CAR],
      ['coverages', 'cover'],
      ['renewals', 'policy'],
      ['documents', 'bill'],
      ['documents', 'paper'],
    ] as const)
      expect(server.get(t, id)!.sealed).toMatch(/^v1\./);
    expect(server.get('coverages', 'cover')!.ends_on).toBe('2028-01-01');
    expect(a.car()).toMatchObject({ name: 'Nexon', notes: 'Spare key in the safe', off_seq: null });
    // A phone with the key reads them all
    const b = phone(server);
    await b.sync();
    expect(b.car()).toMatchObject({ name: 'Nexon', notes: 'Spare key in the safe', locked: 0 });
    expect(b.policy()).toMatchObject({ title: 'SECRET-2', locked: 0 });
    // The bills go up again, encrypted
    expect(a.uploads().sort()).toEqual(['bill', 'paper']);
    expect(a.bill().sealed).toMatch(/^v1\./);
  });

  it('"Yes": what the other phone turned off is taken, here too', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const b = phone(server);
    await b.sync();
    turnOffPrivate(b.db, CAR);
    saveRow(b.db, 'items', { id: CAR, room: 'Garage' });
    await b.sync();
    expect(server.get('items', CAR)).toMatchObject({ name: 'Nexon', sealed: null });
    expect(askedAbout(b.db)).toEqual([]); // turned off here: nothing to ask

    await a.sync();
    saveRow(a.db, 'items', { id: CAR, notes: 'Sold the spare' });
    await a.sync();
    expect(a.car().room).toBeNull();
    believeOff(a.db, CAR);
    await a.sync();
    await a.sync();
    expect(a.car()).toMatchObject({ room: 'Garage', notes: 'Sold the spare', sealed: null });
    expect(server.get('items', CAR)).toMatchObject({ notes: 'Sold the spare', room: 'Garage' });
    expect(a.cover()).toMatchObject({ policy_no: 'SECRET-1', sealed: null });
    expect(a.db.select().from(outbox).all()).toEqual([]);
    expect(a.uploads().sort()).toEqual(['bill', 'paper']); // the person said so
  });

  it('nor by saying it of one bill or coverage, with or without the key here', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const c = phone(server, false);
    await c.sync();
    here(c, 'bill');
    flip(server, 'documents', 'bill', { upload_state: 'pending' });
    flip(server, 'coverages', 'cover');
    for (const p of [a, c]) {
      await p.sync();
      expect(p.uploads()).toEqual([]);
    }
    saveRow(a.db, 'coverages', { id: 'cover', ends_on: '2028-01-01' });
    await a.sync();
    await a.sync();
    expect(readableWords(server)).toBeNull();
    expect(server.get('coverages', 'cover')!.sealed).toMatch(/^v1\./); // sealed again
  });

  it('nor by moving a renewal away from it, with its paper', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    flip(server, 'renewals', 'policy', { item_id: null, title: 'Extra private' });
    flip(server, 'documents', 'paper', { upload_state: 'pending' });
    await a.sync();
    expect(a.policy().item_id).toBeNull(); // another phone may do this
    expect(a.uploads()).toEqual([]); // but the paper isn't sent as it is
    queueReadable(a.db, () => true);
    await a.sync();
    expect(readableWords(server)).toBeNull();
  });

  it('nor by taking it away first and sending it again', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const pull = server.api.pull;
    server.api.pull = async (q) => ({
      ...(await pull(q)),
      rows: {},
      removed_vaults: [VAULT],
      removed_rows: [
        { table: 'items', id: CAR },
        { table: 'renewals', id: 'policy' },
      ],
    });
    await a.sync();
    server.api.pull = pull;
    flipAll(server);
    await a.sync();
    expect(a.car().name).toBe('Nexon');
    expect(a.uploads()).toEqual([]);
  });

  it('a bill of it that never went up, on a phone without the key, waits', async () => {
    const server = syncServer();
    await privateCar(server);
    const c = phone(server, false);
    await c.sync();
    // Saved here, readable, before this phone heard that the thing is private
    server.put('documents', { ...c.bill(), id: 'late', sealed: null, upload_state: 'pending' });
    await c.sync();
    c.db.update(documents).set({ sealed: null, locked: 0 }).where(eq(documents.id, 'late')).run();
    here(c, 'late');
    expect(c.uploads()).toEqual([]);
  });
});

describe('sealed copies', () => {
  it('moved to another thing, or older than one seen here, are not taken', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const before = server.get('coverages', 'cover')!;
    saveRow(a.db, 'coverages', { id: 'cover', policy_no: 'NEW-9' });
    await a.sync();
    expect(a.cover().policy_no).toBe('NEW-9');

    server.put('coverages', { id: 'cover', sealed: before.sealed }); // rolled back
    await a.sync();
    expect(a.cover()).toMatchObject({ policy_no: 'NEW-9', locked: 0 });

    const other = { ...before, id: 'cover', item_id: 'another' }; // on a phone that never saw it
    expect(a.codec.open('coverages', other)).toMatchObject({ locked: 1 });
    expect(a.codec.open('coverages', before)).toMatchObject({ locked: 0, policy_no: 'SECRET-1' });
  });

  it('made before copies had a count still open, until one with a count was seen', () => {
    const { codec } = phone(syncServer());
    const old = sealRow(key, 'items', CAR, { name: 'Old Nexon' }, random);
    expect(codec.open('items', { id: CAR, sealed: old })).toMatchObject({ name: 'Old Nexon' });
    expect(codec.open('items', { id: CAR, sealed: old, seal_n: 5 })).toMatchObject({ locked: 1 });
  });

  it('are counted on from the newest seen, even with the clock behind', () => {
    const db = memoryDb();
    const codec = dbCodec(
      db,
      () => key,
      random,
      () => 10,
    );
    const row = { id: CAR, name: 'Nexon', sealed: 'pending', kept_private: 1, seal_n: 500 };
    const out = codec.seal('items', row, null);
    if (out === 'wait') throw new Error('waits');
    expect(openRow(key, 'items', CAR, String(out.row.sealed))!.$).toEqual({ n: 501 });
    expect(out.row).not.toHaveProperty('seal_n');
    expect(out.row).not.toHaveProperty('kept_private');
  });
});

describe('two phones', () => {
  it("making a thing private keeps the other phone's newer edit", async () => {
    const server = syncServer();
    const a = phone(server);
    const b = phone(server);
    saveRow(a.db, 'items', { id: CAR, vault_id: VAULT, name: 'Nexon', notes: 'Old' });
    await a.sync();
    await b.sync();
    saveRow(b.db, 'items', { id: CAR, notes: 'New from B' });
    await b.sync();
    markPrivate(a.db, CAR, new Map());
    saveRow(a.db, 'items', { id: CAR, brand: 'Tata' });
    const report = await a.sync();
    expect(report).toMatchObject({ rejected: 0, conflictsLost: 0 });
    expect(a.car()).toMatchObject({ notes: 'New from B', brand: 'Tata' });
    await b.sync();
    expect(b.car()).toMatchObject({ notes: 'New from B', brand: 'Tata', locked: 0 });
    expect(b.car().sealed).toMatch(/^v1\./);
  });

  it('two private edits of one thing are both kept', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const b = phone(server);
    await b.sync();
    saveRow(a.db, 'items', { id: CAR, notes: 'From A' });
    saveRow(b.db, 'items', { id: CAR, brand: 'Tata' });
    await a.sync();
    await b.sync();
    await a.sync();
    for (const p of [a, b]) expect(p.car()).toMatchObject({ notes: 'From A', brand: 'Tata' });
    expect(readableWords(server)).toBeNull();
  });

  it('turning it off over a newer private edit keeps that edit', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const b = phone(server);
    await b.sync();
    saveRow(a.db, 'items', { id: CAR, notes: 'From A' });
    await a.sync();
    turnOffPrivate(b.db, CAR);
    await b.sync();
    expect(server.get('items', CAR)).toMatchObject({
      notes: 'From A',
      name: 'Nexon',
      sealed: null,
    });
    expect(b.car()).toMatchObject({ notes: 'From A', sealed: null, kept_private: 2 });
  });

  it('a renewal taken off it here is readable again, with its paper', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    expect(leavesPrivate(a.db, 'policy', null)).toBe(true);
    const { kind, title, due_on } = a.policy();
    updateRenewal(a.db, 'policy', {
      kind,
      title,
      due_on,
      item_id: null,
      repeat: null,
      reminder_offsets: null,
    });
    await a.sync();
    expect(server.get('renewals', 'policy')).toMatchObject({ title: 'SECRET-2', sealed: null });
    expect(server.get('documents', 'paper')).toMatchObject({ sha256: 'sha-paper', sealed: null });
    expect(a.uploads()).toEqual(['paper']);
    expect(server.get('documents', 'bill')!.sealed).toMatch(/^v1\./); // the thing's own stays
    expect(leavesPrivate(a.db, 'policy', CAR)).toBe(false);
  });

  it('a record sealed on a phone that had not heard goes back readable once turned off', async () => {
    const server = syncServer();
    const a = await privateCar(server);
    const b = phone(server);
    await b.sync();
    turnOffPrivate(a.db, CAR);
    await a.sync();
    saveRow(b.db, 'service_events', {
      id: 'late',
      vault_id: VAULT,
      item_id: CAR,
      happened_on: '2026-12-20',
      summary: 'Oil changed',
    });
    await b.sync(); // sealed: B hasn't heard
    expect(server.get('service_events', 'late')!.summary).toBe('Extra private');
    await a.sync();
    expect(queueReadable(a.db, () => true)).toBe(1);
    await a.sync();
    expect(server.get('service_events', 'late')).toMatchObject({
      summary: 'Oil changed',
      sealed: null,
    });
    expect(a.db.select().from(service_events).get()).toMatchObject({ sealed: null });
    expect(queueReadable(a.db, () => true)).toBe(0);
  });
});

describe('a phone without the key', () => {
  it('can not change what it can not read', async () => {
    const server = syncServer();
    await privateCar(server);
    const c = phone(server, false);
    await c.sync();
    expect(c.policy()).toMatchObject({ locked: 1, history: [] });
    expect(() =>
      markRenewed(c.db, getRenewal(c.db, 'policy', '2026-12-05')!, '2026-12-05', null),
    ).toThrow(LockedRowError);
    expect(() => saveRow(c.db, 'items', { id: CAR, status: 'sold' })).toThrow(LockedRowError);
    expect(c.db.select().from(outbox).all()).toEqual([]);
  });

  it('past renewals survive a change an older app allowed there', async () => {
    const server = syncServer();
    await privateCar(server);
    const c = phone(server, false);
    await c.sync();
    const done = { done_on: '2026-12-05', due_on: '2026-12-05', amount_paise: null };
    c.db
      .update(renewals)
      .set({ history: [done] })
      .run();
    c.db
      .insert(outbox)
      .values({
        table_name: 'renewals',
        row_id: 'policy',
        op: 'upsert',
        base_seq: c.policy().server_seq,
        base: { history: [] },
        created_at: '',
      })
      .run();
    c.setKey(key);
    openLockedWith(c.db, c.codec);
    expect((c.policy().history as { done_on: string }[]).map((h) => h.done_on)).toEqual([
      '2026-12-05',
      '2025-12-01',
      '2024-12-01',
    ]);
  });

  it('a made-up key with a made-up row to match does not pass', async () => {
    const server = syncServer();
    await privateCar(server);
    const c = phone(server, false);
    await c.sync();
    const fake = newAccountKey(random);
    c.db
      .insert(items)
      .values({
        id: '0-forged',
        vault_id: VAULT,
        name: 'Extra private',
        sealed: sealRow(fake, 'items', '0-forged', { name: 'n' }, random),
        locked: 1,
        ...stamp,
      })
      .run();
    expect(opensLocked(c.db, fake)).toBe(false);
    expect(opensLocked(c.db, key)).toBe(false); // the forged one spoils it: the code still works
    c.db.delete(items).where(eq(items.id, '0-forged')).run();
    expect(opensLocked(c.db, key)).toBe(true);
    c.db.delete(claims).run();
  });
});
