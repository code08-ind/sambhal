// Phone sign-in against the local stack: the real auth server, with the made-up numbers in
// supabase/config.jsonc (auth.sms.test_otp) that get a fixed code and send no SMS. Then adding an
// email to that account, with the code from the local mail catcher, and the profile following it.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import {
  addSignIn,
  hasEmail,
  removePhone,
  requestPhoneCode,
  verifyAdded,
  verifyPhoneCode,
} from '@/auth/phoneCode';
import { localStack } from '@/test/localStack';

const { url, anonKey, serviceKey, mailpitUrl } = localStack();
const newClient = () =>
  createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

// Two of the test numbers, with their fixed codes
const A = { phone: '98765 00001', server: '919876500001', code: '111111' };
const B = { phone: '+91 98765 00002', server: '919876500002', code: '222222' };

async function removeAccountWith(phone: string) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((x) => x.phone === phone)) {
    const vault = await admin.from('vaults').select('id').eq('owner_id', u.id).maybeSingle();
    if (vault.data) await admin.from('items').delete().eq('vault_id', vault.data.id);
    await admin.from('entitlements').delete().eq('user_id', u.id);
    await admin.from('vault_members').delete().eq('user_id', u.id);
    await admin.from('vaults').delete().eq('owner_id', u.id);
    await admin.auth.admin.deleteUser(u.id);
  }
}

async function codeFromEmail(email: string, not: string[] = []): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const list = await (
      await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    ).json();
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = await (await fetch(`${mailpitUrl}/api/v1/message/${id}`)).json();
      const code = /\b(\d{6})\b/.exec(msg.Text)?.[1];
      if (code && !not.includes(code)) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code email for ${email}`);
}

beforeAll(async () => {
  await removeAccountWith(A.server);
  await removeAccountWith(B.server);
});
afterAll(async () => {
  await removeAccountWith(A.server);
  await removeAccountWith(B.server);
});

describe('phone sign-in (local stack)', () => {
  it('Log in with an unknown number is refused, not turned into a new account', async () => {
    const res = await requestPhoneCode(newClient(), A.phone, { createUser: false, language: 'en' });
    expect(res).toEqual({ ok: false, error: 'errorNoAccountPhone' });
  });

  it('makes an account with a phone number, with its own profile and vault', async () => {
    const client = newClient();
    expect(await requestPhoneCode(client, A.phone, { createUser: true, language: 'hi' })).toEqual({
      ok: true,
    });
    expect(await verifyPhoneCode(client, A.phone, '000000')).toEqual({
      ok: false,
      error: 'errorCode',
    });
    expect(await verifyPhoneCode(client, A.phone, A.code)).toEqual({ ok: true });
    const { data } = await client.auth.getUser();
    expect(data.user).toMatchObject({ phone: A.server, email: '' });
    const profile = await client.from('profiles').select('email').single();
    expect(profile.data).toEqual({ email: null });
    const vaults = await client.from('vaults').select('kind');
    expect(vaults.data).toEqual([{ kind: 'personal' }]);
  });

  it('adds an email to it, and then either one signs in to the same account', async () => {
    const client = newClient();
    await requestPhoneCode(client, A.phone, { createUser: false, language: 'en' });
    expect(await verifyPhoneCode(client, A.phone, A.code)).toEqual({ ok: true });
    const email = `phone-${randomUUID()}@example.com`;
    expect(await addSignIn(client, 'email', email)).toEqual({ ok: true });
    expect(await verifyAdded(client, 'email', email, await codeFromEmail(email))).toEqual({
      ok: true,
    });
    const { data } = await client.auth.getUser();
    expect(data.user).toMatchObject({ phone: A.server, email });
    const profile = await client.from('profiles').select('email').single();
    expect(profile.data?.email).toBe(email);
  });

  it('a number already used by another account cannot be added', async () => {
    const client = newClient();
    await requestPhoneCode(client, B.phone, { createUser: true, language: 'en' });
    expect(await verifyPhoneCode(client, B.phone, B.code)).toEqual({ ok: true });
    expect(await addSignIn(client, 'phone', A.phone)).toEqual({
      ok: false,
      error: 'errorPhoneTaken',
    });
  });

  it('changes the email only with the codes from both addresses', async () => {
    const client = newClient();
    await requestPhoneCode(client, A.phone, { createUser: false, language: 'en' });
    expect(await verifyPhoneCode(client, A.phone, A.code)).toEqual({ ok: true });
    const old = (await client.auth.getUser()).data.user!.email!;
    const used = [await codeFromEmail(old)];
    const neu = `changed-${randomUUID()}@example.com`;
    // The auth server sends one email a second to an address, and the test before just did
    await new Promise((r) => setTimeout(r, 1100));
    expect(await addSignIn(client, 'email', neu)).toEqual({ ok: true });
    expect(await verifyAdded(client, 'email', neu, await codeFromEmail(neu))).toEqual({ ok: true });
    expect(await hasEmail(client, neu)).toBe(false);
    expect(await verifyAdded(client, 'email', old, await codeFromEmail(old, used))).toEqual({
      ok: true,
    });
    expect(await hasEmail(client, neu)).toBe(true);
    const profile = await client.from('profiles').select('email').single();
    expect(profile.data?.email).toBe(neu);
  });

  it('removes the phone, which then no longer signs in', async () => {
    const client = newClient();
    await requestPhoneCode(client, A.phone, { createUser: false, language: 'en' });
    expect(await verifyPhoneCode(client, A.phone, A.code)).toEqual({ ok: true });
    expect(await removePhone(client)).toBe(true);
    expect((await client.auth.getUser()).data.user?.phone).toBe('');
    expect(
      await requestPhoneCode(newClient(), A.phone, { createUser: false, language: 'en' }),
    ).toEqual({ ok: false, error: 'errorNoAccountPhone' });
  });

  it('a phone that is the only way in is not removed', async () => {
    const client = newClient();
    await requestPhoneCode(client, B.phone, { createUser: false, language: 'en' });
    expect(await verifyPhoneCode(client, B.phone, B.code)).toEqual({ ok: true });
    expect(await removePhone(client)).toBe(false);
    expect((await client.auth.getUser()).data.user?.phone).toBe(B.server);
  });
});
