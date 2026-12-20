// File backup with a stand-in for the storage, against the local database.
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';
import { AwsClient } from 'aws4fetch';
import { downloadUrl, hasFile, type StorageConfig, uploadUrl } from '../_shared/storage.ts';
import { handle as cron } from '../cron-files/index.ts';
import { handle as complete } from '../files-complete/index.ts';
import { handle as download } from '../files-download-url/index.ts';
import { handle as upload } from '../files-upload-url/index.ts';
import { signIn } from './signIn.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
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
const SHA = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'; // of "abc"
const SUM = 'ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=';

/** Storage as far as it matters here: what is kept under which key */
function store() {
  const files = new Map<string, { bytes: number; sum: string }>();
  let down = false;
  const fetcher = ((input: Request) => {
    if (down) return Promise.resolve(new Response('', { status: 503 }));
    assert(input.headers.get('Authorization')?.startsWith('AWS4-HMAC-SHA256 '), 'signed');
    const key = new URL(input.url).pathname;
    if (input.method === 'DELETE') {
      files.delete(key);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    const f = files.get(key);
    return Promise.resolve(
      f
        ? new Response(null, {
            headers: { 'Content-Length': String(f.bytes), 'x-amz-checksum-sha256': f.sum },
          })
        : new Response(null, { status: 404 }),
    );
  }) as typeof fetch;
  return { files, fetcher, breakDown: (b: boolean) => (down = b) };
}

Deno.test('signatures are the ones Amazon publishes', async () => {
  // "Authenticating Requests: Using Query Parameters", the worked example
  const client = new AwsClient({
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    service: 's3',
    region: 'us-east-1',
  });
  const signed = await client.sign(
    'https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Expires=86400',
    { aws: { signQuery: true, datetime: '20130524T000000Z' } },
  );
  assertEquals(
    new URL(signed.url).searchParams.get('X-Amz-Signature'),
    'aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404',
  );
});

Deno.test(
  'an upload address is for one file: its type, size and fingerprint are signed',
  async () => {
    const file = { file_key: 'v/a/d/b.pdf', mime_type: 'application/pdf', bytes: 3, sha256: SHA };
    const { url: address, headers } = await uploadUrl(config, file);
    const u = new URL(address);
    assertEquals(u.origin + u.pathname, 'https://acc.r2.example.com/docs/v/a/d/b.pdf');
    assertEquals(
      u.searchParams.get('X-Amz-SignedHeaders'),
      'content-length;content-type;host;x-amz-checksum-sha256',
    );
    assertEquals(u.searchParams.get('X-Amz-Expires'), '600');
    assertEquals(headers, { 'Content-Type': 'application/pdf', 'x-amz-checksum-sha256': SUM });
    assert(!address.includes(config.secret + '&'));
    const get = new URL(await downloadUrl(config, file.file_key, file.mime_type, 'invoice.pdf'));
    assertEquals(
      get.searchParams.get('response-content-disposition'),
      'inline; filename="invoice.pdf"',
    );
  },
);

Deno.test('a file counts as there only when it is whole', async () => {
  const s = store();
  const file = { file_key: 'v/a/d/b.pdf', bytes: 3, sha256: SHA };
  assertEquals(await hasFile(config, file, s.fetcher), false);
  s.files.set('/docs/v/a/d/b.pdf', { bytes: 2, sum: SUM });
  assertEquals(await hasFile(config, file, s.fetcher), false);
  s.files.set('/docs/v/a/d/b.pdf', { bytes: 3, sum: 'other' });
  assertEquals(await hasFile(config, file, s.fetcher), false);
  s.files.set('/docs/v/a/d/b.pdf', { bytes: 3, sum: SUM });
  assertEquals(await hasFile(config, file, s.fetcher), true);
});

async function person() {
  const email = `files-${crypto.randomUUID()}@example.com`;
  const made = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (made.error) throw made.error;
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  const session = await signIn(admin, client, email);
  if (session.error) throw session.error;
  const vault = await client.from('vaults').select('id').single();
  return {
    id: made.data.user.id,
    client,
    token: session.data.session!.access_token,
    vault: vault.data!.id as string,
  };
}

Deno.test('file backup', async (t) => {
  const me = await person();
  const other = await person();
  const s = store();
  const [item, doc] = [crypto.randomUUID(), crypto.randomUUID()];
  const pushed = await me.client.rpc('sync_push', {
    changes: [
      {
        table: 'items',
        op: 'upsert',
        base_seq: 0,
        row: { id: item, vault_id: me.vault, name: 'TV' },
      },
      {
        table: 'documents',
        op: 'upsert',
        base_seq: 0,
        row: {
          id: doc,
          vault_id: me.vault,
          item_id: item,
          file_key: 'x',
          mime_type: 'application/pdf',
          bytes: 3,
          sha256: SHA,
          source: 'upload',
        },
      },
    ],
  });
  assertEquals(pushed.data.applied.length, 2);
  const key = `v/${me.vault}/d/${doc}.pdf`;
  const ask = async (
    fn: (req: Request) => Promise<Response>,
    body?: unknown,
    token = me.token,
    method = 'POST',
  ) => {
    const res = await fn(
      new Request('http://x/', {
        method,
        headers: { Authorization: `Bearer ${token}` },
        body: method === 'POST' ? JSON.stringify(body) : undefined,
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  const up = (body: unknown, token?: string, method?: string) =>
    ask((r) => upload(r, config), body, token, method);
  const done = (token?: string) =>
    ask((r) => complete(r, config, () => admin, s.fetcher), { document_id: doc }, token);
  const down = (token?: string) => ask((r) => download(r, config), { document_ids: [doc] }, token);

  try {
    await t.step('is off without storage', async () => {
      const off = await ask((r) => upload(r, null), undefined, me.token, 'GET');
      assertEquals(off.body, { available: false });
      assertEquals((await ask((r) => upload(r, null), { document_id: doc })).status, 404);
      assertEquals((await ask((r) => complete(r, null), { document_id: doc })).status, 404);
      assertEquals((await ask((r) => download(r, null), { document_ids: [doc] })).status, 404);
    });
    await t.step('checks who asks and what for', async () => {
      assertEquals((await up({ document_id: doc }, anonKey)).status, 401);
      assertEquals((await up({ document_id: 'x' })).status, 400);
      assertEquals((await up({ document_id: doc }, other.token)).status, 404);
      assertEquals((await done(other.token)).status, 404);
      assertEquals((await up({ document_id: crypto.randomUUID() })).status, 404);
    });
    await t.step('gives an address for the file the row describes', async () => {
      const r = await up({ document_id: doc });
      assertEquals([r.body.outcome, r.body.file_key], ['ok', key]);
      assertEquals(r.body.headers['x-amz-checksum-sha256'], SUM);
      assertEquals((await down()).body.files, []); // nothing to open yet
    });
    await t.step('believes storage, not the phone', async () => {
      assertEquals((await done()).body, { uploaded: false });
      s.breakDown(true);
      assertEquals((await done()).status, 500);
      s.breakDown(false);
      s.files.set(`/docs/${key}`, { bytes: 3, sum: SUM });
      assertEquals((await done()).body, { uploaded: true });
      assertEquals((await done()).body, { uploaded: true });
      const pulled = await me.client.rpc('sync_pull', { since: 0, lim: 500 });
      if (!pulled.error) assertEquals(pulled.data.rows.documents[0].upload_state, 'uploaded');
      assertEquals((await up({ document_id: doc })).body.outcome, 'uploaded');
    });
    await t.step('counts the space', async () => {
      const r = await up(undefined, me.token, 'GET');
      assertEquals(r.body, { available: true, used: 3, limit: 1073741824 });
    });
    await t.step('lets only those who see the bill open it', async () => {
      const mine = (await down()).body.files;
      assertEquals([mine.length, mine[0].document_id, mine[0].sha256], [1, doc, SHA]);
      assert(new URL(mine[0].url).pathname.endsWith(key));
      assertEquals((await down(other.token)).body.files, []);
      assertEquals((await down(anonKey)).status, 401);
    });
    await t.step('deletes what nobody needs, and keeps trying', async () => {
      const call = (secret = 's') =>
        ask(
          (r) =>
            cron(
              new Request(r, { headers: { 'X-Cron-Secret': secret } }),
              's',
              config,
              () => admin,
              s.fetcher,
            ),
          {},
        );
      const old = `v/${me.vault}/d/${crypto.randomUUID()}.pdf`;
      const forwarded = `inbound/${crypto.randomUUID()}/0.pdf`;
      s.files.set(`/docs/${old}`, { bytes: 1, sum: '' });
      s.files.set(`/inbound-bucket/${forwarded}`, { bytes: 1, sum: '' });
      await admin
        .from('files_to_delete')
        .insert([old, forwarded, key].map((file_key) => ({ file_key })));
      assertEquals((await call('wrong')).status, 401);
      s.breakDown(true);
      assertEquals((await call()).body.removed, 0);
      s.breakDown(false);
      await call();
      assertEquals([...s.files.keys()], [`/docs/${key}`]); // the living bill's file stays
      const left = await admin
        .from('files_to_delete')
        .select('file_key')
        .in('file_key', [old, forwarded, key]);
      assertEquals(left.data, []);
    });
  } finally {
    await admin.from('documents').delete().eq('vault_id', me.vault);
    await admin.from('items').delete().eq('vault_id', me.vault);
    for (const p of [me, other]) {
      await admin.from('entitlements').delete().eq('user_id', p.id);
      await admin.from('vault_members').delete().eq('user_id', p.id);
      await admin.from('vaults').delete().eq('owner_id', p.id);
      await admin.auth.admin.deleteUser(p.id);
    }
  }
});
