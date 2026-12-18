// HTTP tests for account-delete against the local stack (see sync_test.ts for how to run).
import { assertEquals, assertExists } from '@std/assert';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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

Deno.test('account-delete passes the family vault on', async () => {
  const people: { id: string; client: SupabaseClient; token: string }[] = [];
  for (const who of ['owner', 'member']) {
    const email = `fam-${who}-${crypto.randomUUID()}@example.com`;
    const password = crypto.randomUUID();
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (made.error) throw made.error;
    const client = createClient(url, anonKey!, { auth: { persistSession: false } });
    const session = await client.auth.signInWithPassword({ email, password });
    if (session.error) throw session.error;
    people.push({ id: made.data.user.id, client, token: session.data.session.access_token });
  }
  const [owner, member] = people;
  try {
    const vault = await owner!.client.rpc('vault_create', { name: 'Test family' });
    const invite = await owner!.client.rpc('vault_invite', { v: vault.data });
    const joined = await member!.client.rpc('vault_join', { code: invite.data.code });
    assertEquals(joined.data, vault.data);
    const again = await member!.client.rpc('vault_create', { name: 'Second' });
    assertEquals(again.error?.message, 'already_in_family');
    const asAnon = await createClient(url, anonKey!).rpc('vault_create', { name: 'x' });
    assertExists(asAnon.error);

    assertEquals((await call(owner!.token, { confirm: 'DELETE' })).status, 200);
    const now = await admin.from('vaults').select('owner_id').eq('id', vault.data).single();
    assertEquals(now.data?.owner_id, member!.id);
  } finally {
    for (const p of people) {
      await admin.from('vault_members').delete().eq('user_id', p.id);
      await admin.from('entitlements').delete().eq('user_id', p.id);
    }
    for (const p of people) {
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});
