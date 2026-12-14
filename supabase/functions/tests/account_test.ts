// HTTP tests for account-delete against the local stack (see sync_test.ts for how to run).
import { assertEquals, assertExists } from '@std/assert';
import { createClient } from '@supabase/supabase-js';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!anonKey || !serviceKey) throw new Error('Set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

async function call(token: string, body: unknown) {
  const res = await fetch(`${url}/functions/v1/account-delete`, {
    method: 'POST',
    headers: {
      apikey: anonKey!,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

Deno.test('account-delete', async (t) => {
  const email = `del-${crypto.randomUUID()}@example.com`;
  const password = crypto.randomUUID();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const userId = created.data.user.id;
  const client = createClient(url, anonKey!, { auth: { persistSession: false } });
  const session = await client.auth.signInWithPassword({ email, password });
  if (session.error) throw session.error;
  const token = session.data.session.access_token;

  try {
    await t.step('needs a signed-in user', async () => {
      assertEquals((await call(anonKey!, { confirm: 'DELETE' })).status, 401);
    });
    await t.step('needs DELETE typed', async () => {
      const res = await call(token, { confirm: 'delete' });
      assertEquals(res.status, 400);
      assertExists(res.body.error.details.fields.confirm);
    });
    await t.step('schedules the deletion and blocks sign-in', async () => {
      const res = await call(token, { confirm: 'DELETE' });
      assertEquals(res.status, 200);
      assertEquals(res.body.scheduled, true);
      const profile = await admin.from('profiles').select('deleted_at').eq('id', userId).single();
      assertExists(profile.data?.deleted_at);
      const again = await client.auth.signInWithPassword({ email, password });
      assertExists(again.error);
    });
  } finally {
    await admin.from('entitlements').delete().eq('user_id', userId);
    await admin.from('vault_members').delete().eq('user_id', userId);
    await admin.from('vaults').delete().eq('owner_id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});
