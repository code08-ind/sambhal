// Logs and error reports: one line a call, nothing personal, and a crash still gets an answer
import { assert, assertEquals, assertFalse, assertStringIncludes } from '@std/assert';
import { json } from '../_shared/http.ts';
import { logProblem, watched } from '../_shared/log.ts';
import { readDsn, scrub, sendProblem } from '../_shared/sentry.ts';

const DSN = 'https://abc123@o1.ingest.de.sentry.io/42';

async function logged(work: () => unknown): Promise<string[]> {
  const lines: string[] = [];
  const { log, error } = console;
  console.log = console.error = (line: string) => void lines.push(line);
  try {
    await work();
  } finally {
    Object.assign(console, { log, error });
  }
  return lines;
}

Deno.test('a call leaves one line, without its address', async () => {
  const run = watched('test-fn', () => Promise.resolve(json({}, 'req_1')));
  const lines = await logged(() => run(new Request('http://x/test-fn?token=secret')));
  assertEquals(lines.length, 1);
  const line = JSON.parse(lines[0]!);
  assertEquals([line.fn, line.status, line.request_id], ['test-fn', 200, 'req_1']);
  assertFalse(lines[0]!.includes('secret'));
});

Deno.test('a crash is logged and answered like any other error', async () => {
  const run = watched('test-fn', () => {
    throw new TypeError('no luck for asha@example.com');
  });
  let res!: Response;
  const lines = await logged(async () => (res = await run(new Request('http://x/'))));
  assertEquals(res.status, 500);
  assertEquals((await res.json()).error.code, 'internal');
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  assertStringIncludes(lines[0]!, 'TypeError: no luck for [email]');
  assertEquals(JSON.parse(lines[1]!).status, 500);
});

Deno.test('a problem names its function and request', async () => {
  const lines = await logged(() => logProblem('req_2', 'sync_push failed: 23505'));
  assertEquals(JSON.parse(lines[0]!).request_id, 'req_2');
  assertEquals(JSON.parse(lines[0]!).what, 'sync_push failed: 23505');
});

Deno.test('what could be about a person is taken out', () => {
  assertEquals(
    scrub('GET https://r2.example/files/a.pdf?X-Amz-Signature=1 failed'),
    'GET [address] failed',
  );
  assertEquals(scrub('to +91 98765 43210 and asha@example.com'), 'to [number] and [email]');
  assertEquals(
    scrub('Failed query: insert into x params: Asha,Fridge'),
    'Failed query: insert into x params: …',
  );
  assertEquals(scrub('Unexpected token in "Asha’s bill"'), 'Unexpected token in "…"');
});

Deno.test(
  'reports go to the project the DSN names, and a dead monitor breaks nothing',
  async () => {
    assertEquals(readDsn(DSN)?.url, 'https://o1.ingest.de.sentry.io/api/42/envelope/');
    assertEquals(readDsn('nonsense'), null);
    let sent = '';
    const ok = await sendProblem(DSN, { where: 'fn', what: 'call 9876543210' }, (_url, init) => {
      sent = String(init!.body);
      return Promise.resolve(new Response('{}'));
    });
    assert(ok);
    assertEquals(sent.split('\n').length, 3);
    assertFalse(sent.includes('9876543210'));
    assertFalse(
      await sendProblem(DSN, { where: 'fn', what: 'x' }, () => Promise.reject(new Error())),
    );
    assertFalse(await sendProblem(undefined, { where: 'fn', what: 'x' }));
  },
);
