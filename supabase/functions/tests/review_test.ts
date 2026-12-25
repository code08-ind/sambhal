// The log-in of Google Play's reviewers (review-sign-in), with the real auth server. The count of tries is
// tested in supabase/tests/review_account.test.sql; here it always has room, unless a test says so.
import { assert, assertEquals } from '@std/assert';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { handle, REVIEW_EMAIL } from '../review-sign-in/index.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const make = (key: string) =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = make(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const counting = (answer: { data?: boolean; error?: { code: string } | null }) => () =>
  ({
    auth: admin.auth,
    rpc: (name: string, args?: object) =>
      name === 'review_take' ? Promise.resolve({ error: null, ...answer }) : admin.rpc(name, args),
  }) as unknown as SupabaseClient;
const CODE = '480213';
const post = (body: unknown) =>
  new Request('http://x/review-sign-in', { method: 'POST', body: JSON.stringify(body) });
const status = async (body: unknown, code: string | null, db = counting({ data: true })) =>
  (await handle(post(body), code, db)).status;

Deno.test('the app and the server mean the same address', async () => {
  const shared = await Deno.readTextFile(
    new URL('../../../packages/shared/src/review.ts', import.meta.url),
  );
  assert(shared.includes(`REVIEW_EMAIL = '${REVIEW_EMAIL}'`));
});

Deno.test('review-sign-in: what is refused', async () => {
  assertEquals((await handle(new Request('http://x'), CODE, counting({ data: true }))).status, 405);
  assertEquals(await status({ code: CODE }, null), 404); // not set up
  assertEquals(await status({ code: '12345' }, CODE), 400);
  assertEquals(await status({}, CODE), 400);
  assertEquals(await status({ code: '480214' }, CODE), 403);
  assertEquals(await status({ code: CODE }, CODE, counting({ data: false })), 429);
  assertEquals(await status({ code: CODE }, CODE, counting({ error: { code: 'X' } })), 500);
});

Deno.test('review-sign-in: in, again, and after the account was deleted', async () => {
  const made: string[] = [];
  const enter = async () => {
    const res = await handle(post({ code: CODE }), CODE, counting({ data: true }));
    assertEquals(res.status, 200);
    const { token_hash } = await res.json();
    const phone = make(Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data, error } = await phone.auth.verifyOtp({ token_hash, type: 'email' });
    assertEquals(error, null);
    // Good once
    const again = await make(Deno.env.get('SUPABASE_ANON_KEY')!).auth.verifyOtp({
      token_hash,
      type: 'email',
    });
    assertEquals(again.data.session, null);
    const id = data.user!.id;
    if (!made.includes(id)) made.push(id);
    assertEquals(data.user!.email, REVIEW_EMAIL);
    return { phone, id };
  };
  try {
    const first = await enter();
    const { data } = await first.phone.from('entitlements').select('plan, source').single();
    assertEquals(data, { plan: 'family', source: 'review' });
    const second = await enter();
    assertEquals(second.id, first.id);

    const gone = await second.phone.functions.invoke('account-delete', {
      body: { confirm: 'DELETE' },
    });
    assertEquals(gone.error, null);
    const third = await enter();
    assert(third.id !== first.id);
    // The deleted one is still there to be erased, and still closed
    const old = await admin.auth.admin.getUserById(first.id);
    assert(old.data.user!.email !== REVIEW_EMAIL);
    assert(old.data.user!.banned_until);
  } finally {
    for (const id of made) {
      await admin.from('entitlements').delete().eq('user_id', id);
      await admin.from('vault_members').delete().eq('user_id', id);
      await admin.from('vaults').delete().eq('owner_id', id);
      await admin.auth.admin.deleteUser(id);
    }
  }
});
