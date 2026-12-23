// Log-in codes on WhatsApp, with a stand-in for Meta, against the local database
import { assertEquals } from '@std/assert';
import { encodeBase64 } from '@std/encoding/base64';
import { createClient } from '@supabase/supabase-js';
import { handle } from '../auth-send-code/index.ts';
import { hookSignatureValid } from '../_shared/hook.ts';

const url = Deno.env.get('SUPABASE_URL') ?? 'http://127.0.0.1:56321';
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!serviceKey) throw new Error('Set SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const raw = crypto.getRandomValues(new Uint8Array(32));
const hookSecret = `v1,whsec_${encodeBase64(raw)}`;
const config = { token: 'tok', phoneNumberId: '42', template: 'login_code' };
// A new number each run, as the counts stay for a day
const phone = () =>
  `919${String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1e9).padStart(9, '0')}`;

async function call(payload: unknown, time = Math.floor(Date.now() / 1000)) {
  const body = JSON.stringify(payload);
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`m1.${time}.${body}`));
  return new Request('http://x/auth-send-code', {
    method: 'POST',
    body,
    headers: {
      'webhook-id': 'm1',
      'webhook-timestamp': String(time),
      'webhook-signature': `v1,AAAA v1,${encodeBase64(sig)}`,
    },
  });
}

function meta(status = 200) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const fetcher = (u: string, init?: RequestInit) => {
    sent.push({ url: u, body: JSON.parse(String(init?.body)) });
    return Promise.resolve(
      Response.json(status === 200 ? {} : { error: { code: 131030 } }, { status }),
    );
  };
  return { sent, deps: { config, hookSecret, admin: () => admin, fetcher } };
}

Deno.test('signatures', async () => {
  const good = await call({ a: 1 });
  const body = await good.text();
  assertEquals(await hookSignatureValid(body, good.headers, hookSecret), true);
  assertEquals(await hookSignatureValid(`${body} `, good.headers, hookSecret), false);
  assertEquals(await hookSignatureValid(body, good.headers, `v1,whsec_${btoa('other')}`), false);
  assertEquals(await hookSignatureValid(body, new Headers(), hookSecret), false);
  const old = await call({ a: 1 }, Math.floor(Date.now() / 1000) - 600);
  assertEquals(await hookSignatureValid(await old.text(), old.headers, hookSecret), false);
});

Deno.test('a code goes to the number it is for, once a minute', async () => {
  const { sent, deps } = meta();
  const [to, old] = [phone(), phone()];
  const payload = {
    user: { phone: old, user_metadata: { language: 'hi' } },
    sms: { otp: '012345', phone: to },
  };
  const res = await handle(await call(payload), deps);
  assertEquals([res.status, await res.json()], [200, {}]);
  assertEquals(sent.length, 1);
  assertEquals(sent[0]!.url.endsWith('/42/messages'), true);
  const { to: number, template } = sent[0]!.body as {
    to: string;
    template: { name: string; language: { code: string }; components: { parameters: unknown[] }[] };
  };
  assertEquals([number, template.name, template.language.code], [to, 'login_code', 'hi']);
  const code = [{ type: 'text', text: '012345' }];
  assertEquals(
    template.components.map((c) => c.parameters),
    [code, code],
  );

  const again = await (await handle(await call(payload), deps)).json();
  assertEquals([again.error.http_code, sent.length], [429, 1]);
  await admin.from('code_sends').delete().eq('phone', to);
});

Deno.test('nothing is sent abroad, unsigned or without settings', async () => {
  const { sent, deps } = meta();
  const abroad = { sms: { otp: '123456', phone: '14155550100' } };
  assertEquals((await (await handle(await call(abroad), deps)).json()).error.http_code, 422);
  const mine = { sms: { otp: '123456', phone: phone() } };
  const unsigned = new Request('http://x', { method: 'POST', body: JSON.stringify(mine) });
  assertEquals((await handle(unsigned, deps)).status, 401);
  assertEquals((await handle(await call(mine), { ...deps, config: null })).status, 404);
  assertEquals((await handle(await call(mine), { ...deps, hookSecret: '' })).status, 404);
  // No fallback to the account's number, which may not be the one the code is for
  assertEquals(
    (
      await (
        await handle(await call({ user: { phone: phone() }, sms: { otp: '123456' } }), deps)
      ).json()
    ).error.http_code,
    422,
  );
  assertEquals(sent.length, 0);
});

Deno.test('says so when WhatsApp refuses', async () => {
  const { deps } = meta(400);
  const to = phone();
  const res = await handle(await call({ sms: { otp: '123456', phone: to } }), deps);
  assertEquals([res.status, (await res.json()).error.http_code], [200, 422]);
  await admin.from('code_sends').delete().eq('phone', to);
});
