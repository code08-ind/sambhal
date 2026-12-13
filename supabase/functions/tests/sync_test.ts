// HTTP tests for sync-push and sync-pull against the local stack (`pnpm db:start`, then
// `pnpm functions:serve`). Run with `pnpm functions:test`. Each run makes its own users and removes them.
import { assert, assertEquals, assertExists } from '@std/assert';
import { createClient } from '@supabase/supabase-js';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!anonKey || !serviceKey) throw new Error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY');

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
const fn = (name: string, query = '') => `${url}/functions/v1/${name}${query}`;

interface TestUser {
  id: string;
  token: string;
  vaultId: string;
}

async function makeUser(label: string): Promise<TestUser> {
  const email = `${label}-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const client = createClient(url, anonKey!, { auth: { persistSession: false } });
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  const vault = await admin
    .from('vaults')
    .select('id')
    .eq('owner_id', created.data.user.id)
    .single();
  if (vault.error) throw vault.error;
  return {
    id: created.data.user.id,
    token: session.data.session.access_token,
    vaultId: vault.data.id,
  };
}

async function call(
  name: string,
  user: TestUser | null,
  init: RequestInit & { query?: string } = {},
) {
  const headers = new Headers(init.headers);
  headers.set('apikey', anonKey!);
  headers.set('Authorization', `Bearer ${user ? user.token : anonKey}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(fn(name, init.query), { ...init, headers });
  return { status: res.status, body: await res.json() };
}

const push = (user: TestUser | null, body: unknown) =>
  call('sync-push', user, { method: 'POST', body: JSON.stringify(body) });

Deno.test('sync functions', async (t) => {
  const amit = await makeUser('amit');
  const priya = await makeUser('priya');
  const itemId = crypto.randomUUID();
  const deviceId = crypto.randomUUID();

  try {
    await t.step('push without a signed-in user is refused', async () => {
      const res = await push(null, { device_id: deviceId, schema_version: 1, changes: [] });
      assertEquals(res.status, 401);
    });

    await t.step('push validates the body and says which fields are wrong', async () => {
      const res = await push(amit, {
        device_id: 'not-a-uuid',
        schema_version: 1,
        changes: [{ table: 'vault_members', op: 'upsert', base_seq: 0, row: { id: 'x' } }],
      });
      assertEquals(res.status, 400);
      assertEquals(res.body.error.code, 'invalid_request');
      assertExists(res.body.error.details.fields['device_id']);
      assertExists(res.body.error.details.fields['changes.0.table']);
      assertExists(res.body.error.message_hi);
      assert(res.body.error.request_id.startsWith('req_'));
    });

    await t.step('an app with an old database schema is asked to update', async () => {
      const res = await push(amit, {
        device_id: deviceId,
        schema_version: 0,
        changes: [{ table: 'items', op: 'upsert', base_seq: 0, row: { id: itemId } }],
      });
      assertEquals(res.status, 426);
      assertEquals(res.body.error.code, 'upgrade_required');
      assertExists(res.body.error.details.min_version);
    });

    await t.step('only the right method is accepted', async () => {
      assertEquals((await call('sync-push', amit, { method: 'GET' })).status, 405);
      assertEquals((await call('sync-pull', amit, { method: 'POST', body: '{}' })).status, 405);
    });

    await t.step('a new item is pushed and comes back in a pull', async () => {
      const res = await push(amit, {
        device_id: deviceId,
        schema_version: 1,
        changes: [
          {
            table: 'items',
            op: 'upsert',
            base_seq: 0,
            row: {
              id: itemId,
              vault_id: amit.vaultId,
              name: 'LG washing machine',
              price_paise: 3299000,
              source: 'scan',
              updated_at: '2026-12-05T09:30:00Z',
            },
          },
        ],
      });
      assertEquals(res.status, 200);
      assertEquals(res.body.applied.length, 1);
      assertEquals(res.body.rejected.length, 0);

      const pull = await call('sync-pull', amit, { query: '?since=0&limit=500' });
      assertEquals(pull.status, 200);
      const items = pull.body.rows.items as { id: string; name: string }[];
      assertEquals(items.find((i) => i.id === itemId)?.name, 'LG washing machine');
      assert(pull.body.next_since >= res.body.applied[0].server_seq);
      assertEquals(pull.body.has_more, false);
    });

    await t.step('another user neither sees nor changes the item', async () => {
      const pull = await call('sync-pull', priya, { query: '?since=0' });
      assertEquals(pull.status, 200);
      const items = (pull.body.rows.items ?? []) as { id: string }[];
      assertEquals(
        items.some((i) => i.id === itemId),
        false,
      );

      const res = await push(priya, {
        device_id: deviceId,
        schema_version: 1,
        changes: [
          {
            table: 'items',
            op: 'upsert',
            base_seq: 0,
            row: { id: itemId, vault_id: amit.vaultId, name: 'Mine now' },
          },
        ],
      });
      assertEquals(res.status, 200);
      assertEquals(res.body.rejected[0].code, 'forbidden');

      const vault = await call('sync-pull', priya, { query: `?since=0&vault_id=${amit.vaultId}` });
      assertEquals(vault.status, 403);
    });

    await t.step('pull checks its query', async () => {
      const res = await call('sync-pull', amit, { query: '?since=-1&limit=5000' });
      assertEquals(res.status, 400);
      assertExists(res.body.error.details.fields['since']);
      assertExists(res.body.error.details.fields['limit']);
    });
  } finally {
    // Remove test data: rows first (they reference the vaults), then the users
    await admin.from('items').delete().eq('vault_id', amit.vaultId);
    for (const u of [amit, priya]) {
      await admin.from('entitlements').delete().eq('user_id', u.id);
      await admin.from('vault_members').delete().eq('user_id', u.id);
      await admin.from('vaults').delete().eq('owner_id', u.id);
      await admin.auth.admin.deleteUser(u.id);
    }
  }
});
