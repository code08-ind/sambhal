// The email to the team about feedback, with stand-ins for the database and the email sender
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Feedback, feedbackEmail } from '../_shared/feedbackMail.ts';
import { handle } from '../cron-feedback/index.ts';

const one: Feedback = {
  id: 'f1',
  user_id: null,
  kind: 'bug',
  message: 'Scan <b>stops</b>\nafter the photo',
  reply_email: 'amit@example.com',
  app_version: null,
  platform: null,
  os_version: null,
  device_model: 'Realme GT',
  language: 'hi',
  screenshot_key: null,
  created_at: '2026-12-23T10:00:00Z',
};
const config = { key: 'k', from: 'Sambhal <hello@example.com>', siteUrl: 'https://site.example' };

Deno.test('the email says what was written, safely, and Reply writes to the person', () => {
  const e = feedbackEmail([one], 'team@example.com', config.siteUrl);
  assertEquals(e.subject, 'Sambhal feedback: Bug - Scan <b>stops</b> after the photo');
  assertEquals(e.replyTo, 'amit@example.com');
  assertStringIncludes(e.html, 'Scan &lt;b&gt;stops&lt;/b&gt;');
  assertStringIncludes(e.html, 'Realme GT');
  assert(!/undefined|null|<b>/.test(e.html));
  const two = feedbackEmail([one, { ...one, id: 'f2' }], 'team@example.com', config.siteUrl);
  assertEquals(two.subject, 'Sambhal feedback: 2 new messages');
  assertEquals(two.replyTo, undefined);
});

function run(answers: number[], rows = [one], to: string | undefined = 'team@example.com') {
  const marked: string[][] = [];
  const sent: Record<string, unknown>[] = [];
  const db = {
    rpc: (fn: string, args?: { ids: string[] }) => {
      if (fn === 'feedback_mailed') marked.push(args!.ids);
      return Promise.resolve({ data: fn === 'feedback_to_mail' ? rows : null, error: null });
    },
  } as unknown as SupabaseClient;
  const fetcher = ((_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Promise.resolve(new Response('{}', { status: answers.shift() ?? 200 }));
  }) as unknown as typeof fetch;
  const req = (secret: string) =>
    handle(
      new Request('http://x', { method: 'POST', headers: { 'X-Cron-Secret': secret } }),
      's',
      config,
      to,
      () => db,
      fetcher,
    );
  return { req, marked, sent };
}

Deno.test('only the database may call it, and only once there is an address', async () => {
  const a = run([]);
  assertEquals((await a.req('wrong')).status, 401);
  assertEquals(a.sent.length, 0);
  assertEquals((await run([], [one], '').req('s')).status, 404);
});

Deno.test(
  'a sent message is marked, a failed one waits, a bad reply address is left out',
  async () => {
    const ok = run([200]);
    assertEquals(await (await ok.req('s')).json().then((x) => x.sent), 1);
    assertEquals(ok.marked, [['f1']]);
    assertEquals(ok.sent[0]!.reply_to, 'amit@example.com');
    assertEquals(ok.sent[0]!.headers, undefined);

    const down = run([500]);
    await down.req('s');
    assertEquals(down.marked, []);

    const refused = run([422, 200]);
    await refused.req('s');
    assertEquals(refused.sent.length, 2);
    assertEquals(refused.sent[1]!.reply_to, undefined);
    assertEquals(refused.marked, [['f1']]);

    const none = run([], []);
    await none.req('s');
    assertEquals(none.sent.length, 0);
  },
);
