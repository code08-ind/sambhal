// Too many calls: what each function answers, with a stand-in for the database's count
import { assert, assertEquals } from '@std/assert';
import type { StorageConfig } from '../_shared/storage.ts';
import { handle as extract } from '../ai-extract/index.ts';
import { handle as upload } from '../files-upload-url/index.ts';
import { handle as link } from '../whatsapp-link/index.ts';
import { handler as pull } from '../sync-pull/index.ts';
import { handler as push } from '../sync-push/index.ts';

const token = `x.${btoa(JSON.stringify({ role: 'authenticated', sub: crypto.randomUUID() }))}.y`;
const ask = (method: string) =>
  new Request('http://x/?since=0', { method, headers: { Authorization: `Bearer ${token}` } });

/** Runs with a database whose rate_take answers this; gives back what else was asked of it */
async function withCount<T>(answer: () => Response, work: () => Promise<T>) {
  const real = globalThis.fetch;
  const asked: string[] = [];
  const before = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'].map((k) => [k, Deno.env.get(k)] as const);
  Deno.env.set('SUPABASE_URL', 'http://db.example.com');
  Deno.env.set('SUPABASE_ANON_KEY', 'anon');
  globalThis.fetch = ((input: string | URL | Request) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    asked.push(path.split('/').pop()!);
    return Promise.resolve(path.endsWith('/rate_take') ? answer() : Response.json({ rows: {} }));
  }) as typeof fetch;
  try {
    return { result: await work(), asked };
  } finally {
    globalThis.fetch = real;
    for (const [k, v] of before) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test('too many calls are told to wait, and nothing else is done', async () => {
  const ai = { model: 'm' } as unknown as Parameters<typeof extract>[1];
  const whatsapp = { number: '91' } as unknown as Parameters<typeof link>[1];
  for (const work of [
    () => pull(ask('GET')),
    () => push(ask('POST')),
    () => extract(ask('POST'), ai),
    () => link(ask('POST'), whatsapp),
  ]) {
    const { result, asked } = await withCount(() => Response.json(42), work);
    assertEquals([result.status, result.headers.get('Retry-After')], [429, '42']);
    const { error } = await result.json();
    assertEquals([error.code, error.details], ['rate_limited', { retry_after: 42 }]);
    assert(error.message_hi);
    assertEquals(asked, ['rate_take']);
  }
});

Deno.test('a bill to back up stays in line instead of failing', async () => {
  const { result, asked } = await withCount(
    () => Response.json(5),
    () => upload(ask('POST'), {} as StorageConfig),
  );
  assertEquals([result.status, await result.json()], [200, { outcome: 'wait' }]);
  assertEquals(asked, ['rate_take']);
});

Deno.test('a call goes on when there is room, and when the count itself fails', async () => {
  for (const answer of [
    () => Response.json(0),
    () => Response.json({ code: 'XX000' }, { status: 500 }),
  ]) {
    const { result, asked } = await withCount(answer, () => pull(ask('GET')));
    assertEquals([result.status, asked], [200, ['rate_take', 'sync_pull']]);
    await result.body?.cancel();
  }
});
