// What other services send and how long we wait for them, with stand-ins for all of them
import { assert, assertEquals, assertRejects } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sign } from '../_shared/inbound.ts';
import { hasFile, removeFile, type StorageConfig } from '../_shared/storage.ts';
import { fetchMedia, type WhatsAppConfig } from '../_shared/whatsapp.ts';
import { fetchPapers } from '../ai-ask/index.ts';
import { handle as webhook } from '../webhook-inbound/index.ts';

const storage: StorageConfig = {
  endpoint: 'https://r2.example.com',
  bucket: 'b',
  inboundBucket: 'i',
  keyId: 'k',
  secret: 's',
};

Deno.test('nobody waits for ever for a file or for storage', async () => {
  const waits: boolean[] = [];
  const fetcher = ((input: string | URL | Request, init?: RequestInit) => {
    waits.push(init?.signal instanceof AbortSignal);
    return Promise.resolve(
      String(input).includes('graph.facebook')
        ? Response.json({ url: 'https://media.example.com/1' })
        : new Response('x'),
    );
  }) as typeof fetch;
  const doc = {
    id: 'd',
    kind: 'invoice',
    file_key: 'v/1.pdf',
    mime_type: 'application/pdf',
    bytes: 1,
  };
  await hasFile(storage, { ...doc, sha256: 'ab' }, fetcher);
  await removeFile(storage, 'v/1.pdf', fetcher);
  await fetchPapers(storage, [doc], fetcher);
  const media = await fetchMedia(
    { phoneNumberId: '1', token: 't' } as WhatsAppConfig,
    'm',
    fetcher,
  );
  assert(media instanceof Response);
  assertEquals(waits, [true, true, true, true, true]);
});

Deno.test(
  'a connection that closed as it was used gets a second try, a storage that is down only one more',
  async () => {
    let calls = 0;
    const flaky = (() =>
      ++calls === 1
        ? Promise.reject(new TypeError('connection closed'))
        : Promise.resolve(new Response(null, { status: 404 }))) as typeof fetch;
    assertEquals(await removeFile(storage, 'v/1.pdf', flaky), true);
    assertEquals(calls, 2);
    calls = 0;
    const down = (() => {
      calls++;
      return Promise.reject(new TypeError('connection refused'));
    }) as typeof fetch;
    await assertRejects(() => removeFile(storage, 'v/1.pdf', down), TypeError);
    assertEquals(calls, 2);
  },
);

Deno.test('a forwarded email is as long as the Worker says, emoji and all', async () => {
  const config = { domain: 'b.example.com', secret: 'shh', filesUrl: 'https://f.example.com' };
  const saved: { title: string }[] = [];
  const admin = () =>
    ({
      rpc: (_: string, { msg }: { msg: { title: string } }) => {
        saved.push(msg);
        return Promise.resolve({ data: 'saved', error: null });
      },
    }) as unknown as SupabaseClient;
  const post = async (title: string, words: string, name: string) => {
    const body = JSON.stringify({
      to: 'a@b.example.com',
      from: 'a@example.com',
      message_id: '<1@example.com>',
      title,
      body: words,
      received_at: new Date().toISOString(),
      files: [
        {
          file_key: `inbound/${crypto.randomUUID()}/0.pdf`,
          file_name: name,
          mime_type: 'application/pdf',
        },
      ],
    });
    const at = String(Math.floor(Date.now() / 1000));
    const headers = {
      'X-Sambhal-Timestamp': at,
      'X-Sambhal-Signature': await sign('shh', at, body),
    };
    const req = new Request('http://x', { method: 'POST', body, headers });
    const res = await webhook(req, config, admin);
    await res.body?.cancel();
    return res.status;
  };
  assertEquals(await post('🧾'.repeat(120), '🧾'.repeat(4000), '🧾'.repeat(200)), 200);
  assertEquals(saved.length, 1);
  assertEquals(await post('a'.repeat(121), 'x', 'n'), 400);
  assertEquals(await post('t', '🧾'.repeat(4001), 'n'), 400);
  assertEquals(await post('t', 'x', 'n'.repeat(201)), 400);
});
