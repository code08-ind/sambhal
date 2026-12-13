// Sign-in with an emailed code against the local stack: the real auth server, the real email
// template (read from the local mail catcher, Mailpit), then a sync with the new session.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { requestCode, verifyCode } from '@/auth/emailCode';
import { createHttpSyncApi } from '@/sync/api';
import { createSyncEngine } from '@/sync/engine';
import { saveRow } from '@/sync/local';
import { localStack } from '@/test/localStack';
import { memoryDb } from '@/test/memoryDb';

const { url, anonKey, serviceKey, mailpitUrl } = localStack();
const newClient = () =>
  createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

/** The 6-digit code from the newest email to this address */
async function codeFromEmail(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const list = await (
      await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json();
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = await (await fetch(`${mailpitUrl}/api/v1/message/${id}`)).json();
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code email for ${email}`);
}

const made: string[] = [];
afterAll(async () => {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  for (const id of made) {
    const vault = await admin.from('vaults').select('id').eq('owner_id', id).single();
    if (vault.data) await admin.from('items').delete().eq('vault_id', vault.data.id);
    await admin.from('entitlements').delete().eq('user_id', id);
    await admin.from('vault_members').delete().eq('user_id', id);
    await admin.from('vaults').delete().eq('owner_id', id);
    await admin.auth.admin.deleteUser(id);
  }
});

describe('email code sign-in (local stack)', () => {
  it('Log in with an unknown email is refused, not turned into a new account', async () => {
    const res = await requestCode(newClient(), `nobody-${randomUUID()}@example.com`, {
      createUser: false,
      language: 'en',
    });
    expect(res).toEqual({ ok: false, error: 'errorNoAccount' });
  });

  it('a new user gets a bilingual code email, signs in, and can sync', async () => {
    const email = `new-${randomUUID()}@example.com`;
    const client = newClient();
    expect(await requestCode(client, email, { createUser: true, language: 'hi' })).toEqual({
      ok: true,
    });

    const msgList = await (
      await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json();
    expect(msgList.messages[0].Subject).toMatch(/^Your Sambhal code: \d{6}$/);

    const code = await codeFromEmail(email);
    expect(await verifyCode(client, email, code === '000000' ? '111111' : '000000')).toEqual({
      ok: false,
      error: 'errorCode',
    });
    expect(await verifyCode(client, email, code)).toEqual({ ok: true });

    const { data } = await client.auth.getSession();
    expect(data.session?.user.email).toBe(email);
    made.push(data.session!.user.id);
    expect(data.session!.user.user_metadata.language).toBe('hi');

    // The new account has its personal vault, and the session works for sync
    const vault = await client.from('vaults').select('id').eq('kind', 'personal').single();
    const db = memoryDb();
    saveRow(db, 'items', { id: randomUUID(), vault_id: vault.data!.id, name: 'Samsung fridge' });
    const engine = createSyncEngine({
      db,
      deviceId: randomUUID(),
      api: createHttpSyncApi({
        functionsUrl: `${url}/functions/v1`,
        apiKey: anonKey,
        appVersion: 'test/0.1.0',
        language: () => 'hi',
        getAccessToken: async () =>
          (await client.auth.getSession()).data.session?.access_token ?? null,
      }),
    });
    const report = await engine.sync();
    expect(report.pushed).toBe(1);
    expect(report.pulled).toBeGreaterThan(0); // profile, vault and membership come down
  });
});
