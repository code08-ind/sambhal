import { assertEquals } from '@std/assert';
import { type GoogleConfig, handle } from '../google-sign-in/index.ts';

const config: GoogleConfig = {
  clientId: 'id.apps.example',
  clientSecret: 'made-up',
  redirectUri: 'https://sambhal.example/google',
};
const verifier = 'v'.repeat(64);
const post = (body: unknown) =>
  new Request('http://x/google-sign-in', { method: 'POST', body: JSON.stringify(body) });
const answers = (status: number, body: unknown, seen: URLSearchParams[] = []) =>
  ((_url: string, init: RequestInit) => {
    seen.push(init.body as URLSearchParams);
    return Promise.resolve(Response.json(body, { status }));
  }) as unknown as typeof fetch;

Deno.test('google-sign-in: where to start, never the secret', async () => {
  const on = await (await handle(new Request('http://x'), config)).text();
  assertEquals(JSON.parse(on), { client_id: config.clientId, redirect_uri: config.redirectUri });
  assertEquals((await (await handle(new Request('http://x'), null)).json()).client_id, null);
  assertEquals((await handle(post({ code: 'c', verifier }), null)).status, 404);
});

Deno.test('google-sign-in: a code is changed for a token', async () => {
  const seen: URLSearchParams[] = [];
  const res = await handle(
    post({ code: 'c', verifier }),
    config,
    answers(200, { id_token: 'token', access_token: 'not passed on' }, seen),
  );
  assertEquals(await res.json(), { id_token: 'token' });
  assertEquals(seen[0]!.get('code_verifier'), verifier);
  assertEquals(seen[0]!.get('redirect_uri'), config.redirectUri);
});

Deno.test('google-sign-in: what is refused', async () => {
  const status = async (body: unknown, code: number, said: unknown) =>
    (await handle(post(body), config, answers(code, said))).status;
  assertEquals(await status({ code: 'c', verifier: 'short' }, 200, {}), 400);
  assertEquals(await status({ code: 'old', verifier }, 400, { error: 'invalid_grant' }), 403);
  assertEquals(await status({ code: 'c', verifier }, 401, { error: 'invalid_client' }), 500);
  assertEquals(await status({ code: 'c', verifier }, 200, {}), 500);
});
