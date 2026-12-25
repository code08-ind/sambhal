// The email to the team about feedback, with stand-ins for the database and the email sender
import { assert, assertEquals, assertStringIncludes } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Copy, copyEmail, ticketNumber } from '../_shared/feedbackCopy.ts';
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

Deno.test('the email says what was written, safely, and has no Reply-To', () => {
  const e = feedbackEmail([one], 'team@example.com', config.siteUrl);
  assertEquals(e.subject, 'Sambhal feedback: Bug - Scan <b>stops</b> after the photo');
  assertStringIncludes(e.html, 'amit@example.com');
  assertStringIncludes(e.html, 'Scan &lt;b&gt;stops&lt;/b&gt;');
  assertStringIncludes(e.html, 'Realme GT');
  assert(!/undefined|null|<b>/.test(e.html));
  const two = feedbackEmail([one, { ...one, id: 'f2' }], 'team@example.com', config.siteUrl);
  assertEquals(two.subject, 'Sambhal feedback: 2 new messages');
});

function run(
  answers: number[],
  rows = [one],
  to: string | undefined = 'team@example.com',
  copies: Copy[] = [],
) {
  const marked: string[][] = [];
  const copied: string[] = [];
  const sent: Record<string, unknown>[] = [];
  const db = {
    rpc: (fn: string, args?: { ids?: string[]; id?: string }) => {
      if (fn === 'feedback_mailed') marked.push(args!.ids!);
      if (fn === 'feedback_copied') copied.push(args!.id!);
      const data = fn === 'feedback_to_mail' ? rows : fn === 'feedback_to_copy' ? copies : null;
      return Promise.resolve({ data, error: null });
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
  return { req, marked, copied, sent };
}

Deno.test('only the database may call it, and only once there is an address', async () => {
  const a = run([]);
  assertEquals((await a.req('wrong')).status, 401);
  assertEquals(a.sent.length, 0);
  assertEquals((await run([], [one], '').req('s')).status, 404);
});

Deno.test(
  'a sent message is marked, a failed one waits, and no answer says the address',
  async () => {
    const ok = run([200]);
    const said = await (await ok.req('s')).text();
    assertEquals(JSON.parse(said).sent, 1);
    assert(!said.includes('team@'));
    assertEquals(ok.marked, [['f1']]);
    assertEquals(ok.sent[0]!.reply_to, undefined);
    assertEquals(ok.sent[0]!.headers, undefined);

    const down = run([500]);
    await down.req('s');
    assertEquals(down.marked, []);

    const none = run([], []);
    await none.req('s');
    assertEquals(none.sent.length, 0);
  },
);

const copy: Copy = {
  id: '0193f0aa-1111-7222-8333-44441a2b3c4d',
  message: 'Scan <b>stops</b>',
  reply_email: 'amit@example.com',
  language: 'en',
  created_at: '2026-12-23T10:00:00Z',
  own: true,
};

Deno.test(
  'the writer gets a ticket number, and their words only at their own address',
  async () => {
    const shared = await Deno.readTextFile(
      new URL('../../../packages/shared/src/ticket.ts', import.meta.url),
    );
    assertStringIncludes(shared, "`SB-${id.replace(/-/g, '').slice(-8).toUpperCase()}`");
    assertEquals(ticketNumber(copy.id), 'SB-1A2B3C4D');
    const own = copyEmail(copy, config.siteUrl);
    assertEquals(own.to, 'amit@example.com');
    assertStringIncludes(own.subject, 'SB-1A2B3C4D');
    assertStringIncludes(own.text, 'Scan <b>stops</b>');
    assertStringIncludes(own.html, 'Scan &lt;b&gt;stops&lt;/b&gt;');
    assertStringIncludes(own.html, 'https://site.example/contact');
    for (const language of ['en', 'hi']) {
      const other = copyEmail({ ...copy, own: false, language }, config.siteUrl);
      assert(!/stops/.test(other.subject + other.text + other.html));
      assertStringIncludes(other.text, 'SB-1A2B3C4D');
    }
    assertStringIncludes(
      copyEmail({ ...copy, language: 'hi' }, config.siteUrl).html,
      'https://site.example/hi/contact',
    );
  },
);

Deno.test('a copy that went, or never will, is marked; an outage leaves the rest', async () => {
  const two = [copy, { ...copy, id: 'c2' }];
  const ok = run([200, 422], [], 'team@example.com', two);
  assertEquals((await (await ok.req('s')).json()).copies, 1);
  assertEquals(ok.copied, [copy.id, 'c2']);
  const down = run([500], [], 'team@example.com', two);
  await down.req('s');
  assertEquals(down.sent.length, 1);
  assertEquals(down.copied, []);
});
