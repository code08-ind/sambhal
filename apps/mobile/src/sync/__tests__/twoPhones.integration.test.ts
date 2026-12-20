// Phase 1 exit check, automated: one user on two phones. A change on one shows up on the other
// through the real sync-push and sync-pull functions (docs/Progress.md, Phase 1 "Exit").
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { coverages, items, outbox, renewals, sync_issues } from '@/db/schema';
import { createHttpSyncApi } from '@/sync/api';
import { createSyncEngine } from '@/sync/engine';
import { deleteRow, saveRow } from '@/sync/local';
import { unbackedItems } from '@/sync/requeue';
import { localStack } from '@/test/localStack';
import { memoryDb } from '@/test/memoryDb';

const { url, anonKey, serviceKey } = localStack();

async function rest(pathName: string, init: RequestInit & { key: string; token?: string }) {
  const res = await fetch(`${url}${pathName}`, {
    ...init,
    headers: {
      apikey: init.key,
      Authorization: `Bearer ${init.token ?? init.key}`,
      'Content-Type': 'application/json',
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${pathName}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

let userId = '';
let token = '';
let vaultId = '';

beforeAll(async () => {
  const email = `phones-${randomUUID()}@example.com`;
  const user = await rest('/auth/v1/admin/users', {
    method: 'POST',
    key: serviceKey,
    body: JSON.stringify({ email, email_confirm: true }),
  });
  userId = user.id;
  // As the emailed code does: there are no passwords (20261219200000_security.sql)
  const link = await rest('/auth/v1/admin/generate_link', {
    method: 'POST',
    key: serviceKey,
    body: JSON.stringify({ type: 'magiclink', email }),
  });
  const session = await rest('/auth/v1/verify', {
    method: 'POST',
    key: anonKey,
    body: JSON.stringify({ type: 'magiclink', token_hash: link.hashed_token }),
  });
  token = session.access_token;
  const vaults = await rest(`/rest/v1/vaults?select=id&kind=eq.personal`, {
    method: 'GET',
    key: anonKey,
    token,
  });
  vaultId = vaults[0].id;
});

afterAll(async () => {
  if (!userId) return;
  const del = (p: string) => rest(p, { method: 'DELETE', key: serviceKey });
  await del(`/rest/v1/renewals?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/coverages?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/items?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/entitlements?user_id=eq.${userId}`);
  await del(`/rest/v1/vault_members?user_id=eq.${userId}`);
  await del(`/rest/v1/vaults?owner_id=eq.${userId}`);
  await del(`/auth/v1/admin/users/${userId}`);
});

function phone(name: string) {
  const db = memoryDb();
  const api = createHttpSyncApi({
    functionsUrl: `${url}/functions/v1`,
    apiKey: anonKey,
    getAccessToken: async () => token,
    appVersion: 'test/0.1.0',
    language: () => 'en',
  });
  return { name, db, engine: createSyncEngine({ db, api, deviceId: randomUUID() }) };
}

const itemOn = (p: ReturnType<typeof phone>, id: string) =>
  p.db.select().from(items).where(eq(items.id, id)).get();

describe('two phones, one user', () => {
  const a = phone('A');
  const b = phone('B');
  const id = randomUUID();

  it('an item added on phone A appears on phone B', async () => {
    saveRow(a.db, 'items', {
      id,
      vault_id: vaultId,
      name: 'LG washing machine',
      price_paise: 3299000,
      purchase_date: '2026-11-28',
    });
    const pushed = await a.engine.sync();
    expect(pushed.pushed).toBe(1);

    await b.engine.sync();
    expect(itemOn(b, id)).toMatchObject({
      name: 'LG washing machine',
      price_paise: 3299000,
      purchase_date: '2026-11-28',
    });
  });

  it('an edit on B comes back to A', async () => {
    saveRow(b.db, 'items', { id, room: 'Utility area' });
    await b.engine.sync();
    await a.engine.sync();
    expect(itemOn(a, id)?.room).toBe('Utility area');
  });

  it('when both edit offline, the later edit wins on both phones', async () => {
    saveRow(a.db, 'items', { id, notes: 'Edited on A first' }, () => new Date(Date.now() - 60_000));
    saveRow(b.db, 'items', { id, notes: 'Edited on B later' });
    await a.engine.sync(); // A pushes first
    await b.engine.sync(); // B's edit is later, so it wins over A's
    await a.engine.sync();
    expect(itemOn(a, id)?.notes).toBe('Edited on B later');
    expect(itemOn(b, id)?.notes).toBe('Edited on B later');
  });

  it('when both edit different fields offline, both changes stay on both phones', async () => {
    const ago = (minutes: number) => () => new Date(Date.now() - minutes * 60_000);
    saveRow(a.db, 'items', { id, brand: 'LG' });
    saveRow(b.db, 'items', { id, model: 'FHM1207' }, ago(3)); // earlier, but sent last
    await a.engine.sync();
    const report = await b.engine.sync();
    expect(report.conflictsLost).toBe(0);
    await a.engine.sync();
    for (const p of [a, b]) expect(itemOn(p, id)).toMatchObject({ brand: 'LG', model: 'FHM1207' });
  });

  it('an older edit loses to a newer server version and is kept as an issue', async () => {
    saveRow(a.db, 'items', { id, room: 'Kitchen' });
    await a.engine.sync();
    saveRow(b.db, 'items', { id, room: 'Balcony' }, () => new Date(Date.now() - 3_600_000)); // edited an hour ago, offline
    const report = await b.engine.sync();
    expect(report.conflictsLost).toBe(1);
    expect(itemOn(b, id)?.room).toBe('Kitchen');
    expect(
      b.db
        .select()
        .from(sync_issues)
        .all()
        .some((i) => i.kind === 'server_won'),
    ).toBe(true);
  });

  it('a delete on A removes the item on B', async () => {
    deleteRow(a.db, 'items', id);
    await a.engine.sync();
    await b.engine.sync();
    expect(itemOn(b, id)?.deleted_at).toBeTruthy();
  });

  it('a renewal marked as renewed on A, with its history and reminders, reaches B', async () => {
    const rid = randomUUID();
    saveRow(a.db, 'renewals', {
      id: rid,
      vault_id: vaultId,
      kind: 'vehicle_insurance',
      title: 'Car insurance',
      due_on: '2027-12-16',
      repeat_unit: 'year',
      repeat_every: 1,
      amount_paise: 1_520_000,
      last_done_on: '2026-12-10',
      reminder_offsets: [15, 3, 0],
      history: [{ done_on: '2026-12-10', due_on: '2026-12-16', amount_paise: 1_520_000 }],
    });
    const pushed = await a.engine.sync();
    expect(pushed.pushed).toBe(1);
    await b.engine.sync();
    expect(b.db.select().from(renewals).where(eq(renewals.id, rid)).get()).toMatchObject({
      due_on: '2027-12-16',
      reminder_offsets: [15, 3, 0],
      history: [{ done_on: '2026-12-10', due_on: '2026-12-16', amount_paise: 1_520_000 }],
    });
  });

  it('item 101 waits on the phone, and backs up with its warranty once an older item goes', async () => {
    const ids = Array.from({ length: 101 }, () => randomUUID());
    ids.forEach((itemId, n) =>
      saveRow(a.db, 'items', { id: itemId, vault_id: vaultId, name: `Thing ${n + 1}` }),
    );
    const last = ids[100]!;
    const cover = randomUUID();
    saveRow(a.db, 'coverages', {
      id: cover,
      vault_id: vaultId,
      item_id: last,
      kind: 'warranty',
      starts_on: '2026-12-01',
      ends_on: '2027-11-30',
    });
    await a.engine.sync();
    expect([...unbackedItems(a.db)]).toEqual([last]);
    await a.engine.sync(); // still no room: nothing is sent again
    expect(a.db.select().from(outbox).all()).toHaveLength(0);

    deleteRow(a.db, 'items', ids[0]!);
    await a.engine.sync();
    expect(unbackedItems(a.db).size).toBe(0);
    await b.engine.sync();
    expect(itemOn(b, last)?.name).toBe('Thing 101');
    expect(b.db.select().from(coverages).where(eq(coverages.id, cover)).get()?.item_id).toBe(last);
  });
});
