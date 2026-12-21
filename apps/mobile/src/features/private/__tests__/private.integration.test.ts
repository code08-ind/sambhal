// Extra-private things through the real sync-push and sync-pull, on two phones of one person: the server
// keeps only placeholders and the sealed copy; the phone without the key gets the thing locked, and
// opens it with the recovery code (the server's locked copy of the key); turned off, all comes back.
import { eq } from 'drizzle-orm';
import { randomBytes as nodeRandom, randomUUID } from 'node:crypto';
import { coverages, documents, items } from '@/db/schema';
import { createHttpSyncApi } from '@/sync/api';
import { createSyncEngine } from '@/sync/engine';
import { saveRow } from '@/sync/local';
import { localStack } from '@/test/localStack';
import { memoryDb } from '@/test/memoryDb';
import { keyId, lockKey, newAccountKey, newRecoveryCode, unlockKey } from '../crypto';
import { createRowCodec } from '../rows';
import { markPrivate, openLockedWith, rowIsPrivate, turnOffPrivate } from '../store';

const { url, anonKey, serviceKey } = localStack();
const random = (n: number) => new Uint8Array(nodeRandom(n));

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
const asServer = (path: string) => rest(path, { method: 'GET', key: serviceKey });
const rpc = (name: string, body: unknown) =>
  rest(`/rest/v1/rpc/${name}`, { method: 'POST', key: anonKey, token, body: JSON.stringify(body) });

let userId = '';
let token = '';
let vaultId = '';

beforeAll(async () => {
  const email = `private-${randomUUID()}@example.com`;
  const user = await rest('/auth/v1/admin/users', {
    method: 'POST',
    key: serviceKey,
    body: JSON.stringify({ email, email_confirm: true }),
  });
  userId = user.id;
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
  await del(`/rest/v1/documents?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/coverages?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/items?vault_id=eq.${vaultId}`);
  await del(`/rest/v1/entitlements?user_id=eq.${userId}`);
  await del(`/rest/v1/vault_members?user_id=eq.${userId}`);
  await del(`/rest/v1/vaults?owner_id=eq.${userId}`);
  await del(`/auth/v1/admin/users/${userId}`);
});

function phone() {
  const db = memoryDb();
  let key: Uint8Array | null = null;
  const codec = createRowCodec({
    key: () => key,
    random,
    isPrivate: (table, row) => rowIsPrivate(db, table, row),
  });
  const api = createHttpSyncApi({
    functionsUrl: `${url}/functions/v1`,
    apiKey: anonKey,
    getAccessToken: async () => token,
    appVersion: 'test/0.1.0',
    language: () => 'en',
  });
  const engine = createSyncEngine({ db, api, deviceId: randomUUID(), codec });
  return { db, engine, codec, setKey: (k: Uint8Array | null) => (key = k) };
}

describe('extra-private things on two phones', () => {
  const a = phone();
  const b = phone();
  const passport = randomUUID();
  const cover = randomUUID();
  const bill = randomUUID();
  const key = newAccountKey(random);
  const code = newRecoveryCode(random);
  const plainSha = 'a'.repeat(64);
  const cipherSha = 'c'.repeat(64);

  it('phone A sets up the key: the server keeps it locked with the recovery code', async () => {
    a.setKey(key);
    const saved = await rpc('private_key_save', {
      locked: lockKey(key, code, userId, random),
      key_id: keyId(key),
    });
    expect(saved).toEqual({ outcome: 'saved' });
  });

  it('a thing made private reaches the server as placeholders and a sealed copy', async () => {
    saveRow(a.db, 'items', {
      id: passport,
      vault_id: vaultId,
      name: 'Passport - Amit',
      serial_no: 'Z1234567',
      notes: 'Renew six months early',
    });
    saveRow(a.db, 'coverages', {
      id: cover,
      vault_id: vaultId,
      item_id: passport,
      kind: 'warranty',
      provider: 'Passport Seva',
      policy_no: 'Z1234567',
      starts_on: '2021-03-15',
      ends_on: '2031-03-14',
    });
    saveRow(a.db, 'documents', {
      id: bill,
      vault_id: vaultId,
      item_id: passport,
      kind: 'other',
      file_key: 'x',
      mime_type: 'application/pdf',
      bytes: 1000,
      sha256: plainSha,
      source: 'scan',
      extracted: { store: 'PSK' },
    });
    await a.engine.sync();
    expect((await asServer(`/rest/v1/items?id=eq.${passport}&select=name`))[0].name).toBe(
      'Passport - Amit',
    );

    // Its bill must be worked out (encrypted file) before it is sent
    markPrivate(a.db, passport, new Map([[bill, { sha256: cipherSha, bytes: 1016 }]]));
    const report = await a.engine.sync();
    expect(report.rejected).toBe(0);
    const [item] = await asServer(`/rest/v1/items?id=eq.${passport}&select=*`);
    expect(item).toMatchObject({ name: 'Extra private', serial_no: null, notes: null });
    expect(item.sealed).toMatch(/^v1\./);
    expect(JSON.stringify(item)).not.toMatch(/Passport|Z1234567|Renew/);
    const [cov] = await asServer(`/rest/v1/coverages?id=eq.${cover}&select=*`);
    expect(cov).toMatchObject({ provider: null, policy_no: null, ends_on: '2031-03-14' });
    expect(cov.sealed).toMatch(/^v1\./);
    const [doc] = await asServer(`/rest/v1/documents?id=eq.${bill}&select=*`);
    expect(doc).toMatchObject({
      sha256: cipherSha,
      bytes: 1016,
      e2e_encrypted: true,
      extracted: null,
      upload_state: 'pending',
    });

    // Phone A still reads it all
    const mine = a.db.select().from(items).where(eq(items.id, passport)).get()!;
    expect(mine).toMatchObject({ name: 'Passport - Amit', serial_no: 'Z1234567', locked: 0 });
    expect(mine.sealed).toBe(item.sealed);
    const myBill = a.db.select().from(documents).where(eq(documents.id, bill)).get()!;
    expect(myBill).toMatchObject({ sha256: plainSha, bytes: 1000, cipher_sha256: cipherSha });
  });

  it('an edit on A stays sealed', async () => {
    saveRow(a.db, 'items', { id: passport, notes: 'Renew in 2030' });
    await a.engine.sync();
    const [item] = await asServer(`/rest/v1/items?id=eq.${passport}&select=notes,name`);
    expect(item).toEqual({ notes: null, name: 'Extra private' });
  });

  it('phone B without the key gets it locked, and opens it with the recovery code', async () => {
    await b.engine.sync();
    expect(b.db.select().from(items).where(eq(items.id, passport)).get()).toMatchObject({
      name: 'Extra private',
      locked: 1,
    });

    const copy = await rpc('private_key_get', {});
    expect(unlockKey(copy.locked, newRecoveryCode(random), userId)).toBeNull();
    const got = unlockKey(copy.locked, code.toLowerCase(), userId)!;
    expect(keyId(got)).toBe(copy.key_id);
    b.setKey(got);
    expect(openLockedWith(b.db, b.codec)).toBe(3);
    expect(b.db.select().from(items).where(eq(items.id, passport)).get()).toMatchObject({
      name: 'Passport - Amit',
      notes: 'Renew in 2030',
      locked: 0,
    });
    expect(b.db.select().from(coverages).where(eq(coverages.id, cover)).get()).toMatchObject({
      provider: 'Passport Seva',
    });
    expect(b.db.select().from(documents).where(eq(documents.id, bill)).get()).toMatchObject({
      sha256: plainSha,
      bytes: 1000,
      cipher_sha256: cipherSha,
      extracted: { store: 'PSK' },
    });
  });

  it('turned off on B, the words go back to the server, and the bill must be sent again as it is', async () => {
    turnOffPrivate(b.db, passport);
    const report = await b.engine.sync();
    expect(report.rejected).toBe(0);
    const [item] = await asServer(`/rest/v1/items?id=eq.${passport}&select=*`);
    expect(item).toMatchObject({ name: 'Passport - Amit', serial_no: 'Z1234567', sealed: null });
    const [cov] = await asServer(`/rest/v1/coverages?id=eq.${cover}&select=provider,sealed`);
    expect(cov).toEqual({ provider: 'Passport Seva', sealed: null });
    const [doc] = await asServer(`/rest/v1/documents?id=eq.${bill}&select=*`);
    expect(doc).toMatchObject({ sha256: plainSha, bytes: 1000, e2e_encrypted: false });

    await a.engine.sync();
    expect(a.db.select().from(items).where(eq(items.id, passport)).get()).toMatchObject({
      name: 'Passport - Amit',
      sealed: null,
    });
    expect(a.db.select().from(documents).where(eq(documents.id, bill)).get()).toMatchObject({
      sha256: plainSha,
      cipher_sha256: null,
    });
  });
});
