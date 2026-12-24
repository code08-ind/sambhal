// Pictures with feedback, against the local database. Nothing is sent to a storage: the app does that.
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import type { StorageConfig } from '../_shared/storage.ts';
import { handle } from '../feedback-screenshot/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const config: StorageConfig = {
  endpoint: 'https://acc.r2.example.com',
  bucket: 'docs',
  inboundBucket: 'inbound-bucket',
  keyId: 'id',
  secret: 'secret',
};
const SHA = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

async function person() {
  const email = `shot-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
  });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  return { id: made.data.user.id, client, token: session.data.session!.access_token };
}

Deno.test('a picture with feedback', async (t) => {
  const [me, other] = [await person(), await person()];
  const id = crypto.randomUUID();
  const picture = { feedback_id: id, mime_type: 'image/jpeg', bytes: 3, sha256: SHA };
  const ask = async (
    body: unknown,
    token: string | null = me.token,
    on: StorageConfig | null = config,
  ) => {
    const res = await handle(
      new Request('http://x/', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: JSON.stringify(body),
      }),
      on,
    );
    return { status: res.status, body: await res.json() };
  };
  try {
    const made = await me.client
      .from('feedback')
      .insert({ id, user_id: me.id, kind: 'bug', message: 'Look' });
    assertEquals(made.error, null);

    await t.step('needs its writer, a storage and a picture of a sensible size', async () => {
      assertEquals((await ask(picture, null)).status, 404);
      assertEquals((await ask(picture, me.token, null)).status, 404);
      assertEquals((await ask({ ...picture, bytes: 6 * 1024 * 1024 })).status, 400);
      assertEquals((await ask({ ...picture, mime_type: 'text/html' })).status, 400);
    });
    await t.step('only for the writer of the message', async () => {
      assertEquals((await ask(picture, other.token)).status, 404);
    });
    await t.step('gives an address for this picture, and the same one again', async () => {
      const first = await ask(picture);
      assertEquals(first.status, 200);
      const path = `/docs/feedback/${me.id}/${id}-${SHA.slice(0, 16)}.jpg`;
      assertEquals(new URL(first.body.upload_url).pathname, path);
      assertEquals(new URL((await ask(picture)).body.upload_url).pathname, path);
      const row = await admin.from('feedback').select('screenshot_key').eq('id', id).single();
      assert(path.endsWith(row.data!.screenshot_key));
    });
    await t.step('but never a second one', async () => {
      assertEquals((await ask({ ...picture, sha256: 'a'.repeat(64) })).status, 403);
    });
    await t.step('and five a day', async () => {
      const ids = Array.from({ length: 5 }, () => crypto.randomUUID());
      for (const more of ids) {
        const row = { id: more, user_id: me.id, kind: 'bug', message: 'Another' };
        assertEquals((await me.client.from('feedback').insert(row)).error, null);
      }
      const got = [];
      for (const more of ids) got.push((await ask({ ...picture, feedback_id: more })).status);
      assertEquals(got, [200, 200, 200, 200, 429]);
    });
    await t.step('and only the team can ask to look at it, not even its writer', async () => {
      const look = async (q: string, token?: string) => {
        const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await handle(new Request(`http://x/${q}`, { headers }), config);
        await res.body?.cancel();
        return res.status;
      };
      assertEquals(await look(`?id=${id}`), 401);
      assertEquals(await look('?id=1', me.token), 400);
      assertEquals(await look(`?id=${id}`, me.token), 403);
      assertEquals(await look(`?id=${id}`, other.token), 403);
    });
  } finally {
    for (const p of [me, other]) {
      await admin.from('entitlements').delete().eq('user_id', p.id);
      await admin.from('vault_members').delete().eq('user_id', p.id);
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});

Deno.test('a picture from the website, without an account', async () => {
  const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
  });
  const words = `Website ${crypto.randomUUID()}`;
  const ask = async (feedback_id: string, sha256 = SHA) => {
    const body = { feedback_id, mime_type: 'image/png', bytes: 3, sha256 };
    const res = await handle(
      new Request('http://x/', { method: 'POST', body: JSON.stringify(body) }),
      config,
    );
    return { status: res.status, body: await res.json() };
  };
  try {
    const { data: id, error } = await anon.rpc('send_feedback', { kind: 'bug', message: words });
    assertEquals(error, null);
    const first = await ask(id);
    assertEquals(first.status, 200);
    const path = `/docs/feedback/web/${id}-${SHA.slice(0, 16)}.png`;
    assertEquals(new URL(first.body.upload_url).pathname, path);
    assertEquals((await ask(id)).status, 200);
    assertEquals((await ask(id, 'a'.repeat(64))).status, 403);
    assertEquals((await ask(crypto.randomUUID())).status, 404);
  } finally {
    await admin.from('feedback').delete().eq('message', words);
  }
});
